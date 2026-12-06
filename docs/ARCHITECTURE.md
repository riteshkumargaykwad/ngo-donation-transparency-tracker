# System Architecture Specification

## 1. Campaign Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> PendingApproval : NGO Submits Campaign
    PendingApproval --> Active : Admin Approves
    PendingApproval --> Rejected : Admin Rejects
    Active --> InProgress : First Donation / Target Reached
    Active --> Closed : Deadline Passed & Target Not Met
    InProgress --> Completed : All Milestones Verified & Final Report
    InProgress --> Closed : Administrative Closure
    Completed --> [*]
    Closed --> [*]
    Rejected --> [*]
```

## 2. Tamper-Evident Audit Log (Cryptographic Hash Chaining)

Every state-changing operation (NGO verification, campaign transition, donation capture, milestone verification, fund release, expense upload) appends an immutable record to `audit_log`:

```text
entry_hash = SHA256(prev_hash | entity_type | entity_id | action | actor_id | timestamp_utc | metadata_json)
```

The Platform Admin panel includes a live **Ledger Integrity Verifier** that recomputes every link from the genesis hash (`0000...0000`) and flags any database tampering immediately.

## 3. Pluggable External Service Drivers

- **Payments (`PAYMENT_DRIVER`)**: `mock` (instant local checkout simulator + webhook tester) or `razorpay` (HMAC-SHA256 signature verification & webhooks).
- **Storage (`STORAGE_DRIVER`)**: `local` (serves verified static uploads from `/uploads`) or `cloudinary` (cloud bucket upload).
- **Email (`MAIL_DRIVER`)**: `log` (structured console + in-app notification mirror) or `smtp` (TLS port 587 relay).
