@echo off
cd /d "%~dp0"
title IndoHR QC Workspace (jangan ditutup selama dipakai)
echo.
echo  IndoHR QC Workspace
echo  Biarkan jendela hitam ini TERBUKA selama kamu bekerja.
echo  Menutup jendela ini = aplikasi berhenti.
echo.
if not exist node_modules (
  echo  Pertama kali: menginstal pustaka, tunggu 1-3 menit...
  call npm.cmd install
)
echo  Membuka aplikasi di browser...
call npm.cmd run dev -- --open
pause
