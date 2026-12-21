# Read-only: outputs file paths & feature occurrence counts; NEVER prints file bodies or secrets.
param([string]$ProjectRoot = (Get-Location).Path)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path $ProjectRoot).Path
if (-not (Test-Path (Join-Path $root "package.json"))) { throw "package.json missing" }
$out = Join-Path $root "SA-49.4-readiness.txt"
$lines = New-Object System.Collections.Generic.List[string]
$lines.Add("SA-49.4 read-only project audit")
$lines.Add("Generated: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')")
$lines.Add("Note: paths and match counts only; no secrets or source text.")
$src = Join-Path $root "src"
if (-not (Test-Path $src)) { $lines.Add("MISSING src directory") }
else {
  $files = Get-ChildItem $src -Recurse -File | Where-Object { $_.Extension -in '.ts','.tsx','.js','.jsx' }
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($root.Length).TrimStart([char]92, [char]47)
    $patterns = @('academic_year','academicYear','academic-year','school_year','semester','isAdmin','requireAdmin','adminGuard')
    $hits = @()
    foreach ($pattern in $patterns) {
      $count = @(Select-String -LiteralPath $f.FullName -SimpleMatch -Pattern $pattern -ErrorAction SilentlyContinue).Count
      if ($count -gt 0) { $hits += ("${pattern}:$count") }
    }
    if ($hits.Count -gt 0) { $lines.Add("$rel -> $($hits -join ', ')") }
  }
}
$lines | Set-Content -Encoding UTF8 $out
Write-Host "Wrote non-sensitive audit: $out"
