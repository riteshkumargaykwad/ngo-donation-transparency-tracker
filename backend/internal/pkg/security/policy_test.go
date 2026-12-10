package security

import "testing"

func TestNormalizePhone(t *testing.T) {
	got, err := NormalizePhone("98765 43210")
	if err != nil || got != "+919876543210" {
		t.Fatalf("expected +919876543210, got %q (err=%v)", got, err)
	}

	got2, err := NormalizePhone("+91-98201-12233")
	if err != nil || got2 != "+919820112233" {
		t.Fatalf("expected +919820112233, got %q (err=%v)", got2, err)
	}

	if _, err := NormalizePhone("12345"); err == nil {
		t.Fatalf("expected invalid short phone to fail")
	}
}

func TestValidateEnterprisePassword(t *testing.T) {
	if err := ValidateEnterprisePassword("Vault#9281Secure", "ritesh@example.com", "Ritesh Kumar"); err != nil {
		t.Fatalf("expected strong password to pass, got %v", err)
	}
	if err := ValidateEnterprisePassword("Password@123", "user@example.com", "Alex"); err == nil {
		t.Fatalf("expected breached pattern Password@123 to fail")
	}
	if err := ValidateEnterprisePassword("Ritesh#2026!", "ritesh@example.com", "Ritesh Kumar"); err == nil {
		t.Fatalf("expected password containing user's name to fail")
	}
}

func TestOTPGenerationAndHMAC(t *testing.T) {
	secret := "enterprise_hmac_secret_key_for_otp"
	code, err := GenerateOTP6()
	if err != nil || len(code) != 6 {
		t.Fatalf("expected 6-digit OTP, got %q (err=%v)", code, err)
	}

	hash := HashOTP("+919876543210", "login", code, secret)
	if !VerifyOTPHash("+919876543210", "login", code, hash, secret) {
		t.Fatalf("expected valid OTP HMAC match")
	}
	if VerifyOTPHash("+919876543210", "signup_verify", code, hash, secret) {
		t.Fatalf("expected wrong purpose to fail OTP HMAC")
	}
}
