package hashchain

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"time"
)

// GenesisHash is the 64-zero anchor hash for the very first entry in audit_log.
const GenesisHash = "0000000000000000000000000000000000000000000000000000000000000000"

// NormalizeTime truncates timestamps to millisecond precision in UTC so round-trips
// through PostgreSQL TIMESTAMPTZ and GORM serialize identically across timezones.
func NormalizeTime(ts time.Time) time.Time {
	return ts.UTC().Truncate(time.Millisecond)
}

// ComputeEntryHash produces a deterministic SHA-256 hex digest chaining prevHash
// with the canonical representation of an audit record.
func ComputeEntryHash(
	prevHash string,
	entityType string,
	entityID uint,
	action string,
	actorID *uint,
	ts time.Time,
	metadata map[string]any,
) string {
	actorStr := "system"
	if actorID != nil {
		actorStr = fmt.Sprintf("%d", *actorID)
	}

	if metadata == nil {
		metadata = map[string]any{}
	}
	metaBytes, err := json.Marshal(metadata)
	if err != nil {
		metaBytes = []byte("{}")
	}

	canonicalTime := NormalizeTime(ts).Format("2006-01-02T15:04:05.000Z")

	payload := fmt.Sprintf(
		"%s|%s|%d|%s|%s|%s|%s",
		prevHash,
		entityType,
		entityID,
		action,
		actorStr,
		canonicalTime,
		string(metaBytes),
	)

	sum := sha256.Sum256([]byte(payload))
	return hex.EncodeToString(sum[:])
}
