package services

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/config"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/jwtutil"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/security"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/sms"
	"gorm.io/gorm"
)

const (
	MaxFailedLoginAttempts = 5
	LockoutDuration        = 15 * time.Minute
	OTPExpiryDuration      = 5 * time.Minute
	OTPResendCooldown      = 30 * time.Second
)

type SendOTPInput struct {
	Phone   string `json:"phone" binding:"required"`
	Purpose string `json:"purpose" binding:"required,oneof=login signup_verify phone_bind"`
}

type SendOTPResponse struct {
	Phone                  string `json:"phone"`
	MaskedPhone            string `json:"masked_phone"`
	Purpose                string `json:"purpose"`
	ExpiresInSeconds       int    `json:"expires_in_seconds"`
	ResendCooldownSeconds  int    `json:"resend_cooldown_seconds"`
	DeliveryChannel        string `json:"delivery_channel"`
	DevOTPPreview          string `json:"dev_otp_preview,omitempty"`
}

type VerifyOTPLoginInput struct {
	Phone string `json:"phone" binding:"required"`
	Code  string `json:"code" binding:"required,len=6"`
}

type RegisterInput struct {
	Name        string `json:"name" binding:"required,min=2,max=100"`
	Email       string `json:"email" binding:"required,email,max=150"`
	Phone       string `json:"phone" binding:"required"`
	OTPCode     string `json:"otp_code" binding:"required,len=6"`
	Password    string `json:"password" binding:"required,min=8,max=72"`
	Role        string `json:"role" binding:"required,oneof=donor ngo"`
	AcceptTerms bool   `json:"accept_terms"`
	OrgName     string `json:"org_name"`
	RegNumber   string `json:"reg_number"`
	Address     string `json:"address"`
	Website     string `json:"website"`
	Desc        string `json:"description"`
	DocsURL     string `json:"docs_url"`
}

type LoginInput struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

type AuthResponse struct {
	AccessToken string       `json:"access_token"`
	ExpiresAt   time.Time    `json:"expires_at"`
	User        *domain.User `json:"user"`
}

type AuthService struct {
	db     *gorm.DB
	cfg    *config.Config
	jwtMgr *jwtutil.Manager
	sms    sms.Sender
	audit  *AuditService
	notif  *NotificationService
}

func NewAuthService(
	db *gorm.DB,
	cfg *config.Config,
	jwtMgr *jwtutil.Manager,
	smsSender sms.Sender,
	audit *AuditService,
	notif *NotificationService,
) *AuthService {
	return &AuthService{
		db:     db,
		cfg:    cfg,
		jwtMgr: jwtMgr,
		sms:    smsSender,
		audit:  audit,
		notif:  notif,
	}
}

// SendOTP generates a 6-digit cryptographic OTP, stores its keyed HMAC-SHA256 hash,
// enforces cooldown/rate-limits, and dispatches via the configured SMS gateway.
func (s *AuthService) SendOTP(in SendOTPInput, clientIP string) (*SendOTPResponse, error) {
	phone, err := security.NormalizePhone(in.Phone)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()

	// Validate phone ownership rules per purpose
	var existingUser domain.User
	userErr := s.db.Where("phone = ?", phone).First(&existingUser).Error

	switch in.Purpose {
	case "login":
		if errors.Is(userErr, gorm.ErrRecordNotFound) {
			return nil, errors.New("no account is registered with this mobile number; please sign up first")
		}
		if userErr != nil {
			return nil, userErr
		}
		if !existingUser.IsActive {
			return nil, errors.New("this account has been suspended by Platform Compliance")
		}
		if existingUser.LockedUntil != nil && existingUser.LockedUntil.After(now) {
			mins := int(existingUser.LockedUntil.Sub(now).Minutes()) + 1
			return nil, fmt.Errorf("account temporarily locked due to repeated failed attempts; retry in %d min(s)", mins)
		}
	case "signup_verify", "phone_bind":
		if userErr == nil {
			return nil, errors.New("this mobile number is already linked to an existing account")
		}
	}

	// Anti-SMS-pumping check: 30s resend cooldown + max 6 OTPs in 15 minutes
	var recent domain.OTPCode
	if err := s.db.Where("phone = ? AND purpose = ?", phone, in.Purpose).Order("created_at DESC").First(&recent).Error; err == nil {
		elapsed := now.Sub(recent.CreatedAt)
		if elapsed < OTPResendCooldown {
			wait := int((OTPResendCooldown - elapsed).Seconds()) + 1
			return nil, fmt.Errorf("please wait %d seconds before requesting another OTP", wait)
		}
	}

	var windowCount int64
	s.db.Model(&domain.OTPCode{}).
		Where("phone = ? AND created_at > ?", phone, now.Add(-15*time.Minute)).
		Count(&windowCount)
	if windowCount >= 6 {
		return nil, errors.New("too many OTP requests for this mobile number; please try again in 15 minutes")
	}

	code, err := security.GenerateOTP6()
	if err != nil {
		return nil, errors.New("failed generating secure OTP")
	}
	codeHash := security.HashOTP(phone, in.Purpose, code, s.cfg.JWTSecret)

	// Invalidate previous unconsumed OTPs for this phone + purpose
	s.db.Model(&domain.OTPCode{}).
		Where("phone = ? AND purpose = ? AND consumed_at IS NULL", phone, in.Purpose).
		Update("consumed_at", now)

	otpRec := domain.OTPCode{
		Phone:       phone,
		Purpose:     in.Purpose,
		CodeHash:    codeHash,
		Attempts:    0,
		MaxAttempts: 5,
		ExpiresAt:   now.Add(OTPExpiryDuration),
		RequesterIP: clientIP,
	}
	if err := s.db.Create(&otpRec).Error; err != nil {
		return nil, err
	}

	if err := s.sms.SendOTP(phone, code, in.Purpose); err != nil {
		return nil, err
	}

	res := &SendOTPResponse{
		Phone:                 phone,
		MaskedPhone:           security.MaskPhone(phone),
		Purpose:               in.Purpose,
		ExpiresInSeconds:      int(OTPExpiryDuration.Seconds()),
		ResendCooldownSeconds: int(OTPResendCooldown.Seconds()),
		DeliveryChannel:       s.sms.DriverName(),
	}
	if s.cfg.AppEnv == "development" && s.sms.IsMock() {
		res.DevOTPPreview = code
	}
	return res, nil
}

// consumeOTP validates and atomically marks an OTP as consumed inside tx.
func (s *AuthService) consumeOTP(tx *gorm.DB, phone, purpose, candidateCode string) error {
	now := time.Now().UTC()

	var otpRec domain.OTPCode
	err := tx.Where("phone = ? AND purpose = ? AND consumed_at IS NULL", phone, purpose).
		Order("otp_id DESC").
		First(&otpRec).Error
	if err != nil {
		return errors.New("no active OTP found for this mobile number; please request a new OTP")
	}

	if now.After(otpRec.ExpiresAt) {
		tx.Model(&otpRec).Update("consumed_at", now)
		return errors.New("OTP has expired (5-minute validity); please request a new code")
	}

	if otpRec.Attempts >= otpRec.MaxAttempts {
		tx.Model(&otpRec).Update("consumed_at", now)
		return errors.New("maximum OTP verification attempts exceeded; please request a new code")
	}

	if !security.VerifyOTPHash(phone, purpose, candidateCode, otpRec.CodeHash, s.cfg.JWTSecret) {
		newAttempts := otpRec.Attempts + 1
		updates := map[string]any{"attempts": newAttempts}
		if newAttempts >= otpRec.MaxAttempts {
			updates["consumed_at"] = now
		}
		// Persist failed attempt outside rollback using s.db directly so rollback doesn't reset attempt counter
		s.db.Model(&domain.OTPCode{}).Where("otp_id = ?", otpRec.OTPID).Updates(updates)
		remaining := otpRec.MaxAttempts - newAttempts
		if remaining <= 0 {
			return errors.New("invalid OTP; code invalidated after 5 failed attempts")
		}
		return fmt.Errorf("invalid 6-digit OTP (%d attempt(s) remaining)", remaining)
	}

	return tx.Model(&otpRec).Update("consumed_at", now).Error
}

// VerifyOTPLogin authenticates an existing user via passwordless 6-digit Mobile OTP.
func (s *AuthService) VerifyOTPLogin(in VerifyOTPLoginInput, clientIP string) (*AuthResponse, error) {
	phone, err := security.NormalizePhone(in.Phone)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	var user domain.User
	if err := s.db.Preload("NGO").Where("phone = ?", phone).First(&user).Error; err != nil {
		return nil, errors.New("no account found for this mobile number")
	}

	if !user.IsActive {
		return nil, errors.New("this account has been deactivated")
	}
	if user.LockedUntil != nil && user.LockedUntil.After(now) {
		mins := int(user.LockedUntil.Sub(now).Minutes()) + 1
		return nil, fmt.Errorf("account locked due to security policy; try again in %d minute(s)", mins)
	}

	err = s.db.Transaction(func(tx *gorm.DB) error {
		if err := s.consumeOTP(tx, phone, "login", in.Code); err != nil {
			return err
		}

		user.PhoneVerified = true
		user.FailedLoginAttempts = 0
		user.LockedUntil = nil
		user.LastLoginAt = &now
		user.LastLoginIP = clientIP
		if err := tx.Save(&user).Error; err != nil {
			return err
		}

		return s.audit.Record(tx, "user", user.UserID, "user_login_mobile_otp", &user.UserID, domain.JSONMap{
			"masked_phone": security.MaskPhone(phone),
			"ip":           clientIP,
			"role":         user.Role,
		})
	})
	if err != nil {
		return nil, err
	}

	tok, exp, err := s.jwtMgr.GenerateToken(user.UserID, user.Email, user.Role)
	if err != nil {
		return nil, err
	}

	return &AuthResponse{
		AccessToken: tok,
		ExpiresAt:   exp,
		User:        &user,
	}, nil
}

// Register creates a verified Donor or NGO account enforcing password strength + live Mobile OTP proof.
func (s *AuthService) Register(input RegisterInput, clientIP string) (*AuthResponse, error) {
	if !input.AcceptTerms {
		return nil, errors.New("you must accept the AML/KYC Transparency & Escrow Compliance attestation")
	}

	email := strings.ToLower(strings.TrimSpace(input.Email))
	fullName := strings.TrimSpace(input.Name)

	if err := security.ValidateEnterprisePassword(input.Password, email, fullName); err != nil {
		return nil, err
	}

	phone, err := security.NormalizePhone(input.Phone)
	if err != nil {
		return nil, err
	}

	var existingEmail int64
	if err := s.db.Model(&domain.User{}).Where("email = ?", email).Count(&existingEmail).Error; err != nil {
		return nil, err
	}
	if existingEmail > 0 {
		return nil, errors.New("an account with this email already exists")
	}

	var existingPhone int64
	if err := s.db.Model(&domain.User{}).Where("phone = ?", phone).Count(&existingPhone).Error; err != nil {
		return nil, err
	}
	if existingPhone > 0 {
		return nil, errors.New("this mobile number is already registered with another account")
	}

	if input.Role == domain.RoleNGO {
		if strings.TrimSpace(input.OrgName) == "" || strings.TrimSpace(input.RegNumber) == "" || strings.TrimSpace(input.Address) == "" {
			return nil, errors.New("NGO registration requires org_name, reg_number, and registered office address")
		}
		var regCount int64
		s.db.Model(&domain.NGO{}).Where("reg_number = ?", strings.TrimSpace(input.RegNumber)).Count(&regCount)
		if regCount > 0 {
			return nil, errors.New("an NGO with this registration number is already registered")
		}
	}

	hash, err := jwtutil.HashPassword(input.Password)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	var createdUser domain.User

	err = s.db.Transaction(func(tx *gorm.DB) error {
		// Verify & consume the mobile OTP issued for signup_verify
		if err := s.consumeOTP(tx, phone, "signup_verify", input.OTPCode); err != nil {
			return err
		}

		createdUser = domain.User{
			Name:          fullName,
			Email:         email,
			Phone:         &phone,
			PhoneVerified: true,
			EmailVerified: false,
			PasswordHash:  hash,
			Role:          input.Role,
			IsActive:      true,
			LastLoginAt:   &now,
			LastLoginIP:   clientIP,
		}
		if err := tx.Create(&createdUser).Error; err != nil {
			return err
		}

		if input.Role == domain.RoleNGO {
			ngo := domain.NGO{
				UserID:            createdUser.UserID,
				OrgName:           strings.TrimSpace(input.OrgName),
				RegNumber:         strings.TrimSpace(input.RegNumber),
				Description:       strings.TrimSpace(input.Desc),
				Address:           strings.TrimSpace(input.Address),
				Website:           strings.TrimSpace(input.Website),
				DocsURL:           strings.TrimSpace(input.DocsURL),
				VerifiedStatus:    domain.NGOStatusPending,
				TransparencyScore: 50.00,
			}
			if err := tx.Create(&ngo).Error; err != nil {
				return err
			}
			createdUser.NGO = &ngo

			if err := s.audit.Record(tx, "ngo", ngo.NGOID, "ngo_registered_otp_verified", &createdUser.UserID, domain.JSONMap{
				"org_name":     ngo.OrgName,
				"reg_number":   ngo.RegNumber,
				"masked_phone": security.MaskPhone(phone),
				"ip":           clientIP,
			}); err != nil {
				return err
			}

			s.notif.Notify(tx, createdUser.UserID, createdUser.Email,
				"NGO KYC & Mobile Verified",
				"Your authorized signatory mobile number is verified! Your NGO compliance dossier is queued for Platform Admin review.",
				"info",
			)
		} else {
			if err := s.audit.Record(tx, "user", createdUser.UserID, "donor_registered_otp_verified", &createdUser.UserID, domain.JSONMap{
				"email":        createdUser.Email,
				"masked_phone": security.MaskPhone(phone),
				"ip":           clientIP,
			}); err != nil {
				return err
			}

			s.notif.Notify(tx, createdUser.UserID, createdUser.Email,
				"Welcome to TrustLedger NGO (Mobile Verified)",
				"Your mobile OTP identity is verified! You can now sign in anytime via Mobile OTP or Email & Password.",
				"info",
			)
		}

		return nil
	})
	if err != nil {
		return nil, err
	}

	tok, exp, err := s.jwtMgr.GenerateToken(createdUser.UserID, createdUser.Email, createdUser.Role)
	if err != nil {
		return nil, err
	}

	return &AuthResponse{
		AccessToken: tok,
		ExpiresAt:   exp,
		User:        &createdUser,
	}, nil
}

// Login authenticates with Email + Password and enforces 5-strike brute-force account lockout.
func (s *AuthService) Login(input LoginInput, clientIP string) (*AuthResponse, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))
	now := time.Now().UTC()

	var user domain.User
	if err := s.db.Preload("NGO").Where("email = ?", email).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("invalid email or password")
		}
		return nil, err
	}

	if !user.IsActive {
		return nil, errors.New("this account has been suspended by Platform Compliance")
	}

	if user.LockedUntil != nil && user.LockedUntil.After(now) {
		mins := int(user.LockedUntil.Sub(now).Minutes()) + 1
		return nil, fmt.Errorf("account locked for security after %d failed attempts; retry in %d minute(s) or contact Admin", MaxFailedLoginAttempts, mins)
	}

	if !jwtutil.CheckPassword(input.Password, user.PasswordHash) {
		attempts := user.FailedLoginAttempts + 1
		updates := map[string]any{"failed_login_attempts": attempts}
		if attempts >= MaxFailedLoginAttempts {
			lockUntil := now.Add(LockoutDuration)
			updates["locked_until"] = lockUntil
			_ = s.audit.Record(nil, "user", user.UserID, "account_locked_bruteforce", &user.UserID, domain.JSONMap{
				"email": user.Email,
				"ip":    clientIP,
			})
			s.db.Model(&user).Updates(updates)
			return nil, fmt.Errorf("too many failed login attempts; account locked for %d minutes", int(LockoutDuration.Minutes()))
		}
		s.db.Model(&user).Updates(updates)
		return nil, fmt.Errorf("invalid email or password (%d attempt(s) left before temporary lockout)", MaxFailedLoginAttempts-attempts)
	}

	s.db.Model(&user).Updates(map[string]any{
		"failed_login_attempts": 0,
		"locked_until":          nil,
		"last_login_at":         now,
		"last_login_ip":         clientIP,
	})
	user.LastLoginAt = &now
	user.LastLoginIP = clientIP

	tok, exp, err := s.jwtMgr.GenerateToken(user.UserID, user.Email, user.Role)
	if err != nil {
		return nil, err
	}

	return &AuthResponse{
		AccessToken: tok,
		ExpiresAt:   exp,
		User:        &user,
	}, nil
}

// BindPhoneWithOTP verifies and binds a new mobile number for an authenticated user.
func (s *AuthService) BindPhoneWithOTP(userID uint, in VerifyOTPLoginInput, clientIP string) (*domain.User, error) {
	phone, err := security.NormalizePhone(in.Phone)
	if err != nil {
		return nil, err
	}

	var existing int64
	s.db.Model(&domain.User{}).Where("phone = ? AND user_id <> ?", phone, userID).Count(&existing)
	if existing > 0 {
		return nil, errors.New("this mobile number is already bound to another account")
	}

	err = s.db.Transaction(func(tx *gorm.DB) error {
		if err := s.consumeOTP(tx, phone, "phone_bind", in.Code); err != nil {
			return err
		}
		if err := tx.Model(&domain.User{}).Where("user_id = ?", userID).Updates(map[string]any{
			"phone":          phone,
			"phone_verified": true,
		}).Error; err != nil {
			return err
		}
		return s.audit.Record(tx, "user", userID, "user_phone_verified_bound", &userID, domain.JSONMap{
			"masked_phone": security.MaskPhone(phone),
			"ip":           clientIP,
		})
	})
	if err != nil {
		return nil, err
	}
	return s.GetProfile(userID)
}

func (s *AuthService) GetProfile(userID uint) (*domain.User, error) {
	var user domain.User
	if err := s.db.Preload("NGO").First(&user, userID).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

type UpdateNGOProfileInput struct {
	OrgName     string `json:"org_name"`
	Description string `json:"description"`
	Address     string `json:"address"`
	Website     string `json:"website"`
	DocsURL     string `json:"docs_url"`
}

func (s *AuthService) UpdateNGOProfile(userID uint, in UpdateNGOProfileInput) (*domain.NGO, error) {
	var ngo domain.NGO
	if err := s.db.Where("user_id = ?", userID).First(&ngo).Error; err != nil {
		return nil, errors.New("NGO profile not found")
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		if strings.TrimSpace(in.OrgName) != "" {
			ngo.OrgName = strings.TrimSpace(in.OrgName)
		}
		if in.Description != "" {
			ngo.Description = strings.TrimSpace(in.Description)
		}
		if strings.TrimSpace(in.Address) != "" {
			ngo.Address = strings.TrimSpace(in.Address)
		}
		if in.Website != "" {
			ngo.Website = strings.TrimSpace(in.Website)
		}
		if strings.TrimSpace(in.DocsURL) != "" {
			ngo.DocsURL = strings.TrimSpace(in.DocsURL)
			if ngo.VerifiedStatus == domain.NGOStatusRejected {
				ngo.VerifiedStatus = domain.NGOStatusPending
				ngo.RejectionReason = ""
			}
		}

		if err := tx.Save(&ngo).Error; err != nil {
			return err
		}

		return s.audit.Record(tx, "ngo", ngo.NGOID, "ngo_profile_updated", &userID, domain.JSONMap{
			"docs_url": ngo.DocsURL,
			"status":   ngo.VerifiedStatus,
		})
	})
	if err != nil {
		return nil, err
	}
	return &ngo, nil
}
