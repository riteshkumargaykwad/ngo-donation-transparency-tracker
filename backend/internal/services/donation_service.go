package services

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/payment"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/receipt"
	"gorm.io/gorm"
)

type InitiateDonationInput struct {
	CampaignID   uint    `json:"campaign_id" binding:"required"`
	TierID       *uint   `json:"tier_id"`
	Amount       float64 `json:"amount" binding:"required,gt=0"`
	IsRecurring  bool    `json:"is_recurring"`
	IsAnonymous  bool    `json:"is_anonymous"`
	DonorMessage string  `json:"donor_message"`
}

type VerifyDonationInput struct {
	DonationID       uint   `json:"donation_id" binding:"required"`
	GatewayOrderID   string `json:"gateway_order_id" binding:"required"`
	GatewayPaymentID string `json:"gateway_payment_id" binding:"required"`
	GatewaySignature string `json:"gateway_signature" binding:"required"`
}

type DonationService struct {
	db      *gorm.DB
	gateway payment.Gateway
	audit   *AuditService
	notif   *NotificationService
}

func NewDonationService(db *gorm.DB, gw payment.Gateway, audit *AuditService, notif *NotificationService) *DonationService {
	return &DonationService{
		db:      db,
		gateway: gw,
		audit:   audit,
		notif:   notif,
	}
}

func (s *DonationService) InitiateOrder(donorID uint, in InitiateDonationInput) (map[string]any, error) {
	var camp domain.Campaign
	if err := s.db.First(&camp, in.CampaignID).Error; err != nil {
		return nil, errors.New("campaign not found")
	}

	if camp.Status != domain.CampaignActive && camp.Status != domain.CampaignInProgress {
		return nil, fmt.Errorf("campaign is currently %q and not accepting new donations", camp.Status)
	}

	txRef := "TXN-" + strings.ToUpper(strings.ReplaceAll(uuid.NewString(), "-", "")[:12])
	orderRes, err := s.gateway.CreateOrder(in.Amount, txRef)
	if err != nil {
		return nil, err
	}

	don := domain.Donation{
		DonorID:         donorID,
		CampaignID:      in.CampaignID,
		TierID:          in.TierID,
		Amount:          in.Amount,
		Currency:        "INR",
		TransactionRef:  txRef,
		GatewayProvider: s.gateway.DriverName(),
		GatewayOrderID:  orderRes.OrderID,
		PaymentStatus:   domain.PaymentPending,
		IsRecurring:     in.IsRecurring,
		IsAnonymous:     in.IsAnonymous,
		DonorMessage:    strings.TrimSpace(in.DonorMessage),
	}
	if err := s.db.Create(&don).Error; err != nil {
		return nil, err
	}

	return map[string]any{
		"donation": don,
		"order":    orderRes,
	}, nil
}

func (s *DonationService) VerifyAndCapture(donorID uint, in VerifyDonationInput) (*domain.Donation, error) {
	var don domain.Donation
	if err := s.db.First(&don, in.DonationID).Error; err != nil {
		return nil, errors.New("donation record not found")
	}
	if don.DonorID != donorID {
		return nil, errors.New("unauthorized donation verification attempt")
	}
	if don.PaymentStatus == domain.PaymentCaptured {
		return &don, nil
	}
	if don.GatewayOrderID != in.GatewayOrderID {
		return nil, errors.New("gateway order_id mismatch")
	}

	if !s.gateway.VerifyPaymentSignature(in.GatewayOrderID, in.GatewayPaymentID, in.GatewaySignature) {
		_ = s.db.Model(&don).Update("payment_status", domain.PaymentFailed).Error
		return nil, errors.New("payment signature verification failed")
	}

	var donor domain.User
	_ = s.db.First(&donor, donorID)

	err := s.db.Transaction(func(tx *gorm.DB) error {
		var camp domain.Campaign
		if err := tx.Preload("NGO").First(&camp, don.CampaignID).Error; err != nil {
			return err
		}

		rcptNo := fmt.Sprintf("RCPT-%d-%05d", time.Now().UTC().Year(), don.DonationID)
		rcptURL := fmt.Sprintf("/api/v1/donations/%d/receipt", don.DonationID)

		don.GatewayPaymentID = in.GatewayPaymentID
		don.PaymentStatus = domain.PaymentCaptured
		don.ReceiptNumber = &rcptNo
		don.ReceiptURL = rcptURL
		if err := tx.Save(&don).Error; err != nil {
			return err
		}

		// Update campaign raised_amount & transition Active -> InProgress (State Diagram)
		newRaised := camp.RaisedAmount + don.Amount
		newStatus := camp.Status
		if camp.Status == domain.CampaignActive {
			newStatus = domain.CampaignInProgress
		}

		if err := tx.Model(&domain.Campaign{}).Where("campaign_id = ?", camp.CampaignID).Updates(map[string]any{
			"raised_amount": newRaised,
			"status":        newStatus,
		}).Error; err != nil {
			return err
		}

		// Ensure Phase 1 milestone is marked active if still pending
		tx.Model(&domain.Milestone{}).
			Where("campaign_id = ? AND phase_order = 1 AND status = ?", camp.CampaignID, domain.MilestonePending).
			Update("status", domain.MilestoneActive)

		if err := s.audit.Record(tx, "donation", don.DonationID, "donation_captured", &donorID, domain.JSONMap{
			"campaign_id":    camp.CampaignID,
			"amount":         don.Amount,
			"tx_ref":         don.TransactionRef,
			"receipt_number": rcptNo,
		}); err != nil {
			return err
		}

		s.notif.Notify(tx, donorID, donor.Email,
			"Donation Confirmed — "+rcptNo,
			fmt.Sprintf("Thank you! Your contribution of INR %.2f to '%s' is secured in milestone-gated escrow.", don.Amount, camp.Title),
			"donation",
		)

		if camp.NGO != nil {
			s.notif.Notify(tx, camp.NGO.UserID, "",
				"New Donation Received!",
				fmt.Sprintf("A contribution of INR %.2f was made to '%s'. Submit milestone evidence to unlock escrow tranches.", don.Amount, camp.Title),
				"donation",
			)
		}

		return nil
	})
	if err != nil {
		return nil, err
	}

	s.db.Preload("Campaign").Preload("Campaign.NGO").First(&don, don.DonationID)
	return &don, nil
}

func (s *DonationService) GetDonorDashboard(donorID uint) (map[string]any, error) {
	var donations []domain.Donation
	err := s.db.
		Preload("Campaign").
		Preload("Campaign.NGO").
		Preload("Campaign.Milestones", func(db *gorm.DB) *gorm.DB { return db.Order("phase_order ASC") }).
		Preload("Campaign.Milestones.Expenses").
		Where("donor_id = ? AND payment_status = ?", donorID, domain.PaymentCaptured).
		Order("donated_at DESC").
		Find(&donations).Error
	if err != nil {
		return nil, err
	}

	var totalContributed float64
	var recurringCount int
	causeBreakdown := make(map[string]float64)
	supportedCampaignMap := make(map[uint]domain.Campaign)
	timeline := make([]map[string]any, 0)

	for _, d := range donations {
		totalContributed += d.Amount
		if d.IsRecurring {
			recurringCount++
		}
		if d.Campaign != nil {
			supportedCampaignMap[d.CampaignID] = *d.Campaign
			causeBreakdown[d.Campaign.Category] += d.Amount
			timeline = append(timeline, map[string]any{
				"event_type":     "donation",
				"title":          fmt.Sprintf("Donated INR %.0f to %s", d.Amount, d.Campaign.Title),
				"subtitle":       fmt.Sprintf("Receipt %s • Ref %s", safeDeref(d.ReceiptNumber), d.TransactionRef),
				"timestamp":      d.DonatedAt,
				"campaign_id":    d.CampaignID,
				"donation_id":    d.DonationID,
				"receipt_number": d.ReceiptNumber,
			})
		}
	}

	var verifiedMilestonesCount int
	var totalInvoicesCount int
	var portfolioEscrow, portfolioReleased, portfolioUtilized float64
	supportedCampaigns := make([]domain.Campaign, 0, len(supportedCampaignMap))

	for _, c := range supportedCampaignMap {
		supportedCampaigns = append(supportedCampaigns, c)
		escrow := c.RaisedAmount - c.ReleasedAmount
		if escrow > 0 {
			portfolioEscrow += escrow
		}
		portfolioReleased += c.ReleasedAmount
		portfolioUtilized += c.UtilizedAmount

		for _, m := range c.Milestones {
			totalInvoicesCount += len(m.Expenses)
			if m.Status == domain.MilestoneVerified {
				verifiedMilestonesCount++
				ts := m.UpdatedAt
				if m.VerifiedAt != nil {
					ts = *m.VerifiedAt
				}
				timeline = append(timeline, map[string]any{
					"event_type":  "milestone_verified",
					"title":       fmt.Sprintf("Milestone Verified: %s", m.Title),
					"subtitle":    fmt.Sprintf("%s • INR %.0f released with %d vendor invoice(s)", c.Title, m.ReleasedAmount, len(m.Expenses)),
					"timestamp":   ts,
					"campaign_id": c.CampaignID,
				})
			}
			for _, exp := range m.Expenses {
				timeline = append(timeline, map[string]any{
					"event_type":  "invoice_logged",
					"title":       fmt.Sprintf("GST Invoice Verified: %s (INR %.0f)", exp.ItemName, exp.Amount),
					"subtitle":    fmt.Sprintf("Vendor: %s • %s", exp.VendorName, c.Title),
					"timestamp":   exp.UploadedAt,
					"campaign_id": c.CampaignID,
					"invoice_url": exp.InvoiceURL,
				})
			}
		}
	}

	utilizationPct := 0.0
	if portfolioReleased > 0 {
		utilizationPct = (portfolioUtilized / portfolioReleased) * 100
		if utilizationPct > 100 {
			utilizationPct = 100
		}
	}

	return map[string]any{
		"summary": map[string]any{
			"total_contributed":         totalContributed,
			"donation_count":            len(donations),
			"recurring_pledges":         recurringCount,
			"campaigns_supported":       len(supportedCampaignMap),
			"verified_milestones":       verifiedMilestonesCount,
			"verified_invoices":         totalInvoicesCount,
			"portfolio_escrow_held":     portfolioEscrow,
			"portfolio_released":        portfolioReleased,
			"portfolio_utilized":        portfolioUtilized,
			"portfolio_utilization_pct": utilizationPct,
			"estimated_80g_deduction":   totalContributed * 0.50,
		},
		"cause_breakdown":     causeBreakdown,
		"supported_campaigns": supportedCampaigns,
		"donations":           donations,
		"timeline":            timeline,
	}, nil
}

func (s *DonationService) BuildReceiptHTML(requesterID uint, requesterRole string, donationID uint) (string, string, error) {
	var don domain.Donation
	err := s.db.
		Preload("Donor").
		Preload("Campaign").
		Preload("Campaign.NGO").
		First(&don, donationID).Error
	if err != nil {
		return "", "", errors.New("donation not found")
	}

	if don.PaymentStatus != domain.PaymentCaptured {
		return "", "", errors.New("receipt is only available for captured donations")
	}

	if requesterRole != domain.RoleAdmin && don.DonorID != requesterID {
		if don.Campaign == nil || don.Campaign.NGO == nil || don.Campaign.NGO.UserID != requesterID {
			return "", "", errors.New("you do not have permission to view this receipt")
		}
	}

	donorName := "Donor"
	if don.Donor != nil {
		donorName = don.Donor.Name
	}
	campTitle := "Campaign"
	ngoName := "Verified NGO"
	ngoReg := "N/A"
	if don.Campaign != nil {
		campTitle = don.Campaign.Title
		if don.Campaign.NGO != nil {
			ngoName = don.Campaign.NGO.OrgName
			ngoReg = don.Campaign.NGO.RegNumber
		}
	}

	htmlDoc := receipt.RenderHTML(&don, donorName, campTitle, ngoName, ngoReg)
	rcptNo := safeDeref(don.ReceiptNumber)
	if rcptNo == "" {
		rcptNo = fmt.Sprintf("RCPT-%d", don.DonationID)
	}
	return htmlDoc, rcptNo, nil
}

func safeDeref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
