# AI Prompt Guardian Backend Server

This is the backend server for the AI Prompt Guardian Chrome extension. It provides a REST API for storing and retrieving PII detection history in Supabase, ensuring data persistence across browser sessions.

## Prerequisites

- Node.js (version 14 or higher)
- npm (comes with Node.js)

## Installation

1. Navigate to the backend directory:
   ```
   cd backend
   ```

2. Install dependencies:
   ```
   npm install
   ```

## Running the Server

### Development Mode
```bash
npm run dev
```

This will start the server with nodemon, which automatically restarts the server when code changes are detected.

### Production Mode
```bash
npm start
```

This will start the server in production mode.

## Environment Variables

The server uses the following environment variables (defaults are provided in `.env`):

- `SUPABASE_URL`: The Supabase project URL
- `SUPABASE_KEY`: The Supabase anon key
- `PORT`: The port to run the server on (default: 3000)

## API Endpoints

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

The Chrome extension communicates with this backend server to persist PII detection history. The server acts as an intermediary between the extension and Supabase, ensuring data is properly stored and retrieved.

## Troubleshooting

1. **Server won't start**: Make sure Node.js is installed and the required ports are available
2. **Supabase connection issues**: Verify the Supabase URL and key in the `.env` file
3. **CORS errors**: Ensure the Chrome extension ID is included in the ALLOWED_ORIGINS

## Logs

The server outputs logs to the console for monitoring:
- Server startup messages
- API request logs
- Error messages
- Supabase operation results