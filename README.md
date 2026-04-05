# AI Prompt Guardian

A Chrome extension that prevents accidental PII (Personally Identifiable Information) exposure in AI prompts.

## Features

- Detects sensitive information in text inputs on popular AI platforms
- Provides real-time warnings when PII is detected
- Option to block prompts containing PII
- Document Wizard for safe processing of PDF, DOCX, and XLSX files
- Persistent history storage using Supabase
- Supports major AI platforms:
  - ChatGPT
  - Claude
  - Gemini
  - Perplexity

## Installation

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions`
3. Enable "Developer mode" in the top right corner
4. Click "Load unpacked" and select the extension directory

## How It Works

The extension monitors text inputs on supported AI platforms and uses regex patterns to detect common types of PII:
- Email addresses
- Phone numbers
- Social Security Numbers
- Credit card numbers
- IP addresses

When PII is detected, a warning is displayed allowing the user to:
- Edit their prompt
- Send anyway (if blocking is disabled)

For document processing, the extension includes a Document Wizard that can:
- Extract text from PDF, DOCX, and XLSX files
- Automatically detect and mask PII in documents
- Provide safe versions of documents for AI processing

## Configuration

The extension can be configured through the popup menu:
- Enable/disable PII detection
- Enable/disable prompt blocking
- Set API key for advanced features

## Privacy

All processing happens locally in the browser. No data is sent to external servers by default.

However, if you enable the backend server for persistent history storage:
- PII detection events are stored in Supabase
- Document processing records are stored in Supabase
- All data is encrypted in transit and at rest

## Supported Platforms

- [ChatGPT](https://chat.openai.com)
- [Claude](https://claude.ai)
- [Gemini](https://gemini.google.com)
- [Perplexity](https://www.perplexity.ai)

## Backend Server Setup

To enable persistent history storage across browser sessions:

1. Install Node.js (version 14 or higher)
2. Navigate to the backend directory: `cd backend`
3. Install dependencies: `npm install`
4. Start the server: `npm start`
   Or for development: `npm run dev`

The backend server will run on port 3000 by default and will automatically sync PII detection history with Supabase.

## Development

To load the extension in development mode:

1. Clone this repository
2. Open Chrome and go to `chrome://extensions`
3. Enable Developer Mode
4. Click "Load Unpacked" and select this directory

## License

MIT