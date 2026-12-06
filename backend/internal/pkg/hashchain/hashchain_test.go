package hashchain

import (
	"testing"
	"time"
)

func TestComputeEntryHashDeterministicAndTamperEvident(t *testing.T) {
	ts := time.Date(2026, 12, 6, 10, 30, 0, 123456000, time.UTC)
	actorID := uint(1)
	meta := map[string]any{
		"amount": 150000,
		"tx_ref": "TXN-SEED-90001",
	}

	h1 := ComputeEntryHash(GenesisHash, "donation", 1, "donation_captured", &actorID, ts, meta)
	h2 := ComputeEntryHash(GenesisHash, "donation", 1, "donation_captured", &actorID, ts, meta)

	if h1 != h2 {
		t.Fatalf("expected deterministic hash, got %s vs %s", h1, h2)
	}
	if len(h1) != 64 {
		t.Fatalf("expected 64-char SHA-256 hex digest, got len=%d", len(h1))
	}

	// Tamper with amount -> hash must change
	tamperedMeta := map[string]any{
		"amount": 150001,
		"tx_ref": "TXN-SEED-90001",
	}
	hTampered := ComputeEntryHash(GenesisHash, "donation", 1, "donation_captured", &actorID, ts, tamperedMeta)
	if h1 == hTampered {
		t.Fatalf("expected hash to change when metadata is tampered")
	}

	// Chain second entry to h1 -> changing h1 breaks hNext
	hNext := ComputeEntryHash(h1, "milestone", 1, "milestone_verified", &actorID, ts.Add(time.Minute), nil)
	hNextTampered := ComputeEntryHash(hTampered, "milestone", 1, "milestone_verified", &actorID, ts.Add(time.Minute), nil)
	if hNext == hNextTampered {
		t.Fatalf("expected chained entry hash to change when prev_hash changes")
	}
}
