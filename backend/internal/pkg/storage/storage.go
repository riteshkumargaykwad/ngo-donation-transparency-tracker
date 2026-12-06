package storage

import (
	"bytes"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/config"
)

const MaxUploadSizeBytes = 10 * 1024 * 1024 // 10 MB

var allowedExtensions = map[string]bool{
	".jpg":  true,
	".jpeg": true,
	".png":  true,
	".webp": true,
	".pdf":  true,
}

// Provider abstracts local filesystem vs Cloudinary file storage.
type Provider interface {
	Save(file multipart.File, header *multipart.FileHeader, folder string) (string, error)
}

func NewProvider(cfg *config.Config) Provider {
	if cfg.StorageDriver == "cloudinary" && cfg.CloudinaryCloudName != "" && cfg.CloudinaryAPIKey != "" && cfg.CloudinaryAPISecret != "" {
		return &CloudinaryProvider{
			cloudName: cfg.CloudinaryCloudName,
			apiKey:    cfg.CloudinaryAPIKey,
			apiSecret: cfg.CloudinaryAPISecret,
		}
	}
	return &LocalProvider{
		baseDir: cfg.LocalUploadDir,
		port:    cfg.Port,
	}
}

func validateHeader(header *multipart.FileHeader) (string, error) {
	if header.Size > MaxUploadSizeBytes {
		return "", fmt.Errorf("file exceeds 10 MB limit")
	}
	ext := strings.ToLower(filepath.Ext(header.Filename))
	if !allowedExtensions[ext] {
		return "", fmt.Errorf("unsupported file type %q (allowed: jpg, jpeg, png, webp, pdf)", ext)
	}
	return ext, nil
}

// LocalProvider stores files safely inside ./uploads/<folder>/ and serves them via /uploads/*.
type LocalProvider struct {
	baseDir string
	port    string
}

func (l *LocalProvider) Save(file multipart.File, header *multipart.FileHeader, folder string) (string, error) {
	ext, err := validateHeader(header)
	if err != nil {
		return "", err
	}

	safeFolder := sanitizeFolder(folder)
	targetDir := filepath.Join(l.baseDir, safeFolder)
	if err := os.MkdirAll(targetDir, 0o755); err != nil {
		return "", fmt.Errorf("failed creating upload folder: %w", err)
	}

	filename := fmt.Sprintf("%d_%s%s", time.Now().UTC().Unix(), uuid.NewString()[:8], ext)
	destPath := filepath.Join(targetDir, filename)

	dst, err := os.Create(destPath)
	if err != nil {
		return "", fmt.Errorf("failed creating destination file: %w", err)
	}
	defer dst.Close()

	if _, err := io.Copy(dst, io.LimitReader(file, MaxUploadSizeBytes+1)); err != nil {
		return "", fmt.Errorf("failed writing file: %w", err)
	}

	return fmt.Sprintf("http://localhost:%s/uploads/%s/%s", l.port, safeFolder, filename), nil
}

// CloudinaryProvider uploads files directly to Cloudinary's signed REST upload endpoint.
type CloudinaryProvider struct {
	cloudName string
	apiKey    string
	apiSecret string
}

func (cp *CloudinaryProvider) Save(file multipart.File, header *multipart.FileHeader, folder string) (string, error) {
	if _, err := validateHeader(header); err != nil {
		return "", err
	}

	safeFolder := "ngo_tracker/" + sanitizeFolder(folder)
	timestamp := fmt.Sprintf("%d", time.Now().UTC().Unix())

	// Cloudinary signature: sha1("folder=<folder>&timestamp=<ts><api_secret>")
	sigBase := fmt.Sprintf("folder=%s&timestamp=%s%s", safeFolder, timestamp, cp.apiSecret)
	h := sha1.Sum([]byte(sigBase))
	signature := hex.EncodeToString(h[:])

	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	_ = writer.WriteField("api_key", cp.apiKey)
	_ = writer.WriteField("timestamp", timestamp)
	_ = writer.WriteField("folder", safeFolder)
	_ = writer.WriteField("signature", signature)

	part, err := writer.CreateFormFile("file", header.Filename)
	if err != nil {
		return "", err
	}
	if _, err := io.Copy(part, file); err != nil {
		return "", err
	}
	writer.Close()

	endpoint := fmt.Sprintf("https://api.cloudinary.com/v1_1/%s/auto/upload", cp.cloudName)
	req, err := http.NewRequest(http.MethodPost, endpoint, &body)
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())

	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("cloudinary upload request failed: %w", err)
	}
	defer resp.Body.Close()

	var parsed struct {
		SecureURL string `json:"secure_url"`
		Error     *struct {
			Message string `json:"message"`
		} `json:"error,omitempty"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return "", fmt.Errorf("failed decoding cloudinary response: %w", err)
	}
	if resp.StatusCode >= 400 || parsed.SecureURL == "" {
		msg := "unknown cloudinary error"
		if parsed.Error != nil {
			msg = parsed.Error.Message
		}
		return "", fmt.Errorf("cloudinary error: %s", msg)
	}

	return parsed.SecureURL, nil
}

func sanitizeFolder(f string) string {
	switch f {
	case "banners", "evidence", "invoices", "ngo_docs", "reports":
		return f
	default:
		return "misc"
	}
}
