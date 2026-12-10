package domain

import (
	"database/sql/driver"
	"encoding/json"
	"fmt"
	"time"
)

// Role constants
const (
	RoleDonor = "donor"
	RoleNGO   = "ngo"
	RoleAdmin = "admin"
)

// NGO verification status constants
const (
	NGOStatusPending  = "pending"
	NGOStatusApproved = "approved"
	NGOStatusRejected = "rejected"
)

// Campaign lifecycle state constants (from State Diagram)
const (
	CampaignDraft           = "draft"
	CampaignPendingApproval = "pending_approval"
	CampaignActive          = "active"
	CampaignInProgress      = "in_progress"
	CampaignCompleted       = "completed"
	CampaignClosed          = "closed"
	CampaignRejected        = "rejected"
)

// Milestone status constants
const (
	MilestonePending   = "pending"
	MilestoneActive    = "active"
	MilestoneSubmitted = "submitted"
	MilestoneVerified  = "verified"
	MilestoneRejected  = "rejected"
)

// Payment status constants
const (
	PaymentPending  = "pending"
	PaymentCaptured = "captured"
	PaymentFailed   = "failed"
	PaymentRefunded = "refunded"
)

// StringSlice maps a Go []string to a PostgreSQL JSONB array (e.g., evidence_files).
type StringSlice []string

func (s StringSlice) Value() (driver.Value, error) {
	if s == nil {
		return "[]", nil
	}
	b, err := json.Marshal(s)
	if err != nil {
		return nil, err
	}
	return string(b), nil
}

func (s *StringSlice) Scan(value interface{}) error {
	if value == nil {
		*s = []string{}
		return nil
	}
	var bytes []byte
	switch v := value.(type) {
	case []byte:
		bytes = v
	case string:
		bytes = []byte(v)
	default:
		return fmt.Errorf("unsupported type %T for StringSlice", value)
	}
	return json.Unmarshal(bytes, s)
}

// JSONMap maps map[string]any to PostgreSQL JSONB (e.g., audit_log.metadata).
type JSONMap map[string]any

func (m JSONMap) Value() (driver.Value, error) {
	if m == nil {
		return "{}", nil
	}
	b, err := json.Marshal(m)
	if err != nil {
		return nil, err
	}
	return string(b), nil
}

func (m *JSONMap) Scan(value interface{}) error {
	if value == nil {
		*m = JSONMap{}
		return nil
	}
	var bytes []byte
	switch v := value.(type) {
	case []byte:
		bytes = v
	case string:
		bytes = []byte(v)
	default:
		return fmt.Errorf("unsupported type %T for JSONMap", value)
	}
	return json.Unmarshal(bytes, m)
}

// User maps to the `users` table.
type User struct {
	UserID              uint       `gorm:"primaryKey;column:user_id" json:"user_id"`
	Name                string     `gorm:"column:name;size:100;not null" json:"name"`
	Email               string     `gorm:"column:email;size:150;uniqueIndex;not null" json:"email"`
	Phone               *string    `gorm:"column:phone;size:20" json:"phone,omitempty"`
	PhoneVerified       bool       `gorm:"column:phone_verified;default:false;not null" json:"phone_verified"`
	EmailVerified       bool       `gorm:"column:email_verified;default:false;not null" json:"email_verified"`
	PasswordHash        string     `gorm:"column:password_hash;size:255;not null" json:"-"`
	Role                string     `gorm:"column:role;size:20;not null" json:"role"`
	IsActive            bool       `gorm:"column:is_active;default:true;not null" json:"is_active"`
	FailedLoginAttempts int        `gorm:"column:failed_login_attempts;default:0;not null" json:"-"`
	LockedUntil         *time.Time `gorm:"column:locked_until" json:"locked_until,omitempty"`
	LastLoginAt         *time.Time `gorm:"column:last_login_at" json:"last_login_at,omitempty"`
	LastLoginIP         string     `gorm:"column:last_login_ip;size:64;default:''" json:"last_login_ip,omitempty"`
	CreatedAt           time.Time  `gorm:"column:created_at;autoCreateTime" json:"created_at"`
	UpdatedAt           time.Time  `gorm:"column:updated_at;autoUpdateTime" json:"updated_at"`

	NGO *NGO `gorm:"foreignKey:UserID;references:UserID" json:"ngo,omitempty"`
}

func (User) TableName() string { return "users" }

// OTPCode maps to the `otp_codes` table for cryptographically hashed mobile OTP verification.
type OTPCode struct {
	OTPID       uint       `gorm:"primaryKey;column:otp_id" json:"otp_id"`
	Phone       string     `gorm:"column:phone;size:20;index;not null" json:"phone"`
	Purpose     string     `gorm:"column:purpose;size:30;not null" json:"purpose"`
	CodeHash    string     `gorm:"column:code_hash;size:255;not null" json:"-"`
	Attempts    int        `gorm:"column:attempts;default:0;not null" json:"attempts"`
	MaxAttempts int        `gorm:"column:max_attempts;default:5;not null" json:"max_attempts"`
	ExpiresAt   time.Time  `gorm:"column:expires_at;not null" json:"expires_at"`
	ConsumedAt  *time.Time `gorm:"column:consumed_at" json:"consumed_at,omitempty"`
	RequesterIP string     `gorm:"column:requester_ip;size:64;default:''" json:"requester_ip"`
	CreatedAt   time.Time  `gorm:"column:created_at;autoCreateTime" json:"created_at"`
}

func (OTPCode) TableName() string { return "otp_codes" }

// NGO maps to the `ngos` table.
type NGO struct {
	NGOID             uint       `gorm:"primaryKey;column:ngo_id" json:"ngo_id"`
	UserID            uint       `gorm:"column:user_id;uniqueIndex;not null" json:"user_id"`
	OrgName           string     `gorm:"column:org_name;size:150;not null" json:"org_name"`
	RegNumber         string     `gorm:"column:reg_number;size:50;uniqueIndex;not null" json:"reg_number"`
	Description       string     `gorm:"column:description;type:text;not null;default:''" json:"description"`
	Address           string     `gorm:"column:address;type:text;not null" json:"address"`
	Website           string     `gorm:"column:website;size:255;not null;default:''" json:"website"`
	DocsURL           string     `gorm:"column:docs_url;size:500;not null;default:''" json:"docs_url"`
	VerifiedStatus    string     `gorm:"column:verified_status;size:20;default:'pending';not null" json:"verified_status"`
	RejectionReason   string     `gorm:"column:rejection_reason;type:text;default:''" json:"rejection_reason,omitempty"`
	TransparencyScore float64    `gorm:"column:transparency_score;type:numeric(5,2);default:50.00;not null" json:"transparency_score"`
	VerifiedAt        *time.Time `gorm:"column:verified_at" json:"verified_at,omitempty"`
	CreatedAt         time.Time  `gorm:"column:created_at;autoCreateTime" json:"created_at"`
	UpdatedAt         time.Time  `gorm:"column:updated_at;autoUpdateTime" json:"updated_at"`

	User      *User      `gorm:"foreignKey:UserID;references:UserID" json:"user,omitempty"`
	Campaigns []Campaign `gorm:"foreignKey:NGOID;references:NGOID" json:"campaigns,omitempty"`
}

func (NGO) TableName() string { return "ngos" }

// Campaign maps to the `campaigns` table.
type Campaign struct {
	CampaignID          uint      `gorm:"primaryKey;column:campaign_id" json:"campaign_id"`
	NGOID               uint      `gorm:"column:ngo_id;index;not null" json:"ngo_id"`
	Title               string    `gorm:"column:title;size:200;not null" json:"title"`
	Category            string    `gorm:"column:category;size:30;not null" json:"category"`
	Description         string    `gorm:"column:description;type:text;not null" json:"description"`
	BannerURL           string    `gorm:"column:banner_url;size:500;default:''" json:"banner_url"`
	TargetAmount        float64   `gorm:"column:target_amount;type:numeric(12,2);not null" json:"target_amount"`
	RaisedAmount        float64   `gorm:"column:raised_amount;type:numeric(12,2);default:0;not null" json:"raised_amount"`
	ReleasedAmount      float64   `gorm:"column:released_amount;type:numeric(12,2);default:0;not null" json:"released_amount"`
	UtilizedAmount      float64   `gorm:"column:utilized_amount;type:numeric(12,2);default:0;not null" json:"utilized_amount"`
	Location            string    `gorm:"column:location;size:150;not null" json:"location"`
	StartDate           time.Time `gorm:"column:start_date;type:date;not null" json:"start_date"`
	EndDate             time.Time `gorm:"column:end_date;type:date;not null" json:"end_date"`
	Status              string    `gorm:"column:status;size:30;default:'draft';not null" json:"status"`
	CompletionReportURL string    `gorm:"column:completion_report_url;size:500;default:''" json:"completion_report_url,omitempty"`
	CompletionNotes     string    `gorm:"column:completion_notes;type:text;default:''" json:"completion_notes,omitempty"`
	RejectionReason     string    `gorm:"column:rejection_reason;type:text;default:''" json:"rejection_reason,omitempty"`
	CreatedAt           time.Time `gorm:"column:created_at;autoCreateTime" json:"created_at"`
	UpdatedAt           time.Time `gorm:"column:updated_at;autoUpdateTime" json:"updated_at"`

	NGO        *NGO           `gorm:"foreignKey:NGOID;references:NGOID" json:"ngo,omitempty"`
	Tiers      []CampaignTier `gorm:"foreignKey:CampaignID;references:CampaignID" json:"tiers,omitempty"`
	Milestones []Milestone    `gorm:"foreignKey:CampaignID;references:CampaignID" json:"milestones,omitempty"`
	Donations  []Donation     `gorm:"foreignKey:CampaignID;references:CampaignID" json:"donations,omitempty"`
	Expenses   []Expense      `gorm:"foreignKey:CampaignID;references:CampaignID" json:"expenses,omitempty"`
}

func (Campaign) TableName() string { return "campaigns" }

// CampaignTier maps to the `campaign_tiers` table.
type CampaignTier struct {
	TierID            uint    `gorm:"primaryKey;column:tier_id" json:"tier_id"`
	CampaignID        uint    `gorm:"column:campaign_id;index;not null" json:"campaign_id"`
	Title             string  `gorm:"column:title;size:100;not null" json:"title"`
	Amount            float64 `gorm:"column:amount;type:numeric(12,2);not null" json:"amount"`
	ImpactDescription string  `gorm:"column:impact_description;size:255;not null" json:"impact_description"`
	SortOrder         int     `gorm:"column:sort_order;default:1;not null" json:"sort_order"`
}

func (CampaignTier) TableName() string { return "campaign_tiers" }

// Milestone maps to the `milestones` table.
type Milestone struct {
	MilestoneID    uint        `gorm:"primaryKey;column:milestone_id" json:"milestone_id"`
	CampaignID     uint        `gorm:"column:campaign_id;index;not null" json:"campaign_id"`
	PhaseOrder     int         `gorm:"column:phase_order;default:1;not null" json:"phase_order"`
	Title          string      `gorm:"column:title;size:200;not null" json:"title"`
	Description    string      `gorm:"column:description;type:text;not null" json:"description"`
	TargetAmount   float64     `gorm:"column:target_amount;type:numeric(12,2);not null" json:"target_amount"`
	ReleasedAmount float64     `gorm:"column:released_amount;type:numeric(12,2);default:0;not null" json:"released_amount"`
	DueDate        *time.Time  `gorm:"column:due_date;type:date" json:"due_date,omitempty"`
	Status         string      `gorm:"column:status;size:20;default:'pending';not null" json:"status"`
	EvidenceFiles  StringSlice `gorm:"column:evidence_files;type:jsonb;not null" json:"evidence_files"`
	ProgressNotes  string      `gorm:"column:progress_notes;type:text;default:''" json:"progress_notes"`
	AdminFeedback  string      `gorm:"column:admin_feedback;type:text;default:''" json:"admin_feedback,omitempty"`
	VerifiedBy     *uint       `gorm:"column:verified_by" json:"verified_by,omitempty"`
	VerifiedAt     *time.Time  `gorm:"column:verified_at" json:"verified_at,omitempty"`
	CreatedAt      time.Time   `gorm:"column:created_at;autoCreateTime" json:"created_at"`
	UpdatedAt      time.Time   `gorm:"column:updated_at;autoUpdateTime" json:"updated_at"`

	Expenses []Expense `gorm:"foreignKey:MilestoneID;references:MilestoneID" json:"expenses,omitempty"`
}

func (Milestone) TableName() string { return "milestones" }

// Expense maps to the `expenses` table.
type Expense struct {
	ExpenseID   uint      `gorm:"primaryKey;column:expense_id" json:"expense_id"`
	MilestoneID uint      `gorm:"column:milestone_id;index;not null" json:"milestone_id"`
	CampaignID  uint      `gorm:"column:campaign_id;index;not null" json:"campaign_id"`
	ItemName    string    `gorm:"column:item_name;size:150;not null" json:"item_name"`
	VendorName  string    `gorm:"column:vendor_name;size:150;default:''" json:"vendor_name"`
	Amount      float64   `gorm:"column:amount;type:numeric(12,2);not null" json:"amount"`
	InvoiceURL  string    `gorm:"column:invoice_url;size:500;not null" json:"invoice_url"`
	Notes       string    `gorm:"column:notes;type:text;default:''" json:"notes"`
	UploadedBy  uint      `gorm:"column:uploaded_by;not null" json:"uploaded_by"`
	UploadedAt  time.Time `gorm:"column:uploaded_at;autoCreateTime" json:"uploaded_at"`

	Uploader *User `gorm:"foreignKey:UploadedBy;references:UserID" json:"uploader,omitempty"`
}

func (Expense) TableName() string { return "expenses" }

// Donation maps to the `donations` table.
type Donation struct {
	DonationID       uint      `gorm:"primaryKey;column:donation_id" json:"donation_id"`
	DonorID          uint      `gorm:"column:donor_id;index;not null" json:"donor_id"`
	CampaignID       uint      `gorm:"column:campaign_id;index;not null" json:"campaign_id"`
	TierID           *uint     `gorm:"column:tier_id" json:"tier_id,omitempty"`
	Amount           float64   `gorm:"column:amount;type:numeric(12,2);not null" json:"amount"`
	Currency         string    `gorm:"column:currency;size:10;default:'INR';not null" json:"currency"`
	TransactionRef   string    `gorm:"column:transaction_ref;size:100;uniqueIndex;not null" json:"transaction_ref"`
	GatewayProvider  string    `gorm:"column:gateway_provider;size:30;default:'mock';not null" json:"gateway_provider"`
	GatewayOrderID   string    `gorm:"column:gateway_order_id;size:100;default:''" json:"gateway_order_id"`
	GatewayPaymentID string    `gorm:"column:gateway_payment_id;size:100;default:''" json:"gateway_payment_id"`
	PaymentStatus    string    `gorm:"column:payment_status;size:20;default:'pending';not null" json:"payment_status"`
	IsRecurring      bool      `gorm:"column:is_recurring;default:false;not null" json:"is_recurring"`
	IsAnonymous      bool      `gorm:"column:is_anonymous;default:false;not null" json:"is_anonymous"`
	DonorMessage     string    `gorm:"column:donor_message;size:300;default:''" json:"donor_message"`
	ReceiptNumber    *string   `gorm:"column:receipt_number;size:50;uniqueIndex" json:"receipt_number,omitempty"`
	ReceiptURL       string    `gorm:"column:receipt_url;size:500;default:''" json:"receipt_url"`
	DonatedAt        time.Time `gorm:"column:donated_at;autoCreateTime" json:"donated_at"`

	Donor    *User     `gorm:"foreignKey:DonorID;references:UserID" json:"donor,omitempty"`
	Campaign *Campaign `gorm:"foreignKey:CampaignID;references:CampaignID" json:"campaign,omitempty"`
}

func (Donation) TableName() string { return "donations" }

// AuditLog maps to the `audit_log` cryptographic hash-chained table.
type AuditLog struct {
	LogID      uint      `gorm:"primaryKey;column:log_id" json:"log_id"`
	EntityType string    `gorm:"column:entity_type;size:50;not null" json:"entity_type"`
	EntityID   uint      `gorm:"column:entity_id;not null" json:"entity_id"`
	Action     string    `gorm:"column:action;size:50;not null" json:"action"`
	ActorID    *uint     `gorm:"column:actor_id" json:"actor_id,omitempty"`
	Metadata   JSONMap   `gorm:"column:metadata;type:jsonb;not null" json:"metadata"`
	Timestamp  time.Time `gorm:"column:timestamp;not null" json:"timestamp"`
	PrevHash   string    `gorm:"column:prev_hash;size:64;not null" json:"prev_hash"`
	EntryHash  string    `gorm:"column:entry_hash;size:64;uniqueIndex;not null" json:"entry_hash"`

	Actor *User `gorm:"foreignKey:ActorID;references:UserID" json:"actor,omitempty"`
}

func (AuditLog) TableName() string { return "audit_log" }

// Notification maps to the `notifications` table.
type Notification struct {
	NotifID   uint      `gorm:"primaryKey;column:notif_id" json:"notif_id"`
	UserID    uint      `gorm:"column:user_id;index;not null" json:"user_id"`
	Title     string    `gorm:"column:title;size:150;default:'Notification';not null" json:"title"`
	Message   string    `gorm:"column:message;type:text;not null" json:"message"`
	NotifType string    `gorm:"column:notif_type;size:30;default:'info';not null" json:"notif_type"`
	IsRead    bool      `gorm:"column:is_read;default:false;not null" json:"is_read"`
	SentAt    time.Time `gorm:"column:sent_at;autoCreateTime" json:"sent_at"`
}

func (Notification) TableName() string { return "notifications" }

// FraudReport maps to the `fraud_reports` table.
type FraudReport struct {
	ReportID    uint       `gorm:"primaryKey;column:report_id" json:"report_id"`
	CampaignID  uint       `gorm:"column:campaign_id;index;not null" json:"campaign_id"`
	ReporterID  uint       `gorm:"column:reporter_id;not null" json:"reporter_id"`
	Reason      string     `gorm:"column:reason;size:100;not null" json:"reason"`
	Details     string     `gorm:"column:details;type:text;not null" json:"details"`
	EvidenceURL string     `gorm:"column:evidence_url;size:500;default:''" json:"evidence_url"`
	Status      string     `gorm:"column:status;size:20;default:'open';not null" json:"status"`
	AdminNotes  string     `gorm:"column:admin_notes;type:text;default:''" json:"admin_notes,omitempty"`
	ResolvedBy  *uint      `gorm:"column:resolved_by" json:"resolved_by,omitempty"`
	CreatedAt   time.Time  `gorm:"column:created_at;autoCreateTime" json:"created_at"`
	ResolvedAt  *time.Time `gorm:"column:resolved_at" json:"resolved_at,omitempty"`

	Campaign *Campaign `gorm:"foreignKey:CampaignID;references:CampaignID" json:"campaign,omitempty"`
	Reporter *User     `gorm:"foreignKey:ReporterID;references:UserID" json:"reporter,omitempty"`
}

func (FraudReport) TableName() string { return "fraud_reports" }
