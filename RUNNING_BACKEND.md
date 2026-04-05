# Running the AI Prompt Guardian Backend Server

This document explains how to set up and run the backend server for persistent PII detection history storage.

## Prerequisites

1. Node.js (version 14 or higher) installed on your system
2. npm (comes with Node.js) or yarn package manager
3. A Supabase account and project

## Quick Start

### Windows Users
Double-click the `init-and-run-backend.bat` file to automatically:
- Install all required dependencies
- Create the necessary configuration files
- Start the backend server

### Mac/Linux Users
Run the `init-and-run-backend.sh` script:
```bash
chmod +x init-and-run-backend.sh
./init-and-run-backend.sh
```

## Manual Setup

If you prefer to set up the backend manually:

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file with the following content:
   ```
   # Supabase Configuration
   SUPABASE_URL=https://txykyehcezcpkvhyhyql.supabase.co
   SUPABASE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4eWt5ZWhjZXpjcGt2aHloeXFsIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NTg5MjkxMiwiZXhwIjoyMDgxNDY4OTEyfQ.mFdOnjUg-ZezwWmSta44BKFeA3Bo_btrrQp9v6u5-aI

   # Server Configuration
   PORT=3000

   # CORS Configuration
   ALLOWED_ORIGINS=http://localhost:3000,chrome-extension://*
   ```

4. Set up Supabase database tables:
   - Log in to your Supabase dashboard
   - Go to the SQL Editor
   - Copy and paste the contents of `create_supabase_tables.sql`
   - Run the script to create all necessary tables

5. Start the server:
   ```bash
   npm start
   ```
   
   Or for development with auto-reload:
   ```bash
   npm run dev
   ```

## Testing the Backend

To verify the backend server is working correctly:

1. Make sure the server is running on port 3000
2. Run the test script from the project root:
   ```bash
   npm test
   ```
   
   Or directly:
   ```bash
   node test-backend.js
   ```

## API Endpoints

The backend server exposes the following REST API endpoints:

### Health Check
- `GET /health` - Check if the server is running and connected to Supabase

### PII Events
- `GET /api/pii-events` - Get all PII events
- `POST /api/pii-events` - Create a new PII event
- `GET /api/pii-events/:id` - Get a specific PII event by ID
- `DELETE /api/pii-events/:id` - Delete a PII event by ID

### Document Processing
- `GET /api/documents` - Get all document processing records
- `POST /api/documents` - Create a new document processing record
- `GET /api/documents/:id` - Get a specific document record by ID
- `DELETE /api/documents/:id` - Delete a document record by ID

### Statistics
- `GET /api/stats` - Get statistics about PII events and document processing

## Integration with Chrome Extension

The Chrome extension automatically communicates with the backend server to:
- Store PII detection events
- Store document processing records
- Retrieve historical data for the dashboard

The extension expects the backend server to be running on `http://localhost:3000`.

## Troubleshooting

### Common Issues

1. **Port already in use**: If port 3000 is already being used, change the PORT value in the `.env` file.

2. **Connection refused**: Make sure the backend server is running before using the Chrome extension.

3. **CORS errors**: Ensure the Chrome extension ID is included in the ALLOWED_ORIGINS in the `.env` file.

4. **Supabase connection issues**: 
   - Verify the SUPABASE_URL and SUPABASE_KEY values in the `.env` file
   - Make sure you're using the service_role key, not the anon key
   - Ensure all required tables exist in your Supabase database

5. **Table not found errors**: 
   - Run the SQL script in `create_supabase_tables.sql` to create missing tables
   - Check that your Supabase project is not paused or exceeded its limits

### Logs

The backend server outputs logs to the console for monitoring:
- Server startup messages
- API request logs
- Error messages
- Supabase operation results

Check these logs if you encounter any issues with the backend server.