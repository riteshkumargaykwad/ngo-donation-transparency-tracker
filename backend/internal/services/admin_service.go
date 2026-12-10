package services

import (
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
	"gorm.io/gorm"
)

type ReviewDecisionInput struct {
	Decision string `json:"decision" binding:"required,oneof=approve reject"`
	Reason   string `json:"reason"`
}

type ResolveFraudInput struct {
	Status     string `json:"status" binding:"required,oneof=investigating resolved dismissed"`
	AdminNotes string `json:"admin_notes" binding:"required"`
}

type AdminService struct {
	db    *gorm.DB
	audit *AuditService
	notif *NotificationService
}

func NewAdminService(db *gorm.DB, audit *AuditService, notif *NotificationService) *AdminService {
	return &AdminService{db: db, audit: audit, notif: notif}
}

func (s *AdminService) GetOverview() (map[string]any, error) {
	var totalUsers, phoneVerifiedUsers, pendingNGOs, approvedNGOs, pendingCampaigns, submittedMilestones, openFraud int64
	s.db.Model(&domain.User{}).Count(&totalUsers)
	s.db.Model(&domain.User{}).Where("phone_verified = true").Count(&phoneVerifiedUsers)
	s.db.Model(&domain.NGO{}).Where("verified_status = ?", domain.NGOStatusPending).Count(&pendingNGOs)
	s.db.Model(&domain.NGO{}).Where("verified_status = ?", domain.NGOStatusApproved).Count(&approvedNGOs)
	s.db.Model(&domain.Campaign{}).Where("status = ?", domain.CampaignPendingApproval).Count(&pendingCampaigns)
	s.db.Model(&domain.Milestone{}).Where("status = ?", domain.MilestoneSubmitted).Count(&submittedMilestones)
	s.db.Model(&domain.FraudReport{}).Where("status IN ?", []string{"open", "investigating"}).Count(&openFraud)

	var sums struct {
		TotalRaised   float64
		TotalReleased float64
		TotalUtilized float64
	}
	s.db.Model(&domain.Campaign{}).Select(
		"COALESCE(SUM(raised_amount),0) AS total_raised, COALESCE(SUM(released_amount),0) AS total_released, COALESCE(SUM(utilized_amount),0) AS total_utilized",
	).Scan(&sums)

	type CategoryStat struct {
		Category string  `json:"category"`
		Count    int64   `json:"count"`
		Raised   float64 `json:"raised"`
	}
	var categoryStats []CategoryStat
	s.db.Model(&domain.Campaign{}).
		Select("category, COUNT(*) AS count, COALESCE(SUM(raised_amount),0) AS raised").
		Group("category").
		Scan(&categoryStats)

	var leaderboard []domain.NGO
	s.db.Preload("User").Order("transparency_score DESC").Limit(10).Find(&leaderboard)

	chainHealth, _ := s.audit.VerifyChain()

	utilRate := 0.0
	if sums.TotalReleased > 0 {
		utilRate = math.Min(100, (sums.TotalUtilized/sums.TotalReleased)*100)
	}

	return map[string]any{
		"kpis": map[string]any{
			"total_users":          totalUsers,
			"phone_verified_users": phoneVerifiedUsers,
			"pending_ngos":         pendingNGOs,
			"approved_ngos":        approvedNGOs,
			"pending_campaigns":    pendingCampaigns,
			"submitted_milestones": submittedMilestones,
			"open_fraud_reports":   openFraud,
			"total_raised":         sums.TotalRaised,
			"total_released":       sums.TotalReleased,
			"escrow_held":          sums.TotalRaised - sums.TotalReleased,
			"total_utilized":       sums.TotalUtilized,
			"utilization_rate_pct": utilRate,
		},
		"category_breakdown": categoryStats,
		"ngo_leaderboard":    leaderboard,
		"audit_chain_health": chainHealth,
	}, nil
}

func (s *AdminService) ListNGOs(status string) ([]domain.NGO, error) {
	q := s.db.Preload("User").Order("created_at DESC")
	if status != "" && status != "all" {
		q = q.Where("verified_status = ?", status)
	}
	var list []domain.NGO
	err := q.Find(&list).Error
	return list, err
}

func (s *AdminService) ReviewNGO(adminID, ngoID uint, in ReviewDecisionInput) (*domain.NGO, error) {
	var ngo domain.NGO
	if err := s.db.Preload("User").First(&ngo, ngoID).Error; err != nil {
		return nil, errors.New("NGO not found")
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		now := time.Now().UTC()
		if in.Decision == "approve" {
			ngo.VerifiedStatus = domain.NGOStatusApproved
			ngo.RejectionReason = ""
			ngo.VerifiedAt = &now
		} else {
			ngo.VerifiedStatus = domain.NGOStatusRejected
			ngo.RejectionReason = strings.TrimSpace(in.Reason)
		}
		if err := tx.Save(&ngo).Error; err != nil {
			return err
		}

		score, err := RecalculateNGOTransparencyScore(tx, ngo.NGOID)
		if err != nil {
			return err
		}
		ngo.TransparencyScore = score

		action := "ngo_verified"
		title := "NGO Account Approved!"
		msg := fmt.Sprintf("Congratulations! '%s' has been verified. You can now publish fundraising campaigns.", ngo.OrgName)
		if in.Decision == "reject" {
			action = "ngo_rejected"
			title = "NGO Verification Update"
			msg = fmt.Sprintf("Your NGO verification requires revision: %s", ngo.RejectionReason)
		}

		if err := s.audit.Record(tx, "ngo", ngo.NGOID, action, &adminID, domain.JSONMap{
			"org_name": ngo.OrgName,
			"decision": in.Decision,
			"reason":   in.Reason,
		}); err != nil {
			return err
		}

		email := ""
		if ngo.User != nil {
			email = ngo.User.Email
		}
		s.notif.Notify(tx, ngo.UserID, email, title, msg, "compliance")
		return nil
	})

	return &ngo, err
}

func (s *AdminService) ListCampaignsForAdmin(status string) ([]domain.Campaign, error) {
	q := s.db.Preload("NGO").Preload("Milestones", func(db *gorm.DB) *gorm.DB {
		return db.Order("phase_order ASC")
	}).Order("created_at DESC")
	if status != "" && status != "all" {
		q = q.Where("status = ?", status)
	}
	var list []domain.Campaign
	err := q.Find(&list).Error
	return list, err
}

func (s *AdminService) ReviewCampaign(adminID, campaignID uint, in ReviewDecisionInput) (*domain.Campaign, error) {
	var camp domain.Campaign
	if err := s.db.Preload("NGO").First(&camp, campaignID).Error; err != nil {
		return nil, errors.New("campaign not found")
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		action := "campaign_approved"
		if in.Decision == "approve" {
			camp.Status = domain.CampaignActive
			camp.RejectionReason = ""
			// Activate Phase 1 milestone
			tx.Model(&domain.Milestone{}).
				Where("campaign_id = ? AND phase_order = 1", camp.CampaignID).
				Update("status", domain.MilestoneActive)
		} else {
			action = "campaign_rejected"
			camp.Status = domain.CampaignRejected
			camp.RejectionReason = strings.TrimSpace(in.Reason)
		}

		if err := tx.Save(&camp).Error; err != nil {
			return err
		}

		if err := s.audit.Record(tx, "campaign", camp.CampaignID, action, &adminID, domain.JSONMap{
			"title":    camp.Title,
			"decision": in.Decision,
			"reason":   in.Reason,
		}); err != nil {
			return err
		}

		if camp.NGO != nil {
			s.notif.Notify(tx, camp.NGO.UserID, "",
				"Campaign Review: "+strings.ToUpper(in.Decision),
				fmt.Sprintf("Campaign '%s' status is now %s.", camp.Title, camp.Status),
				"campaign",
			)
		}
		return nil
	})
	return &camp, err
}

func (s *AdminService) ListSubmittedMilestones() ([]map[string]any, error) {
	var milestones []domain.Milestone
	err := s.db.
		Preload("Expenses").
		Where("status = ?", domain.MilestoneSubmitted).
		Order("updated_at ASC").
		Find(&milestones).Error
	if err != nil {
		return nil, err
	}

	out := make([]map[string]any, 0, len(milestones))
	for _, m := range milestones {
		var camp domain.Campaign
		s.db.Preload("NGO").First(&camp, m.CampaignID)
		out = append(out, map[string]any{
			"milestone":      m,
			"campaign":       camp,
			"escrow_balance": math.Max(0, camp.RaisedAmount-camp.ReleasedAmount),
		})
	}
	return out, nil
}

// ReviewMilestoneAndReleaseFunds implements Milestone-Gated Fund Release + Transparency Score Update + Hash-Chained Audit.
func (s *AdminService) ReviewMilestoneAndReleaseFunds(adminID, milestoneID uint, in ReviewDecisionInput) (*domain.Milestone, error) {
	var ms domain.Milestone
	if err := s.db.First(&ms, milestoneID).Error; err != nil {
		return nil, errors.New("milestone not found")
	}

	var camp domain.Campaign
	if err := s.db.Preload("NGO").First(&camp, ms.CampaignID).Error; err != nil {
		return nil, errors.New("campaign not found")
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		now := time.Now().UTC()
		ms.AdminFeedback = strings.TrimSpace(in.Reason)

		if in.Decision == "reject" {
			ms.Status = domain.MilestoneRejected
			if err := tx.Save(&ms).Error; err != nil {
				return err
			}
			if _, err := RecalculateNGOTransparencyScore(tx, camp.NGOID); err != nil {
				return err
			}
			if camp.NGO != nil {
				s.notif.Notify(tx, camp.NGO.UserID, "",
					"Milestone Evidence Needs Revision",
					fmt.Sprintf("Milestone '%s' for '%s' requires revision: %s", ms.Title, camp.Title, ms.AdminFeedback),
					"milestone",
				)
			}
			return s.audit.Record(tx, "milestone", ms.MilestoneID, "milestone_rejected", &adminID, domain.JSONMap{
				"campaign_id": camp.CampaignID,
				"feedback":    ms.AdminFeedback,
			})
		}

		// Approve & Release Milestone-Gated Funds from Campaign Escrow
		availableEscrow := math.Max(0, camp.RaisedAmount-camp.ReleasedAmount)
		remainingMilestoneNeed := math.Max(0, ms.TargetAmount-ms.ReleasedAmount)
		trancheToRelease := math.Min(availableEscrow, remainingMilestoneNeed)

		ms.Status = domain.MilestoneVerified
		ms.ReleasedAmount += trancheToRelease
		ms.VerifiedBy = &adminID
		ms.VerifiedAt = &now
		if err := tx.Save(&ms).Error; err != nil {
			return err
		}

		if trancheToRelease > 0 {
			if err := tx.Model(&domain.Campaign{}).
				Where("campaign_id = ?", camp.CampaignID).
				UpdateColumn("released_amount", gorm.Expr("released_amount + ?", trancheToRelease)).Error; err != nil {
				return err
			}
		}

		// Unlock next-phase milestone
		tx.Model(&domain.Milestone{}).
			Where("campaign_id = ? AND phase_order = ? AND status = ?", camp.CampaignID, ms.PhaseOrder+1, domain.MilestonePending).
			Update("status", domain.MilestoneActive)

		newScore, err := RecalculateNGOTransparencyScore(tx, camp.NGOID)
		if err != nil {
			return err
		}

		if err := s.audit.Record(tx, "milestone", ms.MilestoneID, "milestone_verified_funds_released", &adminID, domain.JSONMap{
			"campaign_id":            camp.CampaignID,
			"phase_order":            ms.PhaseOrder,
			"released_amount":        trancheToRelease,
			"new_transparency_score": newScore,
		}); err != nil {
			return err
		}

		// Notify NGO
		if camp.NGO != nil {
			s.notif.Notify(tx, camp.NGO.UserID, "",
				"Milestone Verified & Funds Released!",
				fmt.Sprintf("Phase %d ('%s') verified! INR %.2f released from escrow. Updated Transparency Score: %.1f/100.", ms.PhaseOrder, ms.Title, trancheToRelease, newScore),
				"milestone",
			)
		}

		// Notify all Donors who contributed to this campaign
		var donorIDs []uint
		tx.Model(&domain.Donation{}).
			Where("campaign_id = ? AND payment_status = ?", camp.CampaignID, domain.PaymentCaptured).
			Distinct("donor_id").
			Pluck("donor_id", &donorIDs)
		for _, dID := range donorIDs {
			s.notif.Notify(tx, dID, "",
				"Impact Update: Milestone Verified!",
				fmt.Sprintf("'%s' completed '%s' — verified by Admin! INR %.2f unlocked for field impact.", camp.Title, ms.Title, trancheToRelease),
				"milestone",
			)
		}

		return nil
	})
	return &ms, err
}

func (s *AdminService) ListFraudReports(status string) ([]domain.FraudReport, error) {
	q := s.db.Preload("Campaign").Preload("Campaign.NGO").Preload("Reporter").Order("created_at DESC")
	if status != "" && status != "all" {
		q = q.Where("status = ?", status)
	}
	var list []domain.FraudReport
	err := q.Find(&list).Error
	return list, err
}

func (s *AdminService) ResolveFraudReport(adminID, reportID uint, in ResolveFraudInput) (*domain.FraudReport, error) {
	var rep domain.FraudReport
	if err := s.db.Preload("Campaign").First(&rep, reportID).Error; err != nil {
		return nil, errors.New("fraud report not found")
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		now := time.Now().UTC()
		rep.Status = in.Status
		rep.AdminNotes = strings.TrimSpace(in.AdminNotes)
		rep.ResolvedBy = &adminID
		if in.Status == "resolved" || in.Status == "dismissed" {
			rep.ResolvedAt = &now
		}
		if err := tx.Save(&rep).Error; err != nil {
			return err
		}

		if rep.Campaign != nil && in.Status == "resolved" {
			// Freeze campaign to closed and penalize transparency score
			tx.Model(&domain.Campaign{}).Where("campaign_id = ?", rep.CampaignID).Update("status", domain.CampaignClosed)
			_, _ = RecalculateNGOTransparencyScore(tx, rep.Campaign.NGOID)
		}

		return s.audit.Record(tx, "fraud_report", rep.ReportID, "fraud_report_"+in.Status, &adminID, domain.JSONMap{
			"campaign_id": rep.CampaignID,
			"notes":       rep.AdminNotes,
		})
	})
	return &rep, err
}

func (s *AdminService) GenerateSystemReport() (map[string]any, error) {
	overview, err := s.GetOverview()
	if err != nil {
		return nil, err
	}
	var ngos []domain.NGO
	s.db.Order("transparency_score DESC").Find(&ngos)

	var recentDonations []domain.Donation
	s.db.Preload("Donor").Preload("Campaign").
		Where("payment_status = ?", domain.PaymentCaptured).
		Order("donated_at DESC").
		Limit(50).
		Find(&recentDonations)

	return map[string]any{
		"generated_at_utc": time.Now().UTC(),
		"overview":         overview,
		"ngo_leaderboard":  ngos,
		"recent_donations": recentDonations,
	}, nil
}

type UserAccessActionInput struct {
	Action string `json:"action" binding:"required,oneof=unlock suspend activate"`
}

func (s *AdminService) ListUsers(roleFilter string) ([]domain.User, error) {
	q := s.db.Preload("NGO").Order("created_at DESC")
	if roleFilter != "" && roleFilter != "all" {
		q = q.Where("role = ?", roleFilter)
	}
	var users []domain.User
	err := q.Find(&users).Error
	return users, err
}

func (s *AdminService) UpdateUserAccess(adminID, targetUserID uint, in UserAccessActionInput) (*domain.User, error) {
	var u domain.User
	if err := s.db.Preload("NGO").First(&u, targetUserID).Error; err != nil {
		return nil, errors.New("user not found")
	}
	if u.Role == domain.RoleAdmin && in.Action == "suspend" {
		return nil, errors.New("cannot suspend a Platform Admin account")
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		switch in.Action {
		case "unlock":
			u.LockedUntil = nil
			u.FailedLoginAttempts = 0
		case "suspend":
			u.IsActive = false
		case "activate":
			u.IsActive = true
			u.LockedUntil = nil
			u.FailedLoginAttempts = 0
		}
		if err := tx.Save(&u).Error; err != nil {
			return err
		}
		return s.audit.Record(tx, "user", u.UserID, "admin_user_"+in.Action, &adminID, domain.JSONMap{
			"target_email": u.Email,
			"role":         u.Role,
		})
	})
	return &u, err
}
