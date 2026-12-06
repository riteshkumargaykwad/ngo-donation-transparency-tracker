package payment

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/config"
)

// OrderResult represents an initiated payment order sent back to the frontend checkout modal.
type OrderResult struct {
	Provider      string  `json:"provider"`
	OrderID       string  `json:"order_id"`
	Amount        float64 `json:"amount"`
	AmountSubunit int64   `json:"amount_subunit"`
	Currency      string  `json:"currency"`
	KeyID         string  `json:"key_id,omitempty"`
}

// Gateway abstracts local Mock checkout vs live/test Razorpay Orders & HMAC verification.
type Gateway interface {
	DriverName() string
	CreateOrder(amountINR float64, receiptRef string) (*OrderResult, error)
	VerifyPaymentSignature(orderID, paymentID, signature string) bool
}

func NewGateway(cfg *config.Config) Gateway {
	if cfg.PaymentDriver == "razorpay" && cfg.RazorpayKeyID != "" && cfg.RazorpayKeySecret != "" {
		return &RazorpayGateway{
			keyID:     cfg.RazorpayKeyID,
			keySecret: cfg.RazorpayKeySecret,
		}
	}
	return &MockGateway{}
}

// MockGateway enables 100% realistic local checkout testing without external keys.
type MockGateway struct{}

func (m *MockGateway) DriverName() string { return "mock" }

func (m *MockGateway) CreateOrder(amountINR float64, _ string) (*OrderResult, error) {
	cleanID := strings.ReplaceAll(uuid.NewString(), "-", "")[:14]
	return &OrderResult{
		Provider:      "mock",
		OrderID:       "order_mock_" + cleanID,
		Amount:        amountINR,
		AmountSubunit: int64(amountINR * 100),
		Currency:      "INR",
		KeyID:         "rzp_mock_local_dev",
	}, nil
}

func (m *MockGateway) VerifyPaymentSignature(orderID, paymentID, signature string) bool {
	// In mock mode, accept either non-empty mock signature or valid deterministic mock token
	return strings.HasPrefix(orderID, "order_mock_") && paymentID != "" && signature != "FAIL_SIGNATURE"
}

// RazorpayGateway integrates with Razorpay Orders API v1 and HMAC-SHA256 verification.
type RazorpayGateway struct {
	keyID     string
	keySecret string
}

func (r *RazorpayGateway) DriverName() string { return "razorpay" }

func (r *RazorpayGateway) CreateOrder(amountINR float64, receiptRef string) (*OrderResult, error) {
	paise := int64(amountINR * 100)
	payload := map[string]any{
		"amount":   paise,
		"currency": "INR",
		"receipt":  receiptRef,
	}
	b, _ := json.Marshal(payload)

	req, err := http.NewRequest(http.MethodPost, "https://api.razorpay.com/v1/orders", bytes.NewReader(b))
	if err != nil {
		return nil, err
	}
	req.SetBasicAuth(r.keyID, r.keySecret)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("razorpay order creation failed: %w", err)
	}
	defer resp.Body.Close()

	var parsed struct {
		ID       string `json:"id"`
		Amount   int64  `json:"amount"`
		Currency string `json:"currency"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil || parsed.ID == "" {
		return nil, fmt.Errorf("invalid razorpay order response (status %d)", resp.StatusCode)
	}

	return &OrderResult{
		Provider:      "razorpay",
		OrderID:       parsed.ID,
		Amount:        amountINR,
		AmountSubunit: parsed.Amount,
		Currency:      parsed.Currency,
		KeyID:         r.keyID,
	}, nil
}

func (r *RazorpayGateway) VerifyPaymentSignature(orderID, paymentID, signature string) bool {
	mac := hmac.New(sha256.New, []byte(r.keySecret))
	mac.Write([]byte(orderID + "|" + paymentID))
	expected := hex.EncodeToString(mac.Sum(nil))
	return hmac.Equal([]byte(expected), []byte(signature))
}
