param(
    [string]$MongoUri = $env:MONGO_URI,
    [switch]$StartWorker
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$backendPython = Join-Path $repoRoot 'backend\.venv\Scripts\python.exe'

if (-not (Test-Path $backendPython)) {
    throw "Backend virtualenv not found at $backendPython. Create it and install backend[dev] first."
}

if (-not $MongoUri) {
    $MongoUri = 'mongodb://127.0.0.1:27017/nexcareer'
}

if (Test-Path (Join-Path $repoRoot '.env')) {
    Get-Content (Join-Path $repoRoot '.env') | ForEach-Object {
        if ($_ -match '^\s*([^#=\s]+)\s*=\s*(.*)\s*$') {
            [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process')
        }
    }
        if (-not $MongoUri -and $env:MONGO_URI) {
            $MongoUri = $env:MONGO_URI
        }
}

$env:LOCAL_DEV = '1'
$env:VECTOR_BACKEND = 'local'
$env:MONGO_URI = $MongoUri
$env:MONGO_DB = if ($env:MONGO_DB) { $env:MONGO_DB } else { 'nexcareer' }
$env:AI_INTERNAL_KEY = if ($env:AI_INTERNAL_KEY) { $env:AI_INTERNAL_KEY } else { 'change-me' }
$env:AI_ENGINE_URL = 'http://127.0.0.1:8001'
$env:VITE_API_URL = 'http://127.0.0.1:8000/api/v1'

function Start-LocalService {
    param(
        [string]$Name,
        [string]$Directory,
        [string]$Command,
        [hashtable]$Environment
    )

    $lines = @("Set-Location '$Directory'")
    foreach ($key in $Environment.Keys) {
        $value = [string]$Environment[$key]
        $escapedValue = $value.Replace("'", "''")
        $lines += "`$env:${key} = '${escapedValue}'"
    }
    $lines += $Command
    $scriptText = $lines -join '; '
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($scriptText))
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit', '-EncodedCommand', $encoded) -PassThru | Out-Null
    Write-Host "Started $Name in a separate PowerShell window."
}

$commonEnv = @{
    LOCAL_DEV = '1'
    VECTOR_BACKEND = 'local'
    MONGO_URI = $MongoUri
    MONGO_DB = $env:MONGO_DB
    AI_INTERNAL_KEY = $env:AI_INTERNAL_KEY
}
$python = "'$backendPython'"
$backendDir = Join-Path $repoRoot 'backend'
$aiDir = Join-Path $repoRoot 'ai-engine'
$frontendDir = Join-Path $repoRoot 'frontend'

Start-LocalService 'backend API' $backendDir "& $python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload" ($commonEnv + @{
    AI_ENGINE_URL = 'http://127.0.0.1:8001'
    REDIS_URL = 'redis://127.0.0.1:6379/0'
})
Start-LocalService 'AI engine' $aiDir "`$env:PYTHONPATH = '$aiDir'; & $python -m uvicorn engine.main:app --host 127.0.0.1 --port 8001 --reload" ($commonEnv + @{})
Start-LocalService 'frontend' $frontendDir 'npm run dev -- --host 127.0.0.1' @{
    VITE_API_URL = 'http://127.0.0.1:8000/api/v1'
}
if ($StartWorker) {
    Start-LocalService 'Celery worker (solo)' $backendDir "& $python -m celery -A app.workers.celery_app worker --pool=solo --loglevel=info" ($commonEnv + @{
        REDIS_URL = 'redis://127.0.0.1:6379/0'
        AI_ENGINE_URL = 'http://127.0.0.1:8001'
    })
}

Write-Host ''
Write-Host 'Local URLs: frontend http://127.0.0.1:5173, backend http://127.0.0.1:8000, AI engine http://127.0.0.1:8001/healthz'
Write-Host "MongoDB: $MongoUri"
Write-Host 'LOCAL_DEV=1 skips Redis, forces local vectors, and executes Celery tasks eagerly.'
if (-not $StartWorker) {
    Write-Host 'No Celery worker started: eager mode executes tasks in the API process. Use -StartWorker only when Redis is available.'
}