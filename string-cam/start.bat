@echo off
cd /d "%~dp0"
where py >nul 2>nul && (py serve.py & goto :eof)
where python >nul 2>nul && (python serve.py & goto :eof)
where npx >nul 2>nul && (start "" /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:5173" & npx --yes serve -l 5173 . & goto :eof)
echo ito needs Python 3 or Node.js to run locally.
pause
