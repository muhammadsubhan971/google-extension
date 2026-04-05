# Installation Guide

## Prerequisites

- Google Chrome browser
- Developer mode enabled in Chrome extensions

## Installation Steps

1. Download or clone this repository to your local machine
2. Open Google Chrome
3. Navigate to `chrome://extensions`
4. Enable "Developer mode" by toggling the switch in the top right corner
5. Click the "Load unpacked" button
6. Select the directory where you downloaded/cloned this repository
7. The AI Prompt Guardian extension should now appear in your extensions list

## Verification

To verify the extension is working:

1. Navigate to any supported AI platform (ChatGPT, Claude, Gemini, Perplexity)
2. Try entering text with PII (email, phone number, etc.) in the input field
3. You should see a warning notification appear in the top right corner of the page

## Configuration

Click the extension icon in your Chrome toolbar to open the popup menu where you can:

- Enable/disable PII detection
- Enable/disable prompt blocking
- Set your API key (for future advanced features)

## Troubleshooting

If the extension is not working:

1. Ensure the extension is enabled in `chrome://extensions`
2. Check the console for any error messages (Ctrl+Shift+J)
3. Reload the extension by clicking the refresh icon in `chrome://extensions`
4. Restart Chrome if necessary

## Supported Platforms

The extension currently supports:

- [ChatGPT](https://chat.openai.com)
- [Claude](https://claude.ai)
- [Gemini](https://gemini.google.com)
- [Perplexity](https://www.perplexity.ai)