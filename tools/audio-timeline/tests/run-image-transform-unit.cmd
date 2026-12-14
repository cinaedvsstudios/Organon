@echo off
setlocal
cd /d "%~dp0.."
where node.exe >nul 2>nul
if errorlevel 1 (
  echo BLOCKED: existing Node executable is unavailable in the approved isolated environment. No installation attempted.
  exit /b 2
)
node --version
node --test tests\visual-clip-adjustments.test.mjs
exit /b %errorlevel%
