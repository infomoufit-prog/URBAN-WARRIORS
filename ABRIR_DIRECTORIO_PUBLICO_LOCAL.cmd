@echo off
setlocal
cd /d "%~dp0"
set "KX_DIRECTORY_PORT=5213"
echo Abre http://127.0.0.1:5213/inicio-prueba en tu navegador.
node scripts\serve-public-directory-r280.mjs
pause
