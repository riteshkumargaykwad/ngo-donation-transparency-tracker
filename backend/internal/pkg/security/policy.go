package security

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"regexp"
	"strings"
	"unicode"
)

var (
	indianTenDigit = regexp.MustCompile(`^[6-9]\d{9}$`)
	indianTwelve   = regexp.MustCompile(`^91[6-9]\d{9}$`)
	e164Regex      = regexp.MustCompile(`^\+[1-9]\d{9,14}$`)
)

var commonWeakSubstrings = []string{
	"password", "123456", "12345678", "qwerty", "welcome", "letmein", "iloveyou", "admin1234",
}

// NormalizePhone converts Indian 10-digit or international numbers to canonical E.164 format.
func NormalizePhone(raw string) (string, error) {
	cleaned := strings.TrimSpace(raw)
	replacer := strings.NewReplacer(" ", "", "-", "", "(", "", ")", "", ".", "")
	cleaned = replacer.Replace(cleaned)

	if strings.HasPrefix(cleaned, "0") && len(cleaned) == 11 {
		cleaned = cleaned[1:]
	}

	if indianTenDigit.MatchString(cleaned) {
		return "+91" + cleaned, nil
	}
	if indianTwelve.MatchString(cleaned) {
		return "+" + cleaned, nil
	}
	if e164Regex.MatchString(cleaned) {
		return cleaned, nil
	}
	return "", errors.New("invalid mobile number; enter a valid 10-digit Indian mobile number or E.164 number (e.g. +919876543210)")
}

// MaskPhone masks middle digits of an E.164 number for UI display (e.g. +91 ••••••3210).
func MaskPhone(e164 string) string {
	if len(e164) < 7 {
		return e164
	}
	prefix := e164[:3]
	suffix := e164[len(e164)-4:]
	return fmt.Sprintf("%s ••••••%s", prefix, suffix)
}

// ValidateEnterprisePassword enforces NIST/OWASP complexity and anti-breach heuristics.
func ValidateEnterprisePassword(password, email, fullName string) error {
	if len(password) < 8 {
		return errors.New("password must be at least 8 characters long")
	}
	if len(password) > 72 {
		return errors.New("password cannot exceed 72 characters")
	}

	var hasUpper, hasLower, hasDigit, hasSpecial bool
	for _, r := range password {
		switch {
		case unicode.IsUpper(r):
			hasUpper = true
		case unicode.IsLower(r):
			hasLower = true
		case unicode.IsDigit(r):
			hasDigit = true
		case unicode.IsPunct(r) || unicode.IsSymbol(r):
			hasSpecial = true
		}
	}

	if !hasUpper || !hasLower || !hasDigit || !hasSpecial {
		return errors.New("password must include uppercase, lowercase, a number, and a special symbol (!@#$%^&*)")
	}

	lowerPass := strings.ToLower(password)
	for _, weak := range commonWeakSubstrings {
		if strings.Contains(lowerPass, weak) {
			return errors.New("password contains a commonly breached pattern; choose a more unique passphrase")
		}
	}

	if at := strings.Index(email, "@"); at >= 3 {
		localPart := strings.ToLower(email[:at])
		if strings.Contains(lowerPass, localPart) {
			return errors.New("password must not contain your email username")
		}
	}

	for _, token := range strings.Fields(strings.ToLower(fullName)) {
		if len(token) >= 3 && strings.Contains(lowerPass, token) {
			return errors.New("password must not contain your name")
		}
	}

	return nil
}

// GenerateOTP6 returns a cryptographically uniform 6-digit OTP code (100000-999999).
func GenerateOTP6() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(900000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()+100000), nil
}

// HashOTP computes a keyed HMAC-SHA256 digest of (phone|purpose|code) so DB leaks cannot brute-force 6-digit codes.
func HashOTP(phone, purpose, code, serverSecret string) string {
	mac := hmac.New(sha256.New, []byte(serverSecret))
	mac.Write([]byte(fmt.Sprintf("%s|%s|%s", phone, purpose, strings.TrimSpace(code))))
	return hex.EncodeToString(mac.Sum(nil))
}

// VerifyOTPHash performs a constant-time comparison against the stored HMAC-SHA256 digest.
func VerifyOTPHash(phone, purpose, candidateCode, expectedHex, serverSecret string) bool {
	actual := HashOTP(phone, purpose, candidateCode, serverSecret)
	return hmac.Equal([]byte(actual), []byte(expectedHex))
}
