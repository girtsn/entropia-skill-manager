@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 or newer first. & pause & exit /b 1)
if not exist node_modules (echo Run npm install first. & pause & exit /b 1)
if not exist data\skills.json (echo Run npm run setup-data first. & pause & exit /b 1)
start "Entropia Skill Manager" cmd /k npm start
start "" http://localhost:3000
