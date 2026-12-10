$ErrorActionPreference = "Stop"

$proc = Start-Process -FilePath ".\backend\bin\ngo-tracker-api.exe" -WorkingDirectory ".\backend" -PassThru -WindowStyle Hidden
try {
    Start-Sleep -Seconds 2
    Write-Output "=== 1. Health & SHA-256 Audit Chain Check ==="
    $health = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/health" -Method Get
    $health | ConvertTo-Json -Depth 4

    Write-Output "=== 2. Mobile OTP Send & Passwordless OTP Login Test (+91 9876543210) ==="
    $otpSend = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/auth/otp/send" -Method Post -ContentType "application/json" -Body '{"phone":"9876543210","purpose":"login"}'
    $otpCode = $otpSend.data.dev_otp_preview
    Write-Output "OTP Dispatched to $($otpSend.data.masked_phone) | Dev Preview: $otpCode"

    $otpVerifyBody = @{ phone = "9876543210"; code = $otpCode } | ConvertTo-Json
    $otpLogin = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/auth/otp/verify" -Method Post -ContentType "application/json" -Body $otpVerifyBody
    Write-Output "OTP Login Verified! Signed in as: $($otpLogin.data.user.name) (Role: $($otpLogin.data.user.role), PhoneVerified: $($otpLogin.data.user.phone_verified))"

    Write-Output "=== 3. Upgraded Donor Dashboard Check ==="
    $donorHeaders = @{ Authorization = "Bearer $($otpLogin.data.access_token)" }
    $donorDash = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/donor/dashboard" -Method Get -Headers $donorHeaders
    $donorDash.data.summary | ConvertTo-Json

    Write-Output "=== 4. Admin JWT Login, Users Directory & SHA-256 Chain Check ==="
    $loginBody = '{"email":"admin@ngotracker.org","password":"Admin@123"}'
    $login = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/auth/login" -Method Post -ContentType "application/json" -Body $loginBody
    $headers = @{ Authorization = "Bearer $($login.data.access_token)" }
    $overview = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/admin/overview" -Method Get -Headers $headers
    $overview.data.audit_chain_health | ConvertTo-Json -Depth 3
} finally {
    if ($proc -and !$proc.HasExited) {
        Stop-Process -Id $proc.Id -Force
    }
}
