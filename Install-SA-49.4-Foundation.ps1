# Run from D:\ระบบ\student-activity-app after extracting this ZIP elsewhere.
# Example: powershell -ExecutionPolicy Bypass -File "C:\Downloads\SA-49.4-Central-Year-Foundation\Install-SA-49.4-Foundation.ps1" -ProjectRoot "D:\ระบบ\student-activity-app"
param([string]$ProjectRoot = (Get-Location).Path)
$ErrorActionPreference = "Stop"
$source = Split-Path -Parent $MyInvocation.MyCommand.Path
$project = (Resolve-Path $ProjectRoot).Path
$package = Join-Path $project "package.json"
if (-not (Test-Path $package)) { throw "Not a project root: package.json missing" }
$metadata = Get-Content -Raw -Encoding UTF8 $package | ConvertFrom-Json
if ($metadata.name -ne "student-activity-app") { throw "Unexpected project name: $($metadata.name)" }
$files = @(
  "src/app/api/sa49/academic-year/route.ts",
  "src/lib/sa49/central-academic-year.ts",
  "supabase/migrations/20261221_sa49_4_central_academic_year_foundation.sql"
)
# Fail closed if ANY destination already exists. Never overwrite production code.
foreach ($file in $files) {
  if (Test-Path (Join-Path $project $file)) { throw "Existing file detected; no changes made: $file" }
}
foreach ($file in $files) {
  $destination = Join-Path $project $file
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination) | Out-Null
  Copy-Item -LiteralPath (Join-Path $source $file) -Destination $destination
  Write-Host "ADDED $file"
}
Write-Host "Foundation copied. SQL has NOT been executed. No existing files overwritten."
Write-Host "Next: review and run SQL in Supabase SQL Editor, then run: npm run build"
