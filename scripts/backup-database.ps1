
param(
    [string]$ProjectRef,

    [string]$BackupRoot = (
        Join-Path $env:USERPROFILE "Bastet-Grocer-Backups"
    )
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $RepoRoot ".env"
$Timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"

$BackupDir = Join-Path $BackupRoot $Timestamp
$PartialDir = "$BackupDir.partial"
$LogFile = Join-Path $BackupRoot "backup.log"

New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null

function Write-Log {
    param([string]$Message)

    $Entry = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $Message"

    Write-Host $Entry
    Add-Content -Path $LogFile -Value $Entry
}

Push-Location $RepoRoot

try {
    # Load the production project reference from .env
    # unless explicitly provided as a command-line argument.
    if ([string]::IsNullOrWhiteSpace($ProjectRef)) {
        if (-not (Test-Path -LiteralPath $EnvFile)) {
            throw "Missing .env file."
        }

        $ProjectRef = node -p "require('node:util').parseEnv(require('node:fs').readFileSync('.env', 'utf8')).SUPABASE_PROD_PROJECT_REF ?? ''"

        if ($LASTEXITCODE -ne 0) {
            throw "Failed to read .env file."
        }
    }

    # Validate the project reference.
    if ($ProjectRef -cnotmatch '^[a-z0-9]{20}$') {
        throw "Missing or invalid Supabase project reference."
    }

    Write-Log "Starting database backup for $ProjectRef"

    # Verify that Docker is running.
    Write-Log "Checking Docker availability."

    docker info --format '{{.ServerVersion}}'

    if ($LASTEXITCODE -ne 0) {
        throw "Docker is unavailable. Start Docker Desktop."
    }

    # Use the Supabase CLI installed in this repository.
    $Supabase = Join-Path $RepoRoot "node_modules\.bin\supabase.cmd"

    if (-not (Test-Path -LiteralPath $Supabase)) {
        throw "Supabase CLI is not installed. Run npm ci."
    }

    # Create a temporary directory for incomplete backups.
    New-Item -ItemType Directory -Path $PartialDir | Out-Null

    # Export database roles.
    Write-Log "Exporting database roles."

    & $Supabase db dump "--remote=$ProjectRef" `
        --role-only `
        -f "$PartialDir\roles.sql"

    if ($LASTEXITCODE -ne 0) {
        throw "Database role export failed."
    }

    # Export database schema.
    Write-Log "Exporting database schema."

    & $Supabase db dump "--remote=$ProjectRef" `
        -f "$PartialDir\schema.sql"

    if ($LASTEXITCODE -ne 0) {
        throw "Database schema export failed."
    }

    # Export database records.
    # Exclude Supabase-managed Vector Storage tables
    # that can cause permission errors during restoration.
    Write-Log "Exporting database records."

    & $Supabase db dump "--remote=$ProjectRef" `
        --data-only `
        --use-copy `
        -x "storage.buckets_vectors" `
        -x "storage.vector_indexes" `
        -f "$PartialDir\data.sql"

    if ($LASTEXITCODE -ne 0) {
        throw "Database data export failed."
    }

    # Verify all expected backup files exist and are nonempty.
    foreach ($File in @("roles.sql", "schema.sql", "data.sql")) {
        $FilePath = Join-Path $PartialDir $File

        if (-not (Test-Path -LiteralPath $FilePath)) {
            throw "Missing backup file: $File"
        }

        $FileSize = (Get-Item -LiteralPath $FilePath).Length

        if ($FileSize -le 0) {
            throw "Empty backup file: $File"
        }

        Write-Log "Verified $File ($FileSize bytes)"
    }

    # Generate SHA-256 checksums for future integrity checks.
    Write-Log "Generating backup checksums."

    Get-ChildItem -Path $PartialDir -Filter "*.sql" |
        Get-FileHash -Algorithm SHA256 |
        Select-Object @{
            Name = "File"
            Expression = { Split-Path $_.Path -Leaf }
        }, Hash |
        Export-Csv `
            -Path "$PartialDir\checksums.csv" `
            -NoTypeInformation

    # Record which database the backup belongs to.
    @{
        projectRef = $ProjectRef
        createdAt = (Get-Date).ToUniversalTime().ToString("o")
        supabaseCliVersion = (& $Supabase --version | Out-String).Trim()
        excludedTables = @(
            "storage.buckets_vectors",
            "storage.vector_indexes"
        )
    } |
        ConvertTo-Json -Depth 3 |
        Set-Content -Path "$PartialDir\metadata.json" -Encoding UTF8

    # Mark the backup complete only after all exports
    # and verification steps have succeeded.
    Move-Item -LiteralPath $PartialDir -Destination $BackupDir

    Write-Log "SUCCESS: Backup completed at $BackupDir"

    exit 0
}
catch {
    Write-Log "FAILED: $($_.Exception.Message)"
    exit 1
}
finally {
    Pop-Location
}
