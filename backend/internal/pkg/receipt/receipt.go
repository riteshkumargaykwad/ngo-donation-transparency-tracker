package receipt

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"html"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
)

// RenderHTML generates a clean, print-to-PDF ready official Donation & Audit Verification Receipt.
func RenderHTML(d *domain.Donation, donorName, campaignTitle, ngoName, ngoReg string) string {
	rcptNo := "PENDING"
	if d.ReceiptNumber != nil {
		rcptNo = *d.ReceiptNumber
	}

	fingerprintInput := fmt.Sprintf("%s|%s|%.2f|%s", rcptNo, d.TransactionRef, d.Amount, d.DonatedAt.UTC().Format("2006-01-02T15:04:05Z"))
	sum := sha256.Sum256([]byte(fingerprintInput))
	fingerprint := hex.EncodeToString(sum[:])

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Official Donation Receipt - %s</title>
  <style>
    body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #f1f5f9; padding: 32px; color: #0f172a; }
    .card { max-width: 720px; margin: 0 auto; background: #fff; border-radius: 14px; border: 1px solid #cbd5e1; overflow: hidden; box-shadow: 0 10px 25px rgba(15,23,42,0.06); }
    .header { background: linear-gradient(135deg, #065f46, #047857); color: #fff; padding: 28px 32px; display: flex; justify-content: space-between; align-items: center; }
    .badge { background: rgba(255,255,255,0.2); padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; letter-spacing: 0.5px; }
    .content { padding: 32px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-bottom: 24px; }
    .label { font-size: 12px; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px; margin-bottom: 4px; }
    .val { font-size: 15px; font-weight: 600; color: #0f172a; }
    .amount-box { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 18px 24px; margin: 20px 0; display: flex; justify-content: space-between; align-items: center; }
    .amount-num { font-size: 26px; font-weight: 800; color: #065f46; }
    .hash-box { background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 8px; padding: 14px; font-family: monospace; font-size: 12px; word-break: break-all; color: #334155; }
    .actions { text-align: center; margin-top: 24px; }
    .btn { background: #059669; color: white; border: none; padding: 10px 22px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 14px; }
    @media print { body { background: #fff; padding: 0; } .card { box-shadow: none; border: 1px solid #000; } .actions { display: none; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <div style="font-size: 20px; font-weight: 700;">NGO Donation Transparency Tracker</div>
        <div style="font-size: 13px; opacity: 0.9; margin-top: 4px;">Official Verified Contribution Receipt</div>
      </div>
      <div class="badge">VERIFIED RECEIPT</div>
    </div>
    <div class="content">
      <div class="grid">
        <div>
          <div class="label">Receipt Number</div>
          <div class="val">%s</div>
        </div>
        <div>
          <div class="label">Date &amp; Time (UTC)</div>
          <div class="val">%s</div>
        </div>
        <div>
          <div class="label">Donor Name</div>
          <div class="val">%s</div>
        </div>
        <div>
          <div class="label">Transaction Reference</div>
          <div class="val">%s</div>
        </div>
        <div>
          <div class="label">Beneficiary NGO</div>
          <div class="val">%s (Reg: %s)</div>
        </div>
        <div>
          <div class="label">Campaign</div>
          <div class="val">%s</div>
        </div>
      </div>

      <div class="amount-box">
        <div>
          <div class="label" style="color:#065f46;">Total Contribution Captured</div>
          <div style="font-size:13px; color:#047857;">Milestone-Gated Escrow Accountability Enabled</div>
        </div>
        <div class="amount-num">%s %.2f</div>
      </div>

      <div class="label">SHA-256 Receipt Verification Fingerprint</div>
      <div class="hash-box">%s</div>

      <div class="actions">
        <button class="btn" onclick="window.print()">Print / Save as PDF</button>
      </div>
    </div>
  </div>
</body>
</html>`,
		html.EscapeString(rcptNo),
		html.EscapeString(rcptNo),
		d.DonatedAt.UTC().Format("02 Jan 2006, 15:04:05 UTC"),
		html.EscapeString(donorName),
		html.EscapeString(d.TransactionRef),
		html.EscapeString(ngoName),
		html.EscapeString(ngoReg),
		html.EscapeString(campaignTitle),
		html.EscapeString(d.Currency),
		d.Amount,
		fingerprint,
	)
}
