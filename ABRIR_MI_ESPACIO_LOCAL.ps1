$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$uri='http://127.0.0.1:5224/pruebas?qa_workspace_full=1'
try {$ready=(Invoke-WebRequest -UseBasicParsing -Uri $uri -TimeoutSec 2).StatusCode -eq 200} catch {$ready=$false}
if(!$ready){
  $node=Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
  if(!(Test-Path -LiteralPath $node)){$node=(Get-Command node -ErrorAction Stop).Source}
  Start-Process -FilePath $node -ArgumentList 'qa/serve-workspace-r283.mjs' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
  Start-Sleep -Milliseconds 900
}
Start-Process $uri