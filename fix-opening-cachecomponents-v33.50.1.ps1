# v33.50.1 — Fix Next.js 16.4.2 cacheComponents route segment config errors.
# Run from the student-activity-app project root.
$ErrorActionPreference = 'Stop'
if (!(Test-Path '.\next.config.ts') -or !(Test-Path '.\package.json')) {
  throw 'Please run this script from the student-activity-app project root.'
}
$routes = @(
  'src\app\api\group-sports\opening-management\route.ts',
  'src\app\api\group-sports\opening-management\export\route.ts'
)
$pattern = '(?m)^\s*export\s+const\s+(?:runtime|dynamic)\s*=\s*[\x22\x27][^\x22\x27]+[\x22\x27]\s*;?\s*\r?\n'
foreach ($relative in $routes) {
  if (!(Test-Path $relative)) {
    Write-Host "SKIP: $relative (not found)"
    continue
  }
  $original = [System.IO.File]::ReadAllText((Resolve-Path $relative).Path)
  $corrected = [regex]::Replace($original, $pattern, '')
  if ($original -eq $corrected) {
    Write-Host "OK: $relative (no conflicting settings)"
    continue
  }
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
  $backup = "$relative.backup-$stamp"
  [System.IO.File]::Copy((Resolve-Path $relative).Path, [System.IO.Path]::GetFullPath($backup), $false)
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText((Resolve-Path $relative).Path, $corrected, $utf8)
  Write-Host "FIXED: $relative (backup: $backup)"
}
Write-Host 'Finished. Run: npm run build'
