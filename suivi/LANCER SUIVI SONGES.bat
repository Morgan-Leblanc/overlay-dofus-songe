@echo off
chcp 65001 >nul
title Suivi Songes Infinis
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0songes-auto.ps1" %*
echo.
pause
