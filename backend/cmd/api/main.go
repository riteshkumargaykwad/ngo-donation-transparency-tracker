package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/config"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/database"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/handlers"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/middleware"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/jwtutil"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/mailer"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/payment"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/sms"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/storage"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/services"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("[api] Configuration error: %v", err)
	}

	if cfg.AppEnv == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	if err := database.EnsureDatabaseExists(cfg); err != nil {
		log.Fatalf("[api] Database bootstrap error: %v", err)
	}

	db, err := database.Connect(cfg)
	if err != nil {
		log.Fatalf("[api] Failed to connect to PostgreSQL: %v", err)
	}

	migrationsDir := "./migrations"
	if _, err := os.Stat(migrationsDir); os.IsNotExist(err) {
		migrationsDir = filepath.Join("backend", "migrations")
	}
	if err := database.RunMigrations(db, migrationsDir); err != nil {
		log.Fatalf("[api] Migration error: %v", err)
	}

	// Initialize infrastructure adapters
	jwtMgr := jwtutil.NewManager(cfg.JWTSecret, cfg.JWTAccessExpiryHours)
	storageProvider := storage.NewProvider(cfg)
	paymentGateway := payment.NewGateway(cfg)
	mailSender := mailer.NewSender(cfg)
	smsSender := sms.NewSender(cfg)

	// Initialize business services
	auditSvc := services.NewAuditService(db)
	_ = auditSvc.SyncMillisecondHashesOnBoot()

	notifSvc := services.NewNotificationService(db, mailSender)
	authSvc := services.NewAuthService(db, cfg, jwtMgr, smsSender, auditSvc, notifSvc)
	campSvc := services.NewCampaignService(db, auditSvc, notifSvc)
	donSvc := services.NewDonationService(db, paymentGateway, auditSvc, notifSvc)
	adminSvc := services.NewAdminService(db, auditSvc, notifSvc)

	// Initialize HTTP handlers
	commonHandler := handlers.NewCommonHandler(db, storageProvider, notifSvc, auditSvc)
	authHandler := handlers.NewAuthHandler(authSvc)
	campHandler := handlers.NewCampaignHandler(campSvc)
	donHandler := handlers.NewDonationHandler(donSvc)
	adminHandler := handlers.NewAdminHandler(adminSvc, auditSvc)

	// Build Gin Engine
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(middleware.RequestLogger())
	r.Use(middleware.CORS(cfg.FrontendURL))

	uploadDir := cfg.LocalUploadDir
	_ = os.MkdirAll(uploadDir, 0o755)
	r.Static("/uploads", uploadDir)
	r.GET("/docs", handlers.ServeSwaggerUI)

	v1 := r.Group("/api/v1")
	{
		// System & Docs
		v1.GET("/health", commonHandler.Health)
		v1.GET("/openapi.json", handlers.ServeOpenAPISpec)

		// Public Campaigns
		v1.GET("/campaigns", campHandler.ListPublic)
		v1.GET("/campaigns/:id", campHandler.GetDetail)

		// Auth & Mobile OTP (Rate-Limited)
		authGroup := v1.Group("/auth")
		authGroup.Use(middleware.SimpleIPRateLimiter(30, time.Minute))
		{
			authGroup.POST("/otp/send", authHandler.SendOTP)
			authGroup.POST("/otp/verify", authHandler.VerifyOTPLogin)
			authGroup.POST("/kyc-upload", commonHandler.UploadKYCDocPublic)
			authGroup.POST("/register", authHandler.Register)
			authGroup.POST("/login", authHandler.Login)
		}

		// Authenticated Routes (All Roles)
		authed := v1.Group("")
		authed.Use(middleware.AuthRequired(jwtMgr))
		{
			authed.GET("/auth/me", authHandler.Me)
			authed.POST("/auth/phone/bind", authHandler.BindPhone)
			authed.POST("/uploads", commonHandler.UploadFile)
			authed.GET("/notifications", commonHandler.ListNotifications)
			authed.PATCH("/notifications/:id/read", commonHandler.MarkNotificationRead)
			authed.PATCH("/notifications/read-all", commonHandler.MarkAllNotificationsRead)

			// Flag Suspicious Campaign
			authed.POST("/campaigns/:id/flag", campHandler.FlagCampaign)

			// Donations & Receipts
			authed.POST("/donations/initiate", donHandler.InitiateOrder)
			authed.POST("/donations/verify", donHandler.VerifyPayment)
			authed.GET("/donations/:id/receipt", donHandler.DownloadReceipt)
			authed.GET("/donor/dashboard", donHandler.DonorDashboard)

			// NGO Admin Panel Routes
			ngoGroup := authed.Group("/ngo")
			ngoGroup.Use(middleware.RequireRoles(domain.RoleNGO, domain.RoleAdmin))
			{
				ngoGroup.GET("/dashboard", campHandler.NGODashboard)
				ngoGroup.PUT("/profile", authHandler.UpdateNGOProfile)
				ngoGroup.POST("/campaigns", campHandler.CreateCampaign)
				ngoGroup.PATCH("/campaigns/:id/submit", campHandler.SubmitCampaignForApproval)
				ngoGroup.POST("/campaigns/:id/complete", campHandler.SubmitCompletionReport)
				ngoGroup.POST("/milestones/:id/submit", campHandler.SubmitMilestoneEvidence)
				ngoGroup.POST("/milestones/:id/expenses", campHandler.LogExpense)
			}

			// Platform Admin Panel Routes
			adminGroup := authed.Group("/admin")
			adminGroup.Use(middleware.RequireRoles(domain.RoleAdmin))
			{
				adminGroup.GET("/overview", adminHandler.Overview)
				adminGroup.GET("/users", adminHandler.ListUsers)
				adminGroup.PATCH("/users/:id/access", adminHandler.UpdateUserAccess)
				adminGroup.GET("/ngos", adminHandler.ListNGOs)
				adminGroup.PATCH("/ngos/:id/review", adminHandler.ReviewNGO)
				adminGroup.GET("/campaigns", adminHandler.ListCampaigns)
				adminGroup.PATCH("/campaigns/:id/review", adminHandler.ReviewCampaign)
				adminGroup.GET("/milestones/submitted", adminHandler.ListSubmittedMilestones)
				adminGroup.PATCH("/milestones/:id/review", adminHandler.ReviewMilestone)
				adminGroup.GET("/audit-logs", adminHandler.AuditLogs)
				adminGroup.GET("/audit-logs/verify", adminHandler.VerifyAuditChain)
				adminGroup.GET("/fraud-reports", adminHandler.ListFraudReports)
				adminGroup.PATCH("/fraud-reports/:id", adminHandler.ResolveFraudReport)
				adminGroup.GET("/reports/system", adminHandler.SystemReport)
			}
		}
	}

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("[api] NGO Transparency Tracker API listening on http://localhost:%s (Swagger: http://localhost:%s/docs)", cfg.Port, cfg.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("[api] Server error: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("[api] Shutting down server gracefully...")

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}
