$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$runtime=Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
if(-not(Test-Path -LiteralPath $runtime)){$runtime=(Get-Command node -ErrorAction Stop).Source}
$server=Join-Path $PSScriptRoot 'scripts\serve-isolated-preview-r280.mjs'
Start-Process -FilePath $runtime -ArgumentList @(('"'+$server+'"')) -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'preview.stdout.log') -RedirectStandardError (Join-Path $PSScriptRoot 'preview.stderr.log')
Start-Process 'http://127.0.0.1:5209/pruebas'
