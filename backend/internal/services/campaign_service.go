package services

import (
	"errors"
	"strings"
	"time"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
	"gorm.io/gorm"
)

type TierInput struct {
	Title             string  `json:"title" binding:"required"`
	Amount            float64 `json:"amount" binding:"required,gt=0"`
	ImpactDescription string  `json:"impact_description" binding:"required"`
}

type MilestoneInput struct {
	PhaseOrder   int      `json:"phase_order"`
	Title        string   `json:"title" binding:"required"`
	Description  string   `json:"description" binding:"required"`
	TargetAmount float64  `json:"target_amount" binding:"required,gt=0"`
	DueDate      string   `json:"due_date"`
}

type CreateCampaignInput struct {
	Title         string           `json:"title" binding:"required,min=5,max=200"`
	Category      string           `json:"category" binding:"required,oneof=health animal_welfare education other"`
	Description   string           `json:"description" binding:"required,min=20"`
	BannerURL     string           `json:"banner_url"`
	TargetAmount  float64          `json:"target_amount" binding:"required,gt=0"`
	Location      string           `json:"location" binding:"required"`
	StartDate     string           `json:"start_date" binding:"required"`
	EndDate       string           `json:"end_date" binding:"required"`
	SubmitForReview bool           `json:"submit_for_review"`
	Tiers         []TierInput      `json:"tiers"`
	Milestones    []MilestoneInput `json:"milestones" binding:"required,min=1"`
}

type SubmitMilestoneEvidenceInput struct {
	EvidenceFiles []string `json:"evidence_files" binding:"required,min=1"`
	ProgressNotes string   `json:"progress_notes" binding:"required,min=10"`
}

type CreateExpenseInput struct {
	ItemName   string  `json:"item_name" binding:"required,min=2,max=150"`
	VendorName string  `json:"vendor_name" binding:"required"`
	Amount     float64 `json:"amount" binding:"required,gt=0"`
	InvoiceURL string  `json:"invoice_url" binding:"required"`
	Notes      string  `json:"notes"`
}

type SubmitCompletionInput struct {
	CompletionReportURL string `json:"completion_report_url" binding:"required"`
	CompletionNotes     string `json:"completion_notes" binding:"required,min=10"`
}

type FlagCampaignInput struct {
	Reason      string `json:"reason" binding:"required,min=3,max=100"`
	Details     string `json:"details" binding:"required,min=10"`
	EvidenceURL string `json:"evidence_url"`
}

type CampaignService struct {
	db    *gorm.DB
	audit *AuditService
	notif *NotificationService
}

func NewCampaignService(db *gorm.DB, audit *AuditService, notif *NotificationService) *CampaignService {
	return &CampaignService{db: db, audit: audit, notif: notif}
}

func (s *CampaignService) ListPublic(search, category, status string) ([]domain.Campaign, error) {
	q := s.db.Preload("NGO").Preload("Milestones", func(db *gorm.DB) *gorm.DB {
		return db.Order("phase_order ASC")
	})

	if status != "" {
		q = q.Where("status = ?", status)
	} else {
		q = q.Where("status IN ?", []string{domain.CampaignActive, domain.CampaignInProgress, domain.CampaignCompleted})
	}

	if category != "" && category != "all" {
		q = q.Where("category = ?", category)
	}

	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		q = q.Where("title ILIKE ? OR description ILIKE ? OR location ILIKE ?", like, like, like)
	}

	var list []domain.Campaign
	err := q.Order("created_at DESC").Find(&list).Error
	return list, err
}

func (s *CampaignService) GetDetail(campaignID uint) (map[string]any, error) {
	var c domain.Campaign
	err := s.db.
		Preload("NGO").
		Preload("Tiers", func(db *gorm.DB) *gorm.DB { return db.Order("sort_order ASC") }).
		Preload("Milestones", func(db *gorm.DB) *gorm.DB { return db.Order("phase_order ASC") }).
		Preload("Milestones.Expenses", func(db *gorm.DB) *gorm.DB { return db.Order("uploaded_at DESC") }).
		Preload("Expenses", func(db *gorm.DB) *gorm.DB { return db.Order("uploaded_at DESC") }).
		First(&c, campaignID).Error
	if err != nil {
		return nil, errors.New("campaign not found")
	}

	var donations []domain.Donation
	s.db.Preload("Donor").
		Where("campaign_id = ? AND payment_status = ?", campaignID, domain.PaymentCaptured).
		Order("donated_at DESC").
		Limit(30).
		Find(&donations)

	// Respect donor anonymity in public responses
	publicDonations := make([]map[string]any, 0, len(donations))
	for _, d := range donations {
		donorName := "Supporter"
		if d.IsAnonymous {
			donorName = "Anonymous Donor"
		} else if d.Donor != nil {
			donorName = d.Donor.Name
		}
		publicDonations = append(publicDonations, map[string]any{
			"donation_id":   d.DonationID,
			"donor_name":    donorName,
			"amount":        d.Amount,
			"currency":      d.Currency,
			"donor_message": d.DonorMessage,
			"donated_at":    d.DonatedAt,
		})
	}

	escrowBalance := c.RaisedAmount - c.ReleasedAmount
	if escrowBalance < 0 {
		escrowBalance = 0
	}

	return map[string]any{
		"campaign":           c,
		"recent_donations":   publicDonations,
		"escrow_balance":     escrowBalance,
		"unutilized_release": c.ReleasedAmount - c.UtilizedAmount,
	}, nil
}

func (s *CampaignService) GetNGODashboard(ngoUserID uint) (map[string]any, error) {
	var ngo domain.NGO
	if err := s.db.Preload("User").Where("user_id = ?", ngoUserID).First(&ngo).Error; err != nil {
		return nil, errors.New("NGO profile not found")
	}

	var campaigns []domain.Campaign
	if err := s.db.
		Preload("Tiers").
		Preload("Milestones", func(db *gorm.DB) *gorm.DB { return db.Order("phase_order ASC") }).
		Preload("Milestones.Expenses", func(db *gorm.DB) *gorm.DB { return db.Order("uploaded_at DESC") }).
		Where("ngo_id = ?", ngo.NGOID).
		Order("created_at DESC").
		Find(&campaigns).Error; err != nil {
		return nil, err
	}

	var totalRaised, totalReleased, totalUtilized float64
	var verifiedMsCount, actionableMsCount int
	hasEvidence := false
	campaignIDs := make([]uint, 0, len(campaigns))
	expenseLedger := make([]map[string]any, 0)

	for _, c := range campaigns {
		totalRaised += c.RaisedAmount
		totalReleased += c.ReleasedAmount
		totalUtilized += c.UtilizedAmount
		if c.CompletionReportURL != "" {
			hasEvidence = true
		}
		campaignIDs = append(campaignIDs, c.CampaignID)

		for _, m := range c.Milestones {
			if len(m.EvidenceFiles) > 0 {
				hasEvidence = true
			}
			if m.Status == domain.MilestoneVerified {
				verifiedMsCount++
				actionableMsCount++
			} else if m.Status == domain.MilestoneSubmitted || m.Status == domain.MilestoneRejected {
				actionableMsCount++
			}
			for _, exp := range m.Expenses {
				expenseLedger = append(expenseLedger, map[string]any{
					"expense_id":     exp.ExpenseID,
					"campaign_id":    c.CampaignID,
					"campaign_title": c.Title,
					"phase_order":    m.PhaseOrder,
					"milestone_title": m.Title,
					"item_name":      exp.ItemName,
					"vendor_name":    exp.VendorName,
					"amount":         exp.Amount,
					"invoice_url":    exp.InvoiceURL,
					"notes":          exp.Notes,
					"uploaded_at":    exp.UploadedAt,
				})
			}
		}
	}

	var totalDonors int64
	recentDonations := make([]map[string]any, 0)
	var confirmedFlags int64

	if len(campaignIDs) > 0 {
		s.db.Model(&domain.Donation{}).
			Where("campaign_id IN ? AND payment_status = ?", campaignIDs, domain.PaymentCaptured).
			Distinct("donor_id").
			Count(&totalDonors)

		s.db.Model(&domain.FraudReport{}).
			Where("campaign_id IN ? AND status = ?", campaignIDs, "resolved").
			Count(&confirmedFlags)

		var rawDons []domain.Donation
		s.db.Preload("Donor").Preload("Campaign").
			Where("campaign_id IN ? AND payment_status = ?", campaignIDs, domain.PaymentCaptured).
			Order("donated_at DESC").
			Limit(40).
			Find(&rawDons)

		for _, d := range rawDons {
			dName := "Supporter"
			if d.IsAnonymous {
				dName = "Anonymous Donor"
			} else if d.Donor != nil {
				dName = d.Donor.Name
			}
			cTitle := ""
			if d.Campaign != nil {
				cTitle = d.Campaign.Title
			}
			recentDonations = append(recentDonations, map[string]any{
				"donation_id":     d.DonationID,
				"campaign_id":     d.CampaignID,
				"campaign_title":  cTitle,
				"donor_name":      dName,
				"amount":          d.Amount,
				"transaction_ref": d.TransactionRef,
				"is_recurring":    d.IsRecurring,
				"donor_message":   d.DonorMessage,
				"donated_at":      d.DonatedAt,
			})
		}
	}

	// Score Breakdown Itemization
	basePts := 50.0
	msPts := 0.0
	invPts := 0.0
	evPts := 0.0
	penaltyPts := float64(confirmedFlags) * 15.0

	if ngo.VerifiedStatus == domain.NGOStatusApproved {
		basePts = 60.0
		if actionableMsCount > 0 {
			r := float64(verifiedMsCount) / float64(actionableMsCount)
			if r > 1 {
				r = 1
			}
			msPts = r * 20.0
		} else {
			msPts = 10.0
		}
		if totalReleased > 0 {
			u := totalUtilized / totalReleased
			if u > 1 {
				u = 1
			}
			invPts = u * 15.0
		} else {
			invPts = 7.5
		}
		if hasEvidence {
			evPts = 5.0
		}
	} else if ngo.VerifiedStatus == domain.NGOStatusRejected {
		basePts = 20.0
	}

	utilPct := 0.0
	if totalReleased > 0 {
		utilPct = (totalUtilized / totalReleased) * 100
		if utilPct > 100 {
			utilPct = 100
		}
	}
	unaccounted := totalReleased - totalUtilized
	if unaccounted < 0 {
		unaccounted = 0
	}

	return map[string]any{
		"ngo":              ngo,
		"campaigns":        campaigns,
		"expense_ledger":   expenseLedger,
		"recent_donations": recentDonations,
		"score_breakdown": map[string]any{
			"base_kyc_points":            basePts,
			"milestone_points":           msPts,
			"invoice_utilization_points": invPts,
			"evidence_bonus_points":      evPts,
			"compliance_penalty_points":  penaltyPts,
			"total_score":                ngo.TransparencyScore,
		},
		"analytics": map[string]any{
			"total_campaigns":      len(campaigns),
			"total_raised":         totalRaised,
			"total_released":       totalReleased,
			"held_in_escrow":       totalRaised - totalReleased,
			"total_utilized":       totalUtilized,
			"unaccounted_released": unaccounted,
			"utilization_rate_pct": utilPct,
			"unique_donors":        totalDonors,
			"transparency_score":   ngo.TransparencyScore,
		},
	}, nil
}

func (s *CampaignService) CreateCampaign(ngoUserID uint, in CreateCampaignInput) (*domain.Campaign, error) {
	var ngo domain.NGO
	if err := s.db.Where("user_id = ?", ngoUserID).First(&ngo).Error; err != nil {
		return nil, errors.New("NGO profile not found")
	}
	if ngo.VerifiedStatus != domain.NGOStatusApproved {
		return nil, errors.New("your NGO must be verified and approved by Platform Admin before creating campaigns")
	}

	startDate, err := time.Parse("2006-01-02", in.StartDate)
	if err != nil {
		return nil, errors.New("invalid start_date (expected YYYY-MM-DD)")
	}
	endDate, err := time.Parse("2006-01-02", in.EndDate)
	if err != nil || endDate.Before(startDate) {
		return nil, errors.New("end_date must be YYYY-MM-DD and on or after start_date")
	}

	initialStatus := domain.CampaignDraft
	if in.SubmitForReview {
		initialStatus = domain.CampaignPendingApproval
	}

	var created domain.Campaign
	err = s.db.Transaction(func(tx *gorm.DB) error {
		created = domain.Campaign{
			NGOID:        ngo.NGOID,
			Title:        strings.TrimSpace(in.Title),
			Category:     in.Category,
			Description:  strings.TrimSpace(in.Description),
			BannerURL:    strings.TrimSpace(in.BannerURL),
			TargetAmount: in.TargetAmount,
			Location:     strings.TrimSpace(in.Location),
			StartDate:    startDate,
			EndDate:      endDate,
			Status:       initialStatus,
		}
		if err := tx.Create(&created).Error; err != nil {
			return err
		}

		for idx, t := range in.Tiers {
			tier := domain.CampaignTier{
				CampaignID:        created.CampaignID,
				Title:             strings.TrimSpace(t.Title),
				Amount:            t.Amount,
				ImpactDescription: strings.TrimSpace(t.ImpactDescription),
				SortOrder:         idx + 1,
			}
			if err := tx.Create(&tier).Error; err != nil {
				return err
			}
		}

		for idx, m := range in.Milestones {
			order := m.PhaseOrder
			if order <= 0 {
				order = idx + 1
			}
			var duePtr *time.Time
			if strings.TrimSpace(m.DueDate) != "" {
				if parsed, err := time.Parse("2006-01-02", m.DueDate); err == nil {
					duePtr = &parsed
				}
			}
			ms := domain.Milestone{
				CampaignID:    created.CampaignID,
				PhaseOrder:    order,
				Title:         strings.TrimSpace(m.Title),
				Description:   strings.TrimSpace(m.Description),
				TargetAmount:  m.TargetAmount,
				DueDate:       duePtr,
				Status:        domain.MilestonePending,
				EvidenceFiles: domain.StringSlice{},
			}
			if err := tx.Create(&ms).Error; err != nil {
				return err
			}
		}

		return s.audit.Record(tx, "campaign", created.CampaignID, "campaign_created", &ngoUserID, domain.JSONMap{
			"title":         created.Title,
			"target_amount": created.TargetAmount,
			"status":        created.Status,
		})
	})
	if err != nil {
		return nil, err
	}

	s.db.Preload("Tiers").Preload("Milestones").First(&created, created.CampaignID)
	return &created, nil
}

func (s *CampaignService) SubmitDraftForApproval(ngoUserID, campaignID uint) (*domain.Campaign, error) {
	var ngo domain.NGO
	if err := s.db.Where("user_id = ?", ngoUserID).First(&ngo).Error; err != nil {
		return nil, errors.New("NGO profile not found")
	}

	var camp domain.Campaign
	if err := s.db.Where("campaign_id = ? AND ngo_id = ?", campaignID, ngo.NGOID).First(&camp).Error; err != nil {
		return nil, errors.New("campaign not found")
	}
	if camp.Status != domain.CampaignDraft && camp.Status != domain.CampaignRejected {
		return nil, errors.New("only draft or rejected campaigns can be submitted for approval")
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		camp.Status = domain.CampaignPendingApproval
		camp.RejectionReason = ""
		if err := tx.Save(&camp).Error; err != nil {
			return err
		}
		return s.audit.Record(tx, "campaign", camp.CampaignID, "campaign_submitted_for_approval", &ngoUserID, domain.JSONMap{
			"title": camp.Title,
		})
	})
	return &camp, err
}

func (s *CampaignService) SubmitMilestoneEvidence(ngoUserID, milestoneID uint, in SubmitMilestoneEvidenceInput) (*domain.Milestone, error) {
	var ngo domain.NGO
	if err := s.db.Where("user_id = ?", ngoUserID).First(&ngo).Error; err != nil {
		return nil, errors.New("NGO profile not found")
	}

	var ms domain.Milestone
	if err := s.db.First(&ms, milestoneID).Error; err != nil {
		return nil, errors.New("milestone not found")
	}

	var camp domain.Campaign
	if err := s.db.Where("campaign_id = ? AND ngo_id = ?", ms.CampaignID, ngo.NGOID).First(&camp).Error; err != nil {
		return nil, errors.New("milestone does not belong to your NGO")
	}

	if ms.Status == domain.MilestoneVerified {
		return nil, errors.New("milestone is already verified")
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		ms.EvidenceFiles = domain.StringSlice(in.EvidenceFiles)
		ms.ProgressNotes = strings.TrimSpace(in.ProgressNotes)
		ms.Status = domain.MilestoneSubmitted
		if err := tx.Save(&ms).Error; err != nil {
			return err
		}

		return s.audit.Record(tx, "milestone", ms.MilestoneID, "milestone_evidence_submitted", &ngoUserID, domain.JSONMap{
			"campaign_id":   camp.CampaignID,
			"phase_order":   ms.PhaseOrder,
			"evidence_urls": len(in.EvidenceFiles),
		})
	})
	return &ms, err
}

func (s *CampaignService) LogExpense(ngoUserID, milestoneID uint, in CreateExpenseInput) (*domain.Expense, error) {
	var ngo domain.NGO
	if err := s.db.Where("user_id = ?", ngoUserID).First(&ngo).Error; err != nil {
		return nil, errors.New("NGO profile not found")
	}

	var ms domain.Milestone
	if err := s.db.First(&ms, milestoneID).Error; err != nil {
		return nil, errors.New("milestone not found")
	}

	var camp domain.Campaign
	if err := s.db.Where("campaign_id = ? AND ngo_id = ?", ms.CampaignID, ngo.NGOID).First(&camp).Error; err != nil {
		return nil, errors.New("milestone does not belong to your NGO")
	}

	var exp domain.Expense
	err := s.db.Transaction(func(tx *gorm.DB) error {
		exp = domain.Expense{
			MilestoneID: ms.MilestoneID,
			CampaignID:  camp.CampaignID,
			ItemName:    strings.TrimSpace(in.ItemName),
			VendorName:  strings.TrimSpace(in.VendorName),
			Amount:      in.Amount,
			InvoiceURL:  strings.TrimSpace(in.InvoiceURL),
			Notes:       strings.TrimSpace(in.Notes),
			UploadedBy:  ngoUserID,
		}
		if err := tx.Create(&exp).Error; err != nil {
			return err
		}

		if err := tx.Model(&domain.Campaign{}).
			Where("campaign_id = ?", camp.CampaignID).
			UpdateColumn("utilized_amount", gorm.Expr("utilized_amount + ?", in.Amount)).Error; err != nil {
			return err
		}

		if _, err := RecalculateNGOTransparencyScore(tx, ngo.NGOID); err != nil {
			return err
		}

		return s.audit.Record(tx, "expense", exp.ExpenseID, "expense_invoice_logged", &ngoUserID, domain.JSONMap{
			"campaign_id":  camp.CampaignID,
			"milestone_id": ms.MilestoneID,
			"item_name":    exp.ItemName,
			"amount":       exp.Amount,
		})
	})
	return &exp, err
}

func (s *CampaignService) SubmitCompletionReport(ngoUserID, campaignID uint, in SubmitCompletionInput) (*domain.Campaign, error) {
	var ngo domain.NGO
	if err := s.db.Where("user_id = ?", ngoUserID).First(&ngo).Error; err != nil {
		return nil, errors.New("NGO profile not found")
	}

	var camp domain.Campaign
	if err := s.db.Preload("Milestones").Where("campaign_id = ? AND ngo_id = ?", campaignID, ngo.NGOID).First(&camp).Error; err != nil {
		return nil, errors.New("campaign not found")
	}

	for _, m := range camp.Milestones {
		if m.Status != domain.MilestoneVerified {
			return nil, errors.New("all campaign milestones must be verified by Admin before marking campaign completed")
		}
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		camp.CompletionReportURL = strings.TrimSpace(in.CompletionReportURL)
		camp.CompletionNotes = strings.TrimSpace(in.CompletionNotes)
		camp.Status = domain.CampaignCompleted
		if err := tx.Save(&camp).Error; err != nil {
			return err
		}

		if _, err := RecalculateNGOTransparencyScore(tx, ngo.NGOID); err != nil {
			return err
		}

		return s.audit.Record(tx, "campaign", camp.CampaignID, "campaign_completed", &ngoUserID, domain.JSONMap{
			"completion_report_url": camp.CompletionReportURL,
		})
	})
	return &camp, err
}

func (s *CampaignService) FlagCampaign(reporterID, campaignID uint, in FlagCampaignInput) (*domain.FraudReport, error) {
	var camp domain.Campaign
	if err := s.db.First(&camp, campaignID).Error; err != nil {
		return nil, errors.New("campaign not found")
	}

	var report domain.FraudReport
	err := s.db.Transaction(func(tx *gorm.DB) error {
		report = domain.FraudReport{
			CampaignID:  campaignID,
			ReporterID:  reporterID,
			Reason:      strings.TrimSpace(in.Reason),
			Details:     strings.TrimSpace(in.Details),
			EvidenceURL: strings.TrimSpace(in.EvidenceURL),
			Status:      "open",
		}
		if err := tx.Create(&report).Error; err != nil {
			return err
		}

		return s.audit.Record(tx, "fraud_report", report.ReportID, "campaign_flagged", &reporterID, domain.JSONMap{
			"campaign_id": campaignID,
			"reason":      report.Reason,
		})
	})
	return &report, err
}
