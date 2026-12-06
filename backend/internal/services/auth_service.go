package services

import (
	"errors"
	"strings"
	"time"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/jwtutil"
	"gorm.io/gorm"
)

type RegisterInput struct {
	Name      string `json:"name" binding:"required,min=2,max=100"`
	Email     string `json:"email" binding:"required,email,max=150"`
	Password  string `json:"password" binding:"required,min=6,max=72"`
	Role      string `json:"role" binding:"required,oneof=donor ngo"`
	OrgName   string `json:"org_name"`
	RegNumber string `json:"reg_number"`
	Address   string `json:"address"`
	Website   string `json:"website"`
	Desc      string `json:"description"`
	DocsURL   string `json:"docs_url"`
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
	jwtMgr *jwtutil.Manager
	audit  *AuditService
	notif  *NotificationService
}

func NewAuthService(db *gorm.DB, jwtMgr *jwtutil.Manager, audit *AuditService, notif *NotificationService) *AuthService {
	return &AuthService{
		db:     db,
		jwtMgr: jwtMgr,
		audit:  audit,
		notif:  notif,
	}
}

func (s *AuthService) Register(input RegisterInput) (*AuthResponse, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))

	var existing int64
	if err := s.db.Model(&domain.User{}).Where("email = ?", email).Count(&existing).Error; err != nil {
		return nil, err
	}
	if existing > 0 {
		return nil, errors.New("an account with this email already exists")
	}

	if input.Role == domain.RoleNGO {
		if strings.TrimSpace(input.OrgName) == "" || strings.TrimSpace(input.RegNumber) == "" || strings.TrimSpace(input.Address) == "" {
			return nil, errors.New("NGO registration requires org_name, reg_number, and address")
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

	var createdUser domain.User
	err = s.db.Transaction(func(tx *gorm.DB) error {
		createdUser = domain.User{
			Name:         strings.TrimSpace(input.Name),
			Email:        email,
			PasswordHash: hash,
			Role:         input.Role,
			IsActive:     true,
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

			if err := s.audit.Record(tx, "ngo", ngo.NGOID, "ngo_registered", &createdUser.UserID, domain.JSONMap{
				"org_name":   ngo.OrgName,
				"reg_number": ngo.RegNumber,
			}); err != nil {
				return err
			}

			s.notif.Notify(tx, createdUser.UserID, createdUser.Email,
				"NGO Verification Submitted",
				"Welcome! Your organization profile is pending review by a Platform Compliance Admin.",
				"info",
			)
		} else {
			if err := s.audit.Record(tx, "user", createdUser.UserID, "donor_registered", &createdUser.UserID, domain.JSONMap{
				"email": createdUser.Email,
			}); err != nil {
				return err
			}

			s.notif.Notify(tx, createdUser.UserID, createdUser.Email,
				"Welcome to NGO Transparency Tracker",
				"Explore verified campaigns and track 100% of your donations milestone-by-milestone.",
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

func (s *AuthService) Login(input LoginInput) (*AuthResponse, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))

	var user domain.User
	if err := s.db.Preload("NGO").Where("email = ?", email).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("invalid email or password")
		}
		return nil, err
	}

	if !user.IsActive {
		return nil, errors.New("this account has been deactivated")
	}

	if !jwtutil.CheckPassword(input.Password, user.PasswordHash) {
		return nil, errors.New("invalid email or password")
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
