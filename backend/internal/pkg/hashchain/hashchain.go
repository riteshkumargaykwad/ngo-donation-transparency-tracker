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
	// json.Marshal sorts map keys lexicographically in Go, making it deterministic.
	metaBytes, err := json.Marshal(metadata)
	if err != nil {
		metaBytes = []byte("{}")
	}

	// Truncate timestamp to microsecond precision (PostgreSQL TIMESTAMPTZ precision) in UTC
	canonicalTime := ts.UTC().Truncate(time.Microsecond).Format("2006-01-02T15:04:05.000000Z")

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
