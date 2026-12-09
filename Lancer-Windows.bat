@echo off
cd /d "%~dp0"
echo Ouvre http://127.0.0.1:8000/ dans ton navigateur.
echo Garde cette fenetre ouverte pendant l'utilisation.
where py >nul 2>nul
if %errorlevel% equ 0 (
  py -m http.server 8000 --bind 127.0.0.1
) else (
  python -m http.server 8000 --bind 127.0.0.1
)
pause
