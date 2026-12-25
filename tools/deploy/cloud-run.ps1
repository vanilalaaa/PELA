<#
Triển khai backend lên Cloud Run (docs/deploy.md). Người giữ project Google Cloud tự chạy, sau khi `gcloud auth login`.
Secret đọc từ tệp env, đưa thẳng vào Secret Manager và không in ra. Chạy lại được: cái gì đã có thì cập nhật.

  powershell -ExecutionPolicy Bypass -File tools\deploy\cloud-run.ps1 -ProjectId my-project -EnvFile backend\.env.prod
#>
param(
    [Parameter(Mandatory)] [string] $ProjectId,
    [Parameter(Mandatory)] [string] $EnvFile,
    [string] $Region = 'asia-southeast1',
    [string] $Tag = (git rev-parse --short HEAD),
    [switch] $CheckOnly
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

$secretNames = [ordered]@{
    DB_PASSWORD = 'db-password'; SUPABASE_SERVICE_ROLE_KEY = 'supabase-service-role-key'
    GEMINI_API_KEY = 'gemini-api-key'; SMTP_PASSWORD = 'smtp-password'
}
$required = 'DB_URL', 'DB_USER', 'DB_PASSWORD', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_JWT_ISSUER', 'SUPABASE_JWKS_URL', 'GEMINI_API_KEY', 'CORS_ALLOWED_ORIGINS'
$plain = 'DB_URL', 'DB_USER', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_JWT_ISSUER', 'SUPABASE_JWKS_URL',
    'CORS_ALLOWED_ORIGINS', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'MAIL_FROM', 'MAIL_ASSET_URL', 'MAIL_LOGO_URL',
    'GEMINI_TTS_VARIANT', 'DB_POOL_SIZE'

$values = @{}
foreach ($line in [IO.File]::ReadAllLines((Resolve-Path $EnvFile).Path)) {
    if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$' -and $Matches[2] -ne '') { $values[$Matches[1]] = $Matches[2] }
}
$missing = @($required | Where-Object { -not $values.ContainsKey($_) })
if ($missing.Count) { throw "Thieu bien trong ${EnvFile}: $($missing -join ', ')" }
if ($values.DB_URL -match ':6543') { throw 'DB_URL dang dung Transaction pooler (6543); can Session pooler (5432).' }
if ($values.CORS_ALLOWED_ORIGINS -match 'localhost|127\.0\.0\.1') { Write-Warning 'CORS_ALLOWED_ORIGINS con localhost.' }
if (-not $values.ContainsKey('SMTP_HOST')) { Write-Warning 'Thieu SMTP_HOST: nguoi dung se khong nhan duoc ma khoi phuc mat khau.' }
$fcm = $values.FCM_SERVICE_ACCOUNT_PATH
if ($fcm -and -not (Test-Path $fcm)) { throw 'Khong thay tep FCM_SERVICE_ACCOUNT_PATH.' }
if (-not $fcm) { Write-Warning 'Thieu FCM_SERVICE_ACCOUNT_PATH: khong gui push.' }
Write-Host 'Cau hinh du bien bat buoc.'
if ($CheckOnly) { return }

function Invoke-Tool([string] $exe) {
    & $exe @args
    if ($LASTEXITCODE -ne 0) { throw "$exe loi (ma $LASTEXITCODE)" }
}
function Set-CloudSecret([string] $name, [string] $file) {
    $exists = gcloud secrets list --project $ProjectId --filter "name~/secrets/$name$" --format 'value(name)'
    if ($LASTEXITCODE -ne 0) { throw 'Khong doc duoc Secret Manager' }
    if (-not $exists) { Invoke-Tool gcloud secrets create $name --project $ProjectId --replication-policy automatic --quiet }
    Invoke-Tool gcloud secrets versions add $name --project $ProjectId --data-file $file --quiet
    Invoke-Tool gcloud secrets add-iam-policy-binding $name --project $ProjectId --quiet --format none `
        --member "serviceAccount:$account" --role roles/secretmanager.secretAccessor
}

Invoke-Tool gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com `
    --project $ProjectId
$number = gcloud projects describe $ProjectId --format 'value(projectNumber)'
$account = "$number-compute@developer.gserviceaccount.com"

$work = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString())
New-Item -ItemType Directory $work | Out-Null
try {
    $mounts = @()
    foreach ($key in $secretNames.Keys) {
        if (-not $values.ContainsKey($key)) { continue }
        $file = Join-Path $work 'secret'
        [IO.File]::WriteAllText($file, $values[$key], $utf8)
        Set-CloudSecret $secretNames[$key] $file
        $mounts += "$key=$($secretNames[$key]):latest"
    }
    $lines = @($plain | Where-Object { $values.ContainsKey($_) } |
        ForEach-Object { "${_}: '" + $values[$_].Replace("'", "''") + "'" })
    if ($fcm) {
        Set-CloudSecret 'fcm-key' (Resolve-Path $fcm).Path
        $mounts += '/secrets/fcm/key.json=fcm-key:latest'
        $lines += "FCM_SERVICE_ACCOUNT_PATH: '/secrets/fcm/key.json'"
    }
    $envYaml = Join-Path $work 'env.yaml'
    [IO.File]::WriteAllLines($envYaml, [string[]] $lines, $utf8)

    $repo = gcloud artifacts repositories list --project $ProjectId --location $Region --filter 'name~/pela$' --format 'value(name)'
    if (-not $repo) {
        Invoke-Tool gcloud artifacts repositories create pela --project $ProjectId --location $Region --repository-format docker
    }
    $registry = "$Region-docker.pkg.dev"
    $image = "$registry/$ProjectId/pela/backend:$Tag"
    Invoke-Tool gcloud auth configure-docker $registry --quiet
    Invoke-Tool docker build -f (Join-Path $root 'backend\Dockerfile') -t $image $root
    Invoke-Tool docker push $image
    # min = max = 1: job nền và phiên khôi phục mật khẩu nằm trong một tiến trình (ADR 0006, 0016)
    Invoke-Tool gcloud run deploy pela-backend --project $ProjectId --region $Region --image $image `
        --allow-unauthenticated --port 8080 --memory 1Gi --cpu 1 --min-instances 1 --max-instances 1 --no-cpu-throttling `
        --env-vars-file $envYaml --set-secrets ($mounts -join ',') `
        --startup-probe 'httpGet.path=/actuator/health/liveness,periodSeconds=10,failureThreshold=24,timeoutSeconds=5' `
        --liveness-probe 'httpGet.path=/actuator/health/liveness,periodSeconds=30,timeoutSeconds=5'
} finally {
    Remove-Item -Recurse -Force $work
}
$url = gcloud run services describe pela-backend --project $ProjectId --region $Region --format 'value(status.url)'
Write-Host "Backend: $url"
(Invoke-WebRequest "$url/actuator/health/liveness" -UseBasicParsing).Content
