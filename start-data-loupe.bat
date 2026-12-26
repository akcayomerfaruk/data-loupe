@echo off
rem Turkce harfler eski konsol kod sayfasinda bozuldugu icin metinler ASCII yazilir.
title Data Loupe
cd /d "%~dp0frontend" || goto :error

rem Uygulama zaten aciksa ikinci sunucu baslatilmaz, yalnizca sayfa acilir.
curl.exe -s --max-time 3 http://localhost:5173 2>nul | findstr /c:"<title>Data Loupe" >nul
if not errorlevel 1 (
  start "" http://localhost:5173
  exit /b 0
)

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden 24 veya ustunu kurun.
  goto :error
)

if not exist node_modules (
  echo Ilk acilis: paketler kuruluyor...
  call npm ci || goto :error
)

echo Data Loupe aciliyor. Kapatmak icin bu pencereyi kapatin.
rem Kayitlar adrese bagli: baska porta gecilirse veri setleri kaybolmus gibi gorunur.
call npm run dev -- --port 5173 --strictPort --open || goto :error
exit /b 0

:error
echo.
echo Data Loupe baslatilamadi. "Port 5173 is already in use" yaziyorsa
echo bu portu baska bir program kullaniyor, once onu kapatin.
pause
exit /b 1
