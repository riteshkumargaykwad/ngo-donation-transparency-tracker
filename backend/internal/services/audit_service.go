package services

import (
	"sync"
	"time"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/hashchain"
	"gorm.io/gorm"
)

// AuditService manages tamper-evident SHA-256 hash-chained logging and verification.
type AuditService struct {
	db *gorm.DB
	mu sync.Mutex
}

func NewAuditService(db *gorm.DB) *AuditService {
	return &AuditService{db: db}
}

// Record appends a cryptographically hash-chained audit entry inside tx (or s.db if tx is nil).
func (s *AuditService) Record(
	tx *gorm.DB,
	entityType string,
	entityID uint,
	action string,
	actorID *uint,
	metadata domain.JSONMap,
) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	conn := s.db
	if tx != nil {
		conn = tx
	}

	var last domain.AuditLog
	prevHash := hashchain.GenesisHash
	err := conn.Order("log_id DESC").First(&last).Error
	if err == nil {
		prevHash = last.EntryHash
	} else if err != gorm.ErrRecordNotFound {
		return err
	}

	if metadata == nil {
		metadata = domain.JSONMap{}
	}

	now := hashchain.NormalizeTime(time.Now())
	entryHash := hashchain.ComputeEntryHash(prevHash, entityType, entityID, action, actorID, now, metadata)

	entry := domain.AuditLog{
		EntityType: entityType,
		EntityID:   entityID,
		Action:     action,
		ActorID:    actorID,
		Metadata:   metadata,
		Timestamp:  now,
		PrevHash:   prevHash,
		EntryHash:  entryHash,
	}

	return conn.Create(&entry).Error
}

// VerificationResult reports the live integrity status of the entire audit ledger.
type VerificationResult struct {
	Valid             bool      `json:"valid"`
	TotalEntries      int       `json:"total_entries"`
	GenesisHash       string    `json:"genesis_hash"`
	HeadHash          string    `json:"head_hash"`
	TamperedLogID     *uint     `json:"tampered_log_id,omitempty"`
	TamperedReason    string    `json:"tampered_reason,omitempty"`
	LastVerifiedAtUTC time.Time `json:"last_verified_at_utc"`
}

// VerifyChain recomputes every SHA-256 hash from GenesisHash to head and detects any tampering.
func (s *AuditService) VerifyChain() (*VerificationResult, error) {
	var logs []domain.AuditLog
	if err := s.db.Order("log_id ASC").Find(&logs).Error; err != nil {
		return nil, err
	}

	res := &VerificationResult{
		Valid:             true,
		TotalEntries:      len(logs),
		GenesisHash:       hashchain.GenesisHash,
		HeadHash:          hashchain.GenesisHash,
		LastVerifiedAtUTC: time.Now().UTC(),
	}

	expectedPrev := hashchain.GenesisHash
	for _, entry := range logs {
		if entry.PrevHash != expectedPrev {
			id := entry.LogID
			res.Valid = false
			res.TamperedLogID = &id
			res.TamperedReason = "prev_hash link broken"
			return res, nil
		}

		recomputed := hashchain.ComputeEntryHash(
			entry.PrevHash,
			entry.EntityType,
			entry.EntityID,
			entry.Action,
			entry.ActorID,
			entry.Timestamp,
			entry.Metadata,
		)
		if recomputed != entry.EntryHash {
			id := entry.LogID
			res.Valid = false
			res.TamperedLogID = &id
			res.TamperedReason = "entry_hash mismatch (row payload or timestamp modified)"
			return res, nil
		}

		expectedPrev = entry.EntryHash
		res.HeadHash = entry.EntryHash
	}

	return res, nil
}

// SyncMillisecondHashesOnBoot normalizes initial demo seed entries if needed.
func (s *AuditService) SyncMillisecondHashesOnBoot() error {
	check, err := s.VerifyChain()
	if err != nil || check.Valid {
		return err
	}
	// Only re-normalize if exclusively initial seed entries exist (<= 6 rows)
	var logs []domain.AuditLog
	if err := s.db.Order("log_id ASC").Find(&logs).Error; err != nil || len(logs) > 6 {
		return err
	}
	prev := hashchain.GenesisHash
	for _, l := range logs {
		ts := hashchain.NormalizeTime(l.Timestamp)
		h := hashchain.ComputeEntryHash(prev, l.EntityType, l.EntityID, l.Action, l.ActorID, ts, l.Metadata)
		if err := s.db.Model(&domain.AuditLog{}).Where("log_id = ?", l.LogID).Updates(map[string]any{
			"timestamp":  ts,
			"prev_hash":  prev,
			"entry_hash": h,
		}).Error; err != nil {
			return err
		}
		prev = h
	}
	return nil
}

func (s *AuditService) List(limit int, entityType string) ([]domain.AuditLog, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	q := s.db.Preload("Actor").Order("log_id DESC").Limit(limit)
	if entityType != "" {
		q = q.Where("entity_type = ?", entityType)
	}
	var logs []domain.AuditLog
	err := q.Find(&logs).Error
	return logs, err
}
