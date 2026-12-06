$ErrorActionPreference = "Stop"

$proc = Start-Process -FilePath ".\backend\bin\ngo-tracker-api.exe" -WorkingDirectory ".\backend" -PassThru -WindowStyle Hidden
try {
    Start-Sleep -Seconds 2
    Write-Output "=== 1. Health & SHA-256 Audit Chain Check ==="
    $health = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/health" -Method Get
    $health | ConvertTo-Json -Depth 4

    Write-Output "=== 2. Public Campaigns Count ==="
    $camps = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/campaigns" -Method Get
    Write-Output "Active/In-Progress Campaigns: $($camps.data.Count)"

    Write-Output "=== 3. Admin JWT Login & Overview Check ==="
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
