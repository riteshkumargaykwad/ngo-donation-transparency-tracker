package services

import "testing"

func TestComputeTransparencyFormula(t *testing.T) {
	// Pending NGO always starts at 50
	if got := ComputeTransparencyFormula("pending", 0, 0, 0, 0, false, 0); got != 50.0 {
		t.Fatalf("expected 50.0 for pending NGO, got %v", got)
	}

	// Perfect verified NGO: 60 + 20 + 15 + 5 = 100
	if got := ComputeTransparencyFormula("approved", 3, 3, 200000, 200000, true, 0); got != 100.0 {
		t.Fatalf("expected 100.0 for perfect NGO, got %v", got)
	}

	// Confirmed fraud flag deducts 15 pts -> 85.0
	if got := ComputeTransparencyFormula("approved", 3, 3, 200000, 200000, true, 1); got != 85.0 {
		t.Fatalf("expected 85.0 after 1 confirmed fraud flag, got %v", got)
	}
}
