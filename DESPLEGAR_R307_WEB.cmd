@echo off
setlocal
cd /d "%~dp0"
call npm ci || exit /b 1
call npm run release:build || exit /b 1
echo Se publicara exclusivamente publish en kombax.es. No se ejecutara SQL.
set /p CONFIRM=Escribe PUBLICAR para continuar:
if /I not "%CONFIRM%"=="PUBLICAR" exit /b 2
call netlify deploy --prod --dir=publish --site=4e796a0a-cd21-49e9-87ac-0ac0c6040e4d
exit /b %errorlevel%
