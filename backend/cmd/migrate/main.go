package main

import (
	"flag"
	"fmt"
	"log"
	"os"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/config"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/database"
)

func main() {
	seedFlag := flag.Bool("seed", false, "Seed initial demo accounts, campaigns, and hash-chained audit logs")
	migrationsDir := flag.String("dir", "./migrations", "Path to SQL migrations directory")
	flag.Parse()

	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("[migrate] Configuration error: %v", err)
	}

	if err := database.EnsureDatabaseExists(cfg); err != nil {
		log.Fatalf("[migrate] Database bootstrap failed: %v", err)
	}

	db, err := database.Connect(cfg)
	if err != nil {
		log.Fatalf("[migrate] Database connection failed: %v", err)
	}

	if err := database.RunMigrations(db, *migrationsDir); err != nil {
		log.Fatalf("[migrate] Migration execution failed: %v", err)
	}

	if *seedFlag {
		if err := database.SeedDemoData(db); err != nil {
			log.Fatalf("[migrate] Demo seed failed: %v", err)
		}
	}

	// Verify table inventory
	var tables []string
	if err := db.Raw(`
		SELECT tablename
		FROM pg_tables
		WHERE schemaname = 'public'
		ORDER BY tablename;
	`).Scan(&tables).Error; err != nil {
		log.Fatalf("[migrate] Failed listing tables: %v", err)
	}

	fmt.Printf("\n=== PostgreSQL Ready (%s) — %d Public Tables Verified ===\n", cfg.DBName, len(tables))
	for _, t := range tables {
		fmt.Printf("  - %s\n", t)
	}
	os.Exit(0)
}
