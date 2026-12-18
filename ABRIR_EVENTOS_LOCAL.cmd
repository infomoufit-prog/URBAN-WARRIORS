@echo off
setlocal
cd /d "%~dp0"
set "KX_NODE=node.exe"
if exist "%LOCALAPPDATA%\Temp\kombax-node22-verified\node-v22.22.0-win-x64\node.exe" set "KX_NODE=%LOCALAPPDATA%\Temp\kombax-node22-verified\node-v22.22.0-win-x64\node.exe"
"%KX_NODE%" -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)"
if errorlevel 1 (
  echo Para abrir esta prueba necesitas Node.js 22 o superior.
  pause
  exit /b 1
)
if not exist "dist\event-workspace.html" (
  echo Descomprime primero todo el ZIP en una carpeta nueva.
  pause
  exit /b 1
)
powershell.exe -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:5197/' -TimeoutSec 2; if ($r.Content.Contains('Kombax Events, acceso de prueba')) {exit 0} } catch {}; exit 1"
if errorlevel 1 start "Kombax Events local" "%KX_NODE%" "qa\events-workspace-r323\server.mjs"
powershell.exe -NoProfile -Command "$ready=$false; foreach($i in 1..30){ try {$r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:5197/' -TimeoutSec 2;if($r.Content.Contains('Kombax Events, acceso de prueba')){$ready=$true;break}}catch{}; Start-Sleep -Milliseconds 350}; if(!$ready){exit 1}; $url='http://127.0.0.1:5197/'; $edge=Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'; if(Test-Path -LiteralPath $edge){Start-Process -FilePath $edge -ArgumentList $url}else{Start-Process $url}"
if errorlevel 1 (
 echo No se pudo abrir la vista local. Comprueba si otra aplicacion esta usando el puerto 5197.
 pause
 exit /b 1
)
endlocal
