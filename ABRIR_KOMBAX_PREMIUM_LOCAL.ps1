$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$uri='http://127.0.0.1:5219/pruebas'
try {$ready=(Invoke-WebRequest -UseBasicParsing -Uri $uri -TimeoutSec 2).StatusCode -eq 200} catch {$ready=$false}
if(!$ready){
  $node=Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
  if(!(Test-Path -LiteralPath $node)){$node=(Get-Command node -ErrorAction Stop).Source}
  Start-Process -FilePath $node -ArgumentList 'scripts/serve-isolated-preview-r281-cobros.mjs' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
  Start-Sleep -Milliseconds 900
}
Start-Process $uri