// init-backend.js - Script to initialize the backend server
const fs = require('fs');
const path = require('path');

// Check if we're in the correct directory
const backendDir = path.join(__dirname, 'backend');
if (!fs.existsSync(backendDir)) {
    console.error('Error: Backend directory not found. Please run this script from the project root directory.');
    process.exit(1);
}

// Change to backend directory
process.chdir(backendDir);

// Check if node_modules exists
const nodeModulesDir = path.join(backendDir, 'node_modules');
if (!fs.existsSync(nodeModulesDir)) {
    console.log('Installing backend dependencies...');
    const { execSync } = require('child_process');
    
    try {
        execSync('npm install', { stdio: 'inherit' });
        console.log('Backend dependencies installed successfully.');
    } catch (error) {
        console.error('Error installing backend dependencies:', error.message);
        process.exit(1);
    }
} else {
    console.log('Backend dependencies already installed.');
}

// Check if .env file exists
const envFile = path.join(backendDir, '.env');
if (!fs.existsSync(envFile)) {
    console.log('Creating .env file with default configuration...');
    
    const defaultEnvContent = `# Supabase Configuration
SUPABASE_URL=https://txykyehcezcpkvhyhyql.supabase.co
SUPABASE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4eWt5ZWhjZXpjcGt2aHloeXFsIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NTg5MjkxMiwiZXhwIjoyMDgxNDY4OTEyfQ.mFdOnjUg-ZezwWmSta44BKFeA3Bo_btrrQp9v6u5-aI

# Server Configuration
PORT=3000

# CORS Configuration
ALLOWED_ORIGINS=http://localhost:3000,chrome-extension://*

# Google Gemini Configuration
GEMINI_API_KEY=your_gemini_api_key_here
`;

    fs.writeFileSync(envFile, defaultEnvContent);
    console.log('.env file created successfully.');
} else {
    console.log('.env file already exists.');
}

console.log('\nBackend initialization complete!');
console.log('\nTo start the backend server:');
console.log('1. Navigate to the backend directory: cd backend');
console.log('2. Start the server: npm start');
console.log('   Or for development: npm run dev');