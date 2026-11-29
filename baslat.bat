@echo off
chcp 65001 >nul
title TikTok Yaris Sunucusu
cd /d "%~dp0"
echo Yaris sunucusu baslatiliyor... Bu pencereyi yayin boyunca KAPATMA.
start "" "http://localhost:7778/panel.html"
node server.js
:dongu
if %errorlevel%==3 (echo Guncellendi, sunucu yeniden baslatiliyor... & node server.js & goto dongu)
echo.
echo Sunucu durdu. Kapatmak icin bir tusa bas.
pause >nul
