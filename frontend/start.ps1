Set-Location -LiteralPath $PSScriptRoot
if (-not (Test-Path ".\node_modules")) {
  & "C:\Program Files\nodejs\npm.cmd" install
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
Write-Host ""
Write-Host "Sellway demo: http://localhost:4173" -ForegroundColor Cyan
Write-Host "Serverni to'xtatish uchun Ctrl+C bosing."
& "C:\Program Files\nodejs\npm.cmd" run dev
