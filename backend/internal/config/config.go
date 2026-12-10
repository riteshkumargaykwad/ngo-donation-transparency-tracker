package config

import (
	"fmt"
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

// Config holds typed runtime settings loaded from environment variables.
type Config struct {
	AppEnv       string
	Port         string
	FrontendURL  string

	DBHost       string
	DBPort       string
	DBUser       string
	DBPassword   string
	DBName       string
	DBSSLMode    string
	DBTimezone   string

	JWTSecret            string
	JWTAccessExpiryHours int

	StorageDriver       string
	LocalUploadDir      string
	CloudinaryCloudName string
	CloudinaryAPIKey    string
	CloudinaryAPISecret string

	PaymentDriver         string
	RazorpayKeyID         string
	RazorpayKeySecret     string
	RazorpayWebhookSecret string

	MailDriver string
	SMTPHost   string
	SMTPPort   int
	SMTPUser   string
	SMTPPass   string
	SMTPFrom   string

	SMSDriver        string
	TwilioAccountSID string
	TwilioAuthToken  string
	TwilioFromNumber string
	Fast2SMSAPIKey   string
}

// Load reads .env (if present) and populates Config with sensible defaults.
func Load() (*Config, error) {
	// Load .env from current directory or backend/.env if run from monorepo root
	_ = godotenv.Load(".env")
	_ = godotenv.Load("backend/.env")

	expiryHours, err := strconv.Atoi(getEnv("JWT_ACCESS_EXPIRY_HOURS", "24"))
	if err != nil || expiryHours <= 0 {
		expiryHours = 24
	}

	smtpPort, err := strconv.Atoi(getEnv("SMTP_PORT", "587"))
	if err != nil || smtpPort <= 0 {
		smtpPort = 587
	}

	cfg := &Config{
		AppEnv:                getEnv("APP_ENV", "development"),
		Port:                  getEnv("PORT", "8080"),
		FrontendURL:           getEnv("FRONTEND_URL", "http://localhost:5173"),
		DBHost:                getEnv("DB_HOST", "localhost"),
		DBPort:                getEnv("DB_PORT", "5432"),
		DBUser:                getEnv("DB_USER", "postgres"),
		DBPassword:            getEnv("DB_PASSWORD", ""),
		DBName:                getEnv("DB_NAME", "ngo_tracker_db"),
		DBSSLMode:             getEnv("DB_SSLMODE", "disable"),
		DBTimezone:            getEnv("DB_TIMEZONE", "Asia/Kolkata"),
		JWTSecret:             getEnv("JWT_SECRET", ""),
		JWTAccessExpiryHours:  expiryHours,
		StorageDriver:         getEnv("STORAGE_DRIVER", "local"),
		LocalUploadDir:        getEnv("LOCAL_UPLOAD_DIR", "./uploads"),
		CloudinaryCloudName:   getEnv("CLOUDINARY_CLOUD_NAME", ""),
		CloudinaryAPIKey:      getEnv("CLOUDINARY_API_KEY", ""),
		CloudinaryAPISecret:   getEnv("CLOUDINARY_API_SECRET", ""),
		PaymentDriver:         getEnv("PAYMENT_DRIVER", "mock"),
		RazorpayKeyID:         getEnv("RAZORPAY_KEY_ID", ""),
		RazorpayKeySecret:     getEnv("RAZORPAY_KEY_SECRET", ""),
		RazorpayWebhookSecret: getEnv("RAZORPAY_WEBHOOK_SECRET", ""),
		MailDriver:            getEnv("MAIL_DRIVER", "log"),
		SMTPHost:              getEnv("SMTPHost", getEnv("SMTP_HOST", "smtp.gmail.com")),
		SMTPPort:              smtpPort,
		SMTPUser:              getEnv("SMTP_USER", ""),
		SMTPPass:              getEnv("SMTP_PASS", ""),
		SMTPFrom:              getEnv("SMTP_FROM", "NGO Transparency Tracker <no-reply@ngotracker.org>"),
		SMSDriver:             getEnv("SMS_DRIVER", "mock"),
		TwilioAccountSID:      getEnv("TWILIO_ACCOUNT_SID", ""),
		TwilioAuthToken:       getEnv("TWILIO_AUTH_TOKEN", ""),
		TwilioFromNumber:      getEnv("TWILIO_FROM_NUMBER", ""),
		Fast2SMSAPIKey:        getEnv("FAST2SMS_API_KEY", ""),
	}

	if cfg.DBPassword == "" || cfg.DBPassword == "PUT_YOUR_POSTGRES_PASSWORD_HERE" {
		return nil, fmt.Errorf("DB_PASSWORD is not configured in backend/.env")
	}
	if len(cfg.JWTSecret) < 16 {
		return nil, fmt.Errorf("JWT_SECRET must be at least 16 characters in backend/.env")
	}

	return cfg, nil
}

// PostgresDSN returns the GORM PostgreSQL DSN for the target database.
func (c *Config) PostgresDSN() string {
	return fmt.Sprintf(
		"host=%s user=%s password=%s dbname=%s port=%s sslmode=%s TimeZone=%s",
		c.DBHost, c.DBUser, c.DBPassword, c.DBName, c.DBPort, c.DBSSLMode, c.DBTimezone,
	)
}

// MaintenanceDSN returns the PostgreSQL DSN connected to the default 'postgres' database
// so our migration runner can create ngo_tracker_db automatically if missing.
func (c *Config) MaintenanceDSN() string {
	return fmt.Sprintf(
		"host=%s user=%s password=%s dbname=postgres port=%s sslmode=%s TimeZone=%s",
		c.DBHost, c.DBUser, c.DBPassword, c.DBPort, c.DBSSLMode, c.DBTimezone,
	)
}

func getEnv(key, fallback string) string {
	if val, ok := os.LookupEnv(key); ok && val != "" {
		return val
	}
	return fallback
}
