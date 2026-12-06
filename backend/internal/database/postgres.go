package database

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/config"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var validDBName = regexp.MustCompile(`^[a-zA-Z0-9_]+$`)

// EnsureDatabaseExists connects to PostgreSQL's maintenance 'postgres' DB and
// creates cfg.DBName if it does not yet exist.
func EnsureDatabaseExists(cfg *config.Config) error {
	if !validDBName.MatchString(cfg.DBName) {
		return fmt.Errorf("invalid database name %q", cfg.DBName)
	}

	maintDB, err := gorm.Open(postgres.Open(cfg.MaintenanceDSN()), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		return fmt.Errorf("failed to connect to PostgreSQL maintenance DB on %s:%s: %w", cfg.DBHost, cfg.DBPort, err)
	}

	sqlDB, err := maintDB.DB()
	if err != nil {
		return err
	}
	defer sqlDB.Close()

	var exists int
	err = maintDB.Raw("SELECT 1 FROM pg_database WHERE datname = ?", cfg.DBName).Scan(&exists).Error
	if err != nil {
		return fmt.Errorf("failed checking if database %q exists: %w", cfg.DBName, err)
	}

	if exists == 1 {
		log.Printf("[database] PostgreSQL database %q already exists", cfg.DBName)
		return nil
	}

	createSQL := fmt.Sprintf("CREATE DATABASE %s ENCODING 'UTF8'", cfg.DBName)
	if err := maintDB.Exec(createSQL).Error; err != nil {
		return fmt.Errorf("failed creating database %q: %w", cfg.DBName, err)
	}

	log.Printf("[database] Created PostgreSQL database %q successfully", cfg.DBName)
	return nil
}

// Connect opens a production-tuned GORM PostgreSQL connection pool.
func Connect(cfg *config.Config) (*gorm.DB, error) {
	logLevel := logger.Warn
	if cfg.AppEnv == "development" {
		logLevel = logger.Info
	}

	db, err := gorm.Open(postgres.Open(cfg.PostgresDSN()), &gorm.Config{
		Logger: logger.Default.LogMode(logLevel),
		NowFunc: func() time.Time {
			return time.Now().UTC()
		},
	})
	if err != nil {
		return nil, fmt.Errorf("failed connecting to database %q: %w", cfg.DBName, err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, err
	}

	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetMaxOpenConns(50)
	sqlDB.SetConnMaxLifetime(30 * time.Minute)

	if err := sqlDB.Ping(); err != nil {
		return nil, fmt.Errorf("database ping failed: %w", err)
	}

	return db, nil
}

// RunMigrations executes all unapplied *.up.sql files in migrationsDir in sorted order
// and records each applied filename in `schema_migrations`.
func RunMigrations(db *gorm.DB, migrationsDir string) error {
	createMigrationsTable := `
	CREATE TABLE IF NOT EXISTS schema_migrations (
		version     VARCHAR(255) PRIMARY KEY,
		applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
	);`
	if err := db.Exec(createMigrationsTable).Error; err != nil {
		return fmt.Errorf("failed creating schema_migrations table: %w", err)
	}

	entries, err := os.ReadDir(migrationsDir)
	if err != nil {
		return fmt.Errorf("failed reading migrations directory %q: %w", migrationsDir, err)
	}

	var files []string
	for _, entry := range entries {
		if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".up.sql") {
			files = append(files, entry.Name())
		}
	}
	sort.Strings(files)

	for _, fname := range files {
		var count int64
		if err := db.Raw("SELECT COUNT(1) FROM schema_migrations WHERE version = ?", fname).Scan(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			log.Printf("[migrations] Skipping already applied migration: %s", fname)
			continue
		}

		fullPath := filepath.Join(migrationsDir, fname)
		sqlBytes, err := os.ReadFile(fullPath)
		if err != nil {
			return fmt.Errorf("failed reading migration %s: %w", fname, err)
		}

		if err := db.Exec(string(sqlBytes)).Error; err != nil {
			return fmt.Errorf("failed executing migration %s: %w", fname, err)
		}

		if err := db.Exec("INSERT INTO schema_migrations (version) VALUES (?)", fname).Error; err != nil {
			return fmt.Errorf("failed recording migration %s: %w", fname, err)
		}

		log.Printf("[migrations] Applied migration: %s", fname)
	}

	return nil
}
