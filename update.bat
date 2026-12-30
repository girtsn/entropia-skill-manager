@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || (
  echo Cannot open the application folder.
  pause
  exit /b 1
)
echo Updating Entropia Skill Manager
if not exist ".git" (
  echo Run update.bat in a Git checkout. An extracted ZIP has no Git history.
  goto :failed
)
where.exe git >nul 2>nul || (
  echo Git for Windows is required. Install Git and reopen this window.
  goto :failed
)
where.exe node >nul 2>nul || (
  echo Install Node.js 22 or later with npm.
  goto :failed
)
where.exe npm.cmd >nul 2>nul || (
  echo npm.cmd is missing. Reinstall Node.js with npm enabled.
  goto :failed
)
node -e "if (Number(process.versions.node.split('.')[0]) < 22) { console.error('Node.js 22 or later is required.'); process.exit(1); }"
if errorlevel 1 goto :failed
node -e "const port=Number(process.env.PORT || 3000); const s=require('node:net').createServer(); s.once('error',e=>{console.error('Cannot use port '+port+' ('+e.code+'). Close the running app and retry.');process.exitCode=1}); s.listen(port,'127.0.0.1',()=>s.close());"
if errorlevel 1 goto :failed

rem CMD reads this entire block before Git can replace the running batch file.
(
  echo [1/5] Pulling the latest changes...
  git pull --ff-only
  if errorlevel 1 (
    echo Git pull failed. Check the message above before retrying.
    goto :failed
  )

  echo [2/5] Installing dependencies...
  call npm.cmd install --no-audit --no-fund
  if errorlevel 1 (
    echo Dependency installation failed.
    goto :failed
  )

  echo [3/5] Checking local reference data...
  set "needData="
  for %%F in (skills professions health-rates) do if not exist "data\%%F.json" set "needData=1"
  if defined needData (
    call npm.cmd run setup-data
    if errorlevel 1 (
      echo Reference setup failed. See the offline setup instructions in README.md.
      goto :failed
    )
  )

  echo [4/5] Running tests...
  call npm.cmd test
  if errorlevel 1 (
    echo Tests failed. The application will stay closed.
    goto :failed
  )

  echo [5/5] Starting Entropia Skill Manager...
  call ".\start.bat"
  if errorlevel 1 goto :failed
  popd
  exit /b 0
)

:failed
popd
echo Update stopped. No further steps will run.
pause
exit /b 1
