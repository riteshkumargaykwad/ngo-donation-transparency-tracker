# Production Deployment Guide

Matches the **Deployment Diagram** specification:

- **Client Device (HTTPS 443)**: React 18 + Tailwind CSS static SPA bundle (`frontend/dist`) hosted on Vercel, Netlify, or CloudFront.
- **Cloud Application Server**: Compiled Go binary `ngo-tracker-api` running on Render, DigitalOcean App Platform, or AWS EC2.
- **Database Server (TCP 5432 TLS)**: Managed PostgreSQL 15+ (Neon, Supabase, AWS RDS, or Render PostgreSQL) with `DB_SSLMODE=require`.
- **External Integrations**:
  - **Cloudinary**: Set `STORAGE_DRIVER=cloudinary` + `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
  - **Razorpay**: Set `PAYMENT_DRIVER=razorpay` + `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`.
  - **SMTP Relay (Port 587)**: Set `MAIL_DRIVER=smtp` + `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS`.

---

## Building Production Artifacts Locally

### 1. Compile Standalone Go API Binary
```powershell
cd backend
$env:CGO_ENABLED="0"
go build -ldflags="-s -w" -o bin/ngo-tracker-api.exe ./cmd/api
```

### 2. Build Minified React SPA Bundle
```powershell
cd frontend
npm run build
```
The optimized static assets are emitted to `frontend/dist/`.
