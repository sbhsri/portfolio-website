@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)
echo Starting Shubhansh Srivastava Portfolio ^& Admin Panel...
echo Public Site: http://127.0.0.1:5050/
echo Admin Panel: http://127.0.0.1:5050/admin
node server.js
