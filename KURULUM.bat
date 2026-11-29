@echo off
chcp 65001 >nul
title TikTok Yaris - Kurulum
cd /d "%~dp0"
echo ============================================
echo   TikTok Yaris kurulumu
echo ============================================
echo.
where node >nul 2>nul
if %errorlevel%==0 (
  echo [OK] Node.js zaten kurulu.
) else (
  echo Node.js kuruluyor, birkac dakika surebilir...
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  if errorlevel 1 (
    echo.
    echo [HATA] Node.js otomatik kurulamadi.
    echo https://nodejs.org adresinden "LTS" surumunu indirip kur, sonra bu dosyayi tekrar calistir.
    pause
    exit /b 1
  )
)
echo.
echo Masaustune kisayol olusturuluyor...
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\TikTok Yaris.lnk'); $s.TargetPath='%~dp0TikTok Yaris.exe'; $s.WorkingDirectory='%~dp0'; $s.Save()"
echo.
echo [OK] Kurulum bitti. Masaustundeki "TikTok Yaris" kisayoluyla baslatabilirsin.
echo Simdi oyun baslatiliyor...
echo.
set "PATH=%PATH%;%ProgramFiles%
odejs"
start "" "%~dp0TikTok Yaris.exe"
timeout /t 3 >nul
