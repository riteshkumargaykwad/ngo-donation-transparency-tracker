package jwtutil

import "testing"

func TestJWTIssueAndValidate(t *testing.T) {
	mgr := NewManager("super_secret_test_key_at_least_32_bytes_long", 24)

	tok, exp, err := mgr.GenerateToken(42, "donor@example.com", "donor")
	if err != nil {
		t.Fatalf("GenerateToken failed: %v", err)
	}
	if tok == "" || exp.IsZero() {
		t.Fatalf("expected non-empty token and expiry")
	}

	claims, err := mgr.ValidateToken(tok)
	if err != nil {
		t.Fatalf("ValidateToken failed: %v", err)
	}
	if claims.UserID != 42 || claims.Role != "donor" || claims.Email != "donor@example.com" {
		t.Fatalf("unexpected claims: %+v", claims)
	}

	// Wrong secret must fail
	otherMgr := NewManager("different_secret_key_that_must_reject_token", 24)
	if _, err := otherMgr.ValidateToken(tok); err == nil {
		t.Fatalf("expected signature verification failure with wrong secret")
	}
}

func TestPasswordHashAndCheck(t *testing.T) {
	h, err := HashPassword("StrongPass@2026")
	if err != nil {
		t.Fatalf("HashPassword failed: %v", err)
	}
	if !CheckPassword("StrongPass@2026", h) {
		t.Fatalf("expected valid password check")
	}
	if CheckPassword("WrongPass", h) {
		t.Fatalf("expected invalid password to fail")
	}
}
