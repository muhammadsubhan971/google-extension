@echo off
REM init-and-run-backend.bat - Script to initialize and run the backend server

echo Initializing and starting AI Prompt Guardian backend server...

REM Check if Node.js is installed
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Error: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

REM Check if we're in the correct directory
if not exist "backend" (
    echo Error: Backend directory not found
    echo Please run this script from the project root directory
    pause
    exit /b 1
)

REM Navigate to backend directory
cd backend

REM Check if node_modules exists, if not install dependencies
if not exist "node_modules" (
    echo Installing backend dependencies...
    npm install
    if %errorlevel% neq 0 (
        echo Error installing backend dependencies
        cd ..
        pause
        exit /b 1
    )
    echo Backend dependencies installed successfully
) else (
    echo Backend dependencies already installed
)

REM Check if .env file exists, if not create it
if not exist ".env" (
    echo Creating .env file with default configuration...
    echo # Supabase Configuration> .env
    echo SUPABASE_URL=https://txykyehcezcpkvhyhyql.supabase.co>> .env
    echo SUPABASE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4eWt5ZWhjZXpjcGt2aHloeXFsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU4OTI5MTIsImV4cCI6MjA4MTQ2ODkxMn0.mPLQcAFKdLn2nG7XC9n1JTotNPalvWb-U3Yt1d1L54c>> .env
    echo.>> .env
    echo # Server Configuration>> .env
    echo PORT=3000>> .env
    echo.>> .env
    echo # CORS Configuration>> .env
    echo ALLOWED_ORIGINS=http://localhost:3000,chrome-extension://*>> .env
    echo .env file created successfully
) else (
    echo .env file already exists
)

echo.
echo Starting backend server...
echo The server will run on http://localhost:3000
echo Press Ctrl+C to stop the server
echo.

npm start

cd ..