package services

import (
	"math"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
	"gorm.io/gorm"
)

// ComputeTransparencyFormula calculates an NGO's real-time accountability score (0-100).
func ComputeTransparencyFormula(
	verifiedStatus string,
	verifiedMilestones int,
	submittedOrDoneMilestones int,
	totalReleased float64,
	totalUtilizedWithInvoices float64,
	hasEvidence bool,
	confirmedFraudFlags int,
) float64 {
	if verifiedStatus == domain.NGOStatusRejected {
		return 20.0
	}
	if verifiedStatus != domain.NGOStatusApproved {
		return 50.0
	}

	score := 60.0 // Approved NGO baseline

	// 1. Milestone Verification Rate (0 - 20 pts)
	if submittedOrDoneMilestones > 0 {
		ratio := float64(verifiedMilestones) / float64(submittedOrDoneMilestones)
		if ratio > 1 {
			ratio = 1
		}
		score += ratio * 20.0
	} else {
		score += 10.0 // Neutral credit before first milestone submission
	}

	// 2. Invoice-Backed Fund Utilization Rate (0 - 15 pts)
	if totalReleased > 0 {
		utilRatio := totalUtilizedWithInvoices / totalReleased
		if utilRatio > 1 {
			utilRatio = 1
		}
		score += utilRatio * 15.0
	} else {
		score += 7.5
	}

	// 3. Documentary Evidence Bonus (0 - 5 pts)
	if hasEvidence {
		score += 5.0
	}

	// 4. Fraud / Compliance Penalty (-15 pts per confirmed report)
	score -= float64(confirmedFraudFlags) * 15.0

	if score < 0 {
		score = 0
	}
	if score > 100 {
		score = 100
	}
	return math.Round(score*100) / 100
}

// RecalculateNGOTransparencyScore recomputes and persists an NGO's transparency_score inside tx.
func RecalculateNGOTransparencyScore(tx *gorm.DB, ngoID uint) (float64, error) {
	var ngo domain.NGO
	if err := tx.First(&ngo, ngoID).Error; err != nil {
		return 0, err
	}

	var campaigns []domain.Campaign
	if err := tx.Preload("Milestones").Where("ngo_id = ?", ngoID).Find(&campaigns).Error; err != nil {
		return 0, err
	}

	var verifiedCount, actionableCount int
	var totalReleased, totalUtilized float64
	hasEvidence := false

	for _, c := range campaigns {
		totalReleased += c.ReleasedAmount
		totalUtilized += c.UtilizedAmount
		if c.CompletionReportURL != "" {
			hasEvidence = true
		}
		for _, m := range c.Milestones {
			if len(m.EvidenceFiles) > 0 {
				hasEvidence = true
			}
			if m.Status == domain.MilestoneVerified {
				verifiedCount++
				actionableCount++
			} else if m.Status == domain.MilestoneSubmitted || m.Status == domain.MilestoneRejected {
				actionableCount++
			}
		}
	}

	var confirmedFlags int64
	if len(campaigns) > 0 {
		ids := make([]uint, 0, len(campaigns))
		for _, c := range campaigns {
			ids = append(ids, c.CampaignID)
		}
		tx.Model(&domain.FraudReport{}).
			Where("campaign_id IN ? AND status = ?", ids, "resolved").
			Count(&confirmedFlags)
	}

	newScore := ComputeTransparencyFormula(
		ngo.VerifiedStatus,
		verifiedCount,
		actionableCount,
		totalReleased,
		totalUtilized,
		hasEvidence,
		int(confirmedFlags),
	)

	if err := tx.Model(&domain.NGO{}).Where("ngo_id = ?", ngoID).Update("transparency_score", newScore).Error; err != nil {
		return 0, err
	}
	return newScore, nil
}
