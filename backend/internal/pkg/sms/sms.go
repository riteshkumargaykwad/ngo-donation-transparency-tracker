package sms

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/config"
)

// Sender abstracts local sandbox SMS simulation vs live Twilio / Fast2SMS gateways.
type Sender interface {
	IsMock() bool
	DriverName() string
	SendOTP(toE164, code, purpose string) error
}

func NewSender(cfg *config.Config) Sender {
	if cfg.SMSDriver == "twilio" && cfg.TwilioAccountSID != "" && cfg.TwilioAuthToken != "" && cfg.TwilioFromNumber != "" {
		return &TwilioSender{
			sid:   cfg.TwilioAccountSID,
			token: cfg.TwilioAuthToken,
			from:  cfg.TwilioFromNumber,
		}
	}
	if cfg.SMSDriver == "fast2sms" && cfg.Fast2SMSAPIKey != "" {
		return &Fast2SMSSender{apiKey: cfg.Fast2SMSAPIKey}
	}
	return &MockSender{}
}

type MockSender struct{}

func (m *MockSender) IsMock() bool       { return true }
func (m *MockSender) DriverName() string { return "mock" }

func (m *MockSender) SendOTP(toE164, code, purpose string) error {
	log.Printf("[SMS-GATEWAY | Sender: VM-TRSTLG] To=%s | Purpose=%s | OTP=%s (Valid 5 mins — Do not share)", toE164, purpose, code)
	return nil
}

type TwilioSender struct {
	sid   string
	token string
	from  string
}

func (t *TwilioSender) IsMock() bool       { return false }
func (t *TwilioSender) DriverName() string { return "twilio" }

func (t *TwilioSender) SendOTP(toE164, code, purpose string) error {
	form := url.Values{}
	form.Set("To", toE164)
	form.Set("From", t.from)
	form.Set("Body", fmt.Sprintf("TrustLedger NGO Security: Your %s verification code is %s. Valid for 5 minutes. Never share this OTP.", purpose, code))

	endpoint := fmt.Sprintf("https://api.twilio.com/2010-04-01/Accounts/%s/Messages.json", t.sid)
	req, err := http.NewRequest(http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.SetBasicAuth(t.sid, t.token)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	client := &http.Client{Timeout: 12 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("twilio SMS dispatch failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return fmt.Errorf("twilio SMS rejected with status %d", resp.StatusCode)
	}
	return nil
}

type Fast2SMSSender struct {
	apiKey string
}

func (f *Fast2SMSSender) IsMock() bool       { return false }
func (f *Fast2SMSSender) DriverName() string { return "fast2sms" }

func (f *Fast2SMSSender) SendOTP(toE164, code, _ string) error {
	tenDigit := strings.TrimPrefix(toE164, "+91")
	payload := map[string]any{
		"route":            "otp",
		"variables_values": code,
		"numbers":          tenDigit,
	}
	b, _ := json.Marshal(payload)

	req, err := http.NewRequest(http.MethodPost, "https://www.fast2sms.com/dev/bulkV2", bytes.NewReader(b))
	if err != nil {
		return err
	}
	req.Header.Set("authorization", f.apiKey)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 12 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("fast2sms dispatch failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return fmt.Errorf("fast2sms rejected with status %d", resp.StatusCode)
	}
	return nil
}
