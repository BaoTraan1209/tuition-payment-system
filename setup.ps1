$ErrorActionPreference = "Stop"

Set-Location $PSScriptRoot

if (-not (Test-Path -LiteralPath ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Output "Created .env. Set unique local secrets and SMTP values, then run .\setup.ps1 again."
    exit 0
}

docker compose up --build -d
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

docker compose ps
