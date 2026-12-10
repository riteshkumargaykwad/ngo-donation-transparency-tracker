package database

import (
	"fmt"
	"log"
	"time"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/hashchain"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// SeedDemoData populates initial Admin, NGOs, Donor, Campaigns, Milestones, Expenses,
// Donations, and SHA-256 Hash-Chained AuditLog entries if the database is empty.
func SeedDemoData(db *gorm.DB) error {
	var userCount int64
	if err := db.Model(&domain.User{}).Count(&userCount).Error; err != nil {
		return err
	}
	if userCount > 0 {
		log.Printf("[seed] Database already contains %d users; skipping demo seed", userCount)
		return nil
	}

	log.Println("[seed] Seeding initial production-grade demo dataset...")

	adminPass, _ := bcrypt.GenerateFromPassword([]byte("Admin@123"), bcrypt.DefaultCost)
	ngoPass, _ := bcrypt.GenerateFromPassword([]byte("Ngo@1234"), bcrypt.DefaultCost)
	donorPass, _ := bcrypt.GenerateFromPassword([]byte("Donor@123"), bcrypt.DefaultCost)

	return db.Transaction(func(tx *gorm.DB) error {
		// 1. Users
		pAdmin := "+919900001111"
		pNgo1 := "+919820112233"
		pNgo2 := "+919811009988"
		pNgoPending := "+919845012345"
		pDonor := "+919876543210"

		admin := domain.User{
			Name:          "Platform Compliance Admin",
			Email:         "admin@ngotracker.org",
			Phone:         &pAdmin,
			PhoneVerified: true,
			EmailVerified: true,
			PasswordHash:  string(adminPass),
			Role:          domain.RoleAdmin,
		}
		ngoUser1 := domain.User{
			Name:          "Aarav Mehta (Asha Health)",
			Email:         "ashahealth@ngo.org",
			Phone:         &pNgo1,
			PhoneVerified: true,
			EmailVerified: true,
			PasswordHash:  string(ngoPass),
			Role:          domain.RoleNGO,
		}
		ngoUser2 := domain.User{
			Name:          "Meera Nair (Vidya Rural)",
			Email:         "vidyarural@ngo.org",
			Phone:         &pNgo2,
			PhoneVerified: true,
			EmailVerified: true,
			PasswordHash:  string(ngoPass),
			Role:          domain.RoleNGO,
		}
		ngoUserPending := domain.User{
			Name:          "Kabir Sharma (Paws Rescue)",
			Email:         "pawsrescue@ngo.org",
			Phone:         &pNgoPending,
			PhoneVerified: true,
			EmailVerified: true,
			PasswordHash:  string(ngoPass),
			Role:          domain.RoleNGO,
		}
		donor1 := domain.User{
			Name:          "Ritesh Kumar",
			Email:         "donor@ngotracker.org",
			Phone:         &pDonor,
			PhoneVerified: true,
			EmailVerified: true,
			PasswordHash:  string(donorPass),
			Role:          domain.RoleDonor,
		}

		users := []*domain.User{&admin, &ngoUser1, &ngoUser2, &ngoUserPending, &donor1}
		for _, u := range users {
			if err := tx.Create(u).Error; err != nil {
				return err
			}
		}

		now := time.Now().UTC().Truncate(time.Microsecond)

		// 2. NGOs (2 approved, 1 pending for Admin review)
		ngo1 := domain.NGO{
			UserID:            ngoUser1.UserID,
			OrgName:           "Asha Community Health Foundation",
			RegNumber:         "MH-NGO-2019-88412",
			Description:       "Delivering mobile diagnostic clinics, maternal nutrition, and clean water infrastructure across rural Maharashtra.",
			Address:           "Plot 42, Shivaji Nagar, Pune, Maharashtra 411005",
			Website:           "https://ashahealth.example.org",
			DocsURL:           "https://res.cloudinary.com/demo/image/upload/sample.pdf",
			VerifiedStatus:    domain.NGOStatusApproved,
			TransparencyScore: 94.50,
			VerifiedAt:        &now,
		}
		ngo2 := domain.NGO{
			UserID:            ngoUser2.UserID,
			OrgName:           "Vidya Digital Classrooms Trust",
			RegNumber:         "KA-NGO-2021-33910",
			Description:       "Equipping government Zilla Parishad schools with solar-powered smart labs and STEM libraries.",
			Address:           "18 Indiranagar 2nd Stage, Bengaluru, Karnataka 560038",
			Website:           "https://vidyarural.example.org",
			DocsURL:           "https://res.cloudinary.com/demo/image/upload/sample.pdf",
			VerifiedStatus:    domain.NGOStatusApproved,
			TransparencyScore: 91.00,
			VerifiedAt:        &now,
		}
		ngoPending := domain.NGO{
			UserID:            ngoUserPending.UserID,
			OrgName:           "Paws & Wildlife Rapid Rescue",
			RegNumber:         "RJ-NGO-2024-51209",
			Description:       "24x7 emergency trauma care and rehabilitation shelter for injured street and wildlife animals.",
			Address:           "Sector 7, Malviya Nagar, Jaipur, Rajasthan 302017",
			Website:           "https://pawsrescue.example.org",
			DocsURL:           "https://res.cloudinary.com/demo/image/upload/sample.pdf",
			VerifiedStatus:    domain.NGOStatusPending,
			TransparencyScore: 50.00,
		}

		for _, n := range []*domain.NGO{&ngo1, &ngo2, &ngoPending} {
			if err := tx.Create(n).Error; err != nil {
				return err
			}
		}

		// 3. Campaigns
		camp1 := domain.Campaign{
			NGOID:          ngo1.NGOID,
			Title:          "Solar Mobile Clinic for 15 Tribal Villages in Gadchiroli",
			Category:       "health",
			Description:    "Funding a fully equipped solar-powered diagnostic van, cold-chain vaccine storage, and 6 months of primary care camps serving 18,000+ residents with 100% invoice-verified milestone releases.",
			BannerURL:      "https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?auto=format&fit=crop&w=1200&q=80",
			TargetAmount:   500000,
			RaisedAmount:   235000,
			ReleasedAmount: 150000,
			UtilizedAmount: 142500,
			Location:       "Gadchiroli, Maharashtra",
			StartDate:      now.AddDate(0, -1, 0),
			EndDate:        now.AddDate(0, 3, 0),
			Status:         domain.CampaignInProgress,
		}
		camp2 := domain.Campaign{
			NGOID:          ngo2.NGOID,
			Title:          "Solar STEM & Coding Labs for 10 Zilla Parishad Schools",
			Category:       "education",
			Description:    "Installing Raspberry Pi workstations, solar battery backups, and local-language science kits for 1,400 first-generation rural learners.",
			BannerURL:      "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=80",
			TargetAmount:   300000,
			RaisedAmount:   85000,
			ReleasedAmount: 85000,
			UtilizedAmount: 68000,
			Location:       "Dharwad, Karnataka",
			StartDate:      now.AddDate(0, 0, -20),
			EndDate:        now.AddDate(0, 4, 0),
			Status:         domain.CampaignInProgress,
		}

		for _, c := range []*domain.Campaign{&camp1, &camp2} {
			if err := tx.Create(c).Error; err != nil {
				return err
			}
		}

		// 4. Campaign Tiers
		tiers := []domain.CampaignTier{
			{CampaignID: camp1.CampaignID, Title: "Diagnostic Kit Supporter", Amount: 1500, ImpactDescription: "Covers rapid blood & maternal screening for 15 patients", SortOrder: 1},
			{CampaignID: camp1.CampaignID, Title: "Village Camp Sponsor", Amount: 10000, ImpactDescription: "Funds a full-day mobile medical camp in 1 remote village", SortOrder: 2},
			{CampaignID: camp1.CampaignID, Title: "Cold-Chain Patron", Amount: 50000, ImpactDescription: "Co-sponsors the solar vaccine refrigerator unit", SortOrder: 3},
			{CampaignID: camp2.CampaignID, Title: "Student STEM Kit", Amount: 2000, ImpactDescription: "Provides electronics & coding workbook kit for 4 students", SortOrder: 1},
			{CampaignID: camp2.CampaignID, Title: "Workstation Sponsor", Amount: 15000, ImpactDescription: "Funds 1 complete dual-student Linux STEM workstation", SortOrder: 2},
		}
		if err := tx.Create(&tiers).Error; err != nil {
			return err
		}

		// 5. Milestones for Campaign 1 & 2
		due1 := now.AddDate(0, 0, -5)
		due2 := now.AddDate(0, 1, 0)
		due3 := now.AddDate(0, 2, 15)

		m1 := domain.Milestone{
			CampaignID:     camp1.CampaignID,
			PhaseOrder:     1,
			Title:          "Phase 1: Chassis Procurement & Solar Cold-Chain Setup",
			Description:    "Purchase medical transit van base unit and install 1.2kW rooftop solar array with WHO-grade vaccine refrigerator.",
			TargetAmount:   150000,
			ReleasedAmount: 150000,
			DueDate:        &due1,
			Status:         domain.MilestoneVerified,
			EvidenceFiles:  domain.StringSlice{"https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=800&q=80"},
			ProgressNotes:  "Solar array and cold-chain unit installed, tested at 4°C steady state for 72 hours.",
			AdminFeedback:  "All vendor GST invoices and installation photos verified.",
			VerifiedBy:     &admin.UserID,
			VerifiedAt:     &now,
		}
		m2 := domain.Milestone{
			CampaignID:     camp1.CampaignID,
			PhaseOrder:     2,
			Title:          "Phase 2: Diagnostic Equipment & Portable Ultrasound",
			Description:    "Procure point-of-care hematology analyzer, ECG unit, and maternal ultrasound probe.",
			TargetAmount:   200000,
			ReleasedAmount: 0,
			DueDate:        &due2,
			Status:         domain.MilestoneSubmitted,
			EvidenceFiles:  domain.StringSlice{"https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=800&q=80"},
			ProgressNotes:  "Proforma invoices and delivery challans uploaded; requesting Phase 2 fund release.",
		}
		m3 := domain.Milestone{
			CampaignID:     camp1.CampaignID,
			PhaseOrder:     3,
			Title:          "Phase 3: 6-Month Village Outreach & Impact Audit",
			Description:    "Conduct 60 village medical camps and publish third-party beneficiary health outcome report.",
			TargetAmount:   150000,
			ReleasedAmount: 0,
			DueDate:        &due3,
			Status:         domain.MilestonePending,
			EvidenceFiles:  domain.StringSlice{},
		}
		m4 := domain.Milestone{
			CampaignID:     camp2.CampaignID,
			PhaseOrder:     1,
			Title:          "Phase 1: Solar Backup & Lab Wiring in First 4 Schools",
			Description:    "Install LiFePO4 solar inverters and safe classroom LAN networking across 4 schools.",
			TargetAmount:   100000,
			ReleasedAmount: 85000,
			DueDate:        &due2,
			Status:         domain.MilestoneActive,
			EvidenceFiles:  domain.StringSlice{},
			ProgressNotes:  "3 of 4 schools wired; solar panels mounted.",
		}

		for _, m := range []*domain.Milestone{&m1, &m2, &m3, &m4} {
			if err := tx.Create(m).Error; err != nil {
				return err
			}
		}

		// 6. Verified Expenses
		expenses := []domain.Expense{
			{
				MilestoneID: m1.MilestoneID,
				CampaignID:  camp1.CampaignID,
				ItemName:    "1.2kW Rooftop Solar & MPPT Inverter Kit",
				VendorName:  "Tata Power Solar Authorised Dealer - Pune",
				Amount:      82500,
				InvoiceURL:  "https://res.cloudinary.com/demo/image/upload/sample.pdf",
				Notes:       "GST Invoice #TPS-2026-0914 verified against delivery serials",
				UploadedBy:  ngoUser1.UserID,
			},
			{
				MilestoneID: m1.MilestoneID,
				CampaignID:  camp1.CampaignID,
				ItemName:    "Medical Cold-Chain Refrigerator (60L DC)",
				VendorName:  "Godrej Medical Appliances",
				Amount:      60000,
				InvoiceURL:  "https://res.cloudinary.com/demo/image/upload/sample.pdf",
				Notes:       "WHO PQS certified unit with digital temperature logger",
				UploadedBy:  ngoUser1.UserID,
			},
			{
				MilestoneID: m4.MilestoneID,
				CampaignID:  camp2.CampaignID,
				ItemName:    "Classroom Solar LiFePO4 Inverter Units (x3)",
				VendorName:  "Selco Solar Light Pvt Ltd",
				Amount:      68000,
				InvoiceURL:  "https://res.cloudinary.com/demo/image/upload/sample.pdf",
				Notes:       "Installed in Dharwad Block Schools #1, #2, and #3",
				UploadedBy:  ngoUser2.UserID,
			},
		}
		if err := tx.Create(&expenses).Error; err != nil {
			return err
		}

		// 7. Donations
		r1 := "RCPT-2026-00001"
		r2 := "RCPT-2026-00002"
		r3 := "RCPT-2026-00003"
		donations := []domain.Donation{
			{
				DonorID:          donor1.UserID,
				CampaignID:       camp1.CampaignID,
				Amount:           150000,
				Currency:         "INR",
				TransactionRef:   "TXN-SEED-90001",
				GatewayProvider:  "mock",
				GatewayOrderID:   "order_seed_001",
				GatewayPaymentID: "pay_seed_001",
				PaymentStatus:    domain.PaymentCaptured,
				DonorMessage:     "Wishing full success to the Gadchiroli mobile clinic team!",
				ReceiptNumber:    &r1,
				ReceiptURL:       "/api/v1/donations/1/receipt",
				DonatedAt:        now.AddDate(0, 0, -18),
			},
			{
				DonorID:          donor1.UserID,
				CampaignID:       camp1.CampaignID,
				Amount:           85000,
				Currency:         "INR",
				TransactionRef:   "TXN-SEED-90002",
				GatewayProvider:  "mock",
				GatewayOrderID:   "order_seed_002",
				GatewayPaymentID: "pay_seed_002",
				PaymentStatus:    domain.PaymentCaptured,
				DonorMessage:     "Supporting Phase 2 diagnostic equipment.",
				ReceiptNumber:    &r2,
				ReceiptURL:       "/api/v1/donations/2/receipt",
				DonatedAt:        now.AddDate(0, 0, -4),
			},
			{
				DonorID:          donor1.UserID,
				CampaignID:       camp2.CampaignID,
				Amount:           85000,
				Currency:         "INR",
				TransactionRef:   "TXN-SEED-90003",
				GatewayProvider:  "mock",
				GatewayOrderID:   "order_seed_003",
				GatewayPaymentID: "pay_seed_003",
				PaymentStatus:    domain.PaymentCaptured,
				IsRecurring:      true,
				DonorMessage:     "For rural STEM education!",
				ReceiptNumber:    &r3,
				ReceiptURL:       "/api/v1/donations/3/receipt",
				DonatedAt:        now.AddDate(0, 0, -10),
			},
		}
		if err := tx.Create(&donations).Error; err != nil {
			return err
		}

		// 8. Notifications
		notifs := []domain.Notification{
			{
				UserID:    donor1.UserID,
				Title:     "Milestone Verified: Phase 1 Completed",
				Message:   "Phase 1 of 'Solar Mobile Clinic for 15 Tribal Villages in Gadchiroli' has been verified with GST invoices!",
				NotifType: "milestone",
			},
			{
				UserID:    admin.UserID,
				Title:     "Pending NGO Verification & Milestone Review",
				Message:   "Paws & Wildlife Rapid Rescue submitted verification docs, and Asha Health submitted Phase 2 evidence.",
				NotifType: "action_required",
			},
		}
		if err := tx.Create(&notifs).Error; err != nil {
			return err
		}

		// 9. Cryptographically Hash-Chained Audit Log
		prevHash := hashchain.GenesisHash
		auditEvents := []struct {
			entityType string
			entityID   uint
			action     string
			actorID    *uint
			meta       domain.JSONMap
			offsetSec  int
		}{
			{"ngo", ngo1.NGOID, "ngo_verified", &admin.UserID, domain.JSONMap{"org_name": ngo1.OrgName, "reg_number": ngo1.RegNumber}, -3600},
			{"campaign", camp1.CampaignID, "campaign_approved", &admin.UserID, domain.JSONMap{"title": camp1.Title, "target_amount": camp1.TargetAmount}, -3000},
			{"donation", 1, "donation_captured", &donor1.UserID, domain.JSONMap{"amount": 150000, "tx_ref": "TXN-SEED-90001"}, -2400},
			{"milestone", m1.MilestoneID, "milestone_verified_funds_released", &admin.UserID, domain.JSONMap{"released_amount": 150000, "phase": 1}, -1800},
			{"expense", 1, "expense_logged", &ngoUser1.UserID, domain.JSONMap{"amount": 82500, "item": "1.2kW Rooftop Solar & MPPT Inverter Kit"}, -1200},
			{"donation", 2, "donation_captured", &donor1.UserID, domain.JSONMap{"amount": 85000, "tx_ref": "TXN-SEED-90002"}, -600},
		}

		for _, ev := range auditEvents {
			ts := now.Add(time.Duration(ev.offsetSec) * time.Second).UTC().Truncate(time.Microsecond)
			entryHash := hashchain.ComputeEntryHash(prevHash, ev.entityType, ev.entityID, ev.action, ev.actorID, ts, ev.meta)
			record := domain.AuditLog{
				EntityType: ev.entityType,
				EntityID:   ev.entityID,
				Action:     ev.action,
				ActorID:    ev.actorID,
				Metadata:   ev.meta,
				Timestamp:  ts,
				PrevHash:   prevHash,
				EntryHash:  entryHash,
			}
			if err := tx.Create(&record).Error; err != nil {
				return fmt.Errorf("failed seeding audit log: %w", err)
			}
			prevHash = entryHash
		}

		log.Println("[seed] Demo dataset & SHA-256 hash-chained audit ledger seeded successfully!")
		return nil
	})
}
