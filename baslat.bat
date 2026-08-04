@echo off
title M58 BILISIM - Internetsiz Klavye Sinav Sistemi

echo =========================================================
echo   M58 BILISIM - Internetsiz Klavye Sinav Sistemi
echo =========================================================
echo.

where node >nul 2>nul
if %errorlevel% equ 0 goto START_SERVER

if exist "C:\Program Files\nodejs\node.exe" set "PATH=C:\Program Files\nodejs;%PATH%" & goto START_SERVER
if exist "C:\Program Files (x86)\nodejs\node.exe" set "PATH=C:\Program Files (x86)\nodejs;%PATH%" & goto START_SERVER
if exist "%LocalAppData%\Programs\node\node.exe" set "PATH=%LocalAppData%\Programs\node;%PATH%" & goto START_SERVER

echo [BILGI] Node.js bu bilgisayarda bulunamadi.
echo Otomatik Node.js kuruluyor, lutfen bekleyiniz...
echo.

if exist "%~dp0node-installer.msi" (
    echo Yerel paket kuruluyor...
    msiexec /i "%~dp0node-installer.msi" /passive /norestart
    goto CHECK_INSTALL
)

echo Internet uzerinden Node.js indiriliyor ve kuruluyor...
powershell -Command "$url='https://nodejs.org/dist/v20.18.0/node-v20.18.0-x64.msi'; $out=\"$env:TEMP\node_installer.msi\"; (New-Object System.Net.WebClient).DownloadFile($url, $out); Start-Process msiexec.exe -ArgumentList '/i', $out, '/passive', '/norestart' -Wait"

:CHECK_INSTALL
if exist "C:\Program Files\nodejs\node.exe" set "PATH=C:\Program Files\nodejs;%PATH%" & goto START_SERVER
if exist "C:\Program Files (x86)\nodejs\node.exe" set "PATH=C:\Program Files (x86)\nodejs;%PATH%" & goto START_SERVER

echo [HATA] Node.js yuklenemedi. Lutfen elle kurun: https://nodejs.org
pause
exit /b 1

:START_SERVER
echo [OK] Node.js dogrulandi.
node -v

if not exist "%~dp0node_modules\" (
    echo Bagimliliklar yukleniyor...
    cd /d "%~dp0"
    call npm install --no-audit --no-fund
)

echo.
echo Sunucu baslatiliyor: http://sinav.local:3000 (veya http://localhost:3000)
echo.

start "" "http://localhost:3000"

cd /d "%~dp0"
node server.js

pause
