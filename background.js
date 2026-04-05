// Background service worker for AI Prompt Guardian
console.log('AI Prompt Guardian background service worker loaded');

// Store detected PII events
let piiEvents = [];

// Store document processing data
let documentProcessingData = [];

// Backend server configuration
const BACKEND_URL = 'http://localhost:3000';

// Polyfill for fetch in service worker context if needed
function fetchWithFallback(url, options = {}) {
  // Check if URL is valid
  try {
    new URL(url);
  } catch (urlError) {
    console.error('Invalid URL provided to fetchWithFallback:', url);
    return Promise.reject(new Error(`Invalid URL: ${url}`));
  }
  
  // Try native fetch first
  if (typeof fetch !== 'undefined') {
    return fetch(url, options);
  }
  
  // If fetch is not available, log error and return a rejected promise with more details
  console.error('Fetch API is not available in this context');
  return Promise.reject(new Error('Fetch API not available in service worker context'));
}

// Check if extension context is still valid
function isExtensionContextValid() {
  try {
    return typeof chrome !== 'undefined' && chrome.runtime && !chrome.runtime.lastError;
  } catch (e) {
    return false;
  }
}

// Function to create a hash of PII data for comparison
function hashPIIData(piiData) {
  if (!piiData || piiData.length === 0) return '';
  
  // Sort and stringify the PII data for consistent hashing
  const sortedData = piiData.map(item => ({
    type: item.type,
    matches: [...new Set(item.matches)].sort()
  })).sort((a, b) => a.type.localeCompare(b.type));
  
  return JSON.stringify(sortedData);
}

// Function to check if this is a duplicate event
function isDuplicateEvent(newEvent) {
  // If no previous events, not a duplicate
  if (piiEvents.length === 0) {
    return false;
  }
  
  // Create hash of new event's PII data
  const newEventHash = hashPIIData(newEvent.piiData);
  
  // Check against recent events (last 5 events)
  const recentEvents = piiEvents.slice(-5);
  for (const event of recentEvents) {
    const existingEventHash = hashPIIData(event.piiData);
    
    // If same PII data and same URL and within 2 seconds, consider it a duplicate
    if (newEventHash === existingEventHash && 
        newEvent.url === event.url && 
        Math.abs(new Date(newEvent.timestamp) - new Date(event.timestamp)) < 2000) {
      return true;
    }
  }
  
  return false;
}

// Send PII event to backend server
async function sendPIIEventToBackend(event) {
  try {
    const response = await fetchWithFallback(`${BACKEND_URL}/api/pii-events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(event)
    });
    
    if (!response.ok) {
      console.error('Failed to send PII event to backend:', response.status, response.statusText);
      
      // Try to get error details from response
      let errorDetails = '';
      try {
        const errorResponse = await response.json();
        errorDetails = JSON.stringify(errorResponse, null, 2);
      } catch (parseError) {
        errorDetails = 'Unable to parse error response';
      }
      
      console.error('Error details:', errorDetails);
      return false;
    }
    
    const result = await response.json();
    console.log('Successfully sent PII event to backend:', result);
    return true;
  } catch (error) {
    console.error('Error sending PII event to backend:', error);
    // Log more details about the error
    console.error('Error name:', error.name);
    console.error('Error message:', error.message);
    if (error.stack) {
      console.error('Error stack:', error.stack);
    }
    return false;
  }
}

// Global variable to track which documents have been sent to backend
const documentsSentToBackend = new Set();

// Periodically clear the documentsSentToBackend set to prevent memory leaks
setInterval(() => {
  if (documentsSentToBackend.size > 100) {
    // Clear the set if it grows too large
    documentsSentToBackend.clear();
    console.log('Cleared documentsSentToBackend set to prevent memory leaks');
  }
}, 300000); // Every 5 minutes

// Send document data to backend server
async function sendDocumentDataToBackend(docData) {
  try {
    // Create a unique key for this document
    const docKey = `${docData.filename}-${docData.file_size}`;
    
    // Check if we've already sent this document to backend
    if (documentsSentToBackend.has(docKey)) {
      console.log('Document already sent to backend, skipping:', docKey);
      return true;
    }
    
    const response = await fetchWithFallback(`${BACKEND_URL}/api/documents`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(docData)
    });
    
    if (!response.ok) {
      console.error('Failed to send document data to backend:', response.status, response.statusText);
      
      // Try to get error details from response
      let errorDetails = '';
      try {
        const errorResponse = await response.json();
        errorDetails = JSON.stringify(errorResponse, null, 2);
      } catch (parseError) {
        errorDetails = 'Unable to parse error response';
      }
      
      console.error('Error details:', errorDetails);
      return false;
    }
    
    const result = await response.json();
    console.log('Successfully sent document data to backend:', result);
    
    // Mark this document as sent to backend
    documentsSentToBackend.add(docKey);
    
    return true;
  } catch (error) {
    console.error('Error sending document data to backend:', error);
    // Log more details about the error
    console.error('Error name:', error.name);
    console.error('Error message:', error.message);
    if (error.stack) {
      console.error('Error stack:', error.stack);
    }
    return false;
  }
}

// Listen for messages from content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Check if extension context is still valid
  if (!isExtensionContextValid()) {
    console.warn('Extension context invalidated, ignoring message');
    return;
  }
  
  console.log('Received message:', request);
  
  if (request.action === "piiDetected") {
    // Create the PII event
    const event = {
      id: Date.now(),
      timestamp: new Date().toISOString(),
      url: sender.tab ? sender.tab.url : 'unknown',
      piiData: request.piiData,
      prompt: request.prompt
    };
    
    // Check if this is a duplicate event
    if (isDuplicateEvent(event)) {
      console.log('Skipping duplicate PII event:', event);
      sendResponse({ status: "duplicate_skipped" });
      return;
    }
    
    piiEvents.push(event);
    
    // Keep only the last 100 events to prevent storage bloat
    if (piiEvents.length > 100) {
      piiEvents.shift();
    }
    
    console.log('PII detected and stored:', event);
    console.log('Current PII events count:', piiEvents.length);
    
    // Send to backend server
    sendPIIEventToBackend(event);
    
    // Send response back
    sendResponse({ status: "logged" });
  } else if (request.action === "getPIIEvents") {
    // Return stored PII events
    console.log('Sending PII events:', piiEvents);
    sendResponse({ events: piiEvents });
  } else if (request.action === "documentProcessed") {
    console.log('Document processed request received:', request);
    
    // Only store documents that have PII detected
    if (request.piiDetected) {
      // Create a unique key for this document
      const docKey = `${request.filename}-${request.fileSize}`;
      
      // Check if this document has already been processed recently (within last 2 seconds)
      // Reduced from 5 seconds to 2 seconds to avoid false positives
      const existingDocIndex = documentProcessingData.findIndex(doc => {
        const docExists = doc.filename === request.filename && doc.file_size === request.fileSize;
        if (docExists) {
          const timeDiff = Date.now() - new Date(doc.processing_timestamp).getTime();
          // If it's been less than 2 seconds, consider it a duplicate
          return timeDiff < 2000;
        }
        return false;
      });
      
      let docData;
      
      // If document already exists and was processed recently, update it instead of adding a new entry
      if (existingDocIndex !== -1) {
        // Update existing document data
        documentProcessingData[existingDocIndex] = {
          ...documentProcessingData[existingDocIndex],
          processing_timestamp: new Date().toISOString(),
          pii_detected: request.piiDetected,
          pii_types: request.piiTypes,
          masked_content: request.maskedContent
        };
        
        docData = documentProcessingData[existingDocIndex];
        console.log('Updated existing document processing data:', docData);
      } else {
        // Remove any old entries with the same filename and file size
        const oldEntries = documentProcessingData.filter(doc => 
          doc.filename === request.filename && doc.file_size === request.fileSize
        );
        
        // Remove old entries
        oldEntries.forEach(oldDoc => {
          const index = documentProcessingData.indexOf(oldDoc);
          if (index !== -1) {
            documentProcessingData.splice(index, 1);
          }
        });
        
        // Store new document processing data
        docData = {
          id: Date.now(),
          filename: request.filename,
          file_size: request.fileSize,
          processing_timestamp: new Date().toISOString(),
          pii_detected: request.piiDetected,
          pii_types: request.piiTypes,
          masked_content: request.maskedContent,
          original_content: request.originalContent || '' // Store original content for chat
        };
              
        documentProcessingData.push(docData);
        
        // Keep only the last 50 documents to prevent storage bloat
        if (documentProcessingData.length > 50) {
          documentProcessingData.shift();
        }
        
        console.log('Document processed and stored:', docData);
      }
      
      // Send to backend server (the function will check if it's already been sent)
      sendDocumentDataToBackend(docData);
      
      console.log('Current document processing data count:', documentProcessingData.length);
    } else {
      console.log('No PII detected in document, not storing:', request.filename);
    }
    
    // Send response back
    sendResponse({ status: "logged" });
  } else if (request.action === "getDocumentProcessingData") {
    // Return stored document processing data
    console.log('Sending document processing data:', documentProcessingData);
    sendResponse({ documents: documentProcessingData });
  }
  
  // Return true to indicate async response
  return true;
});

// Listen for extension installation
chrome.runtime.onInstalled.addListener(() => {
  // Check if extension context is still valid
  if (!isExtensionContextValid()) {
    console.warn('Extension context invalidated, ignoring installation');
    return;
  }
  
  console.log('AI Prompt Guardian installed');
  
  // Set default settings
  chrome.storage.sync.set({
    piiDetectionEnabled: true,
    piiBlockingEnabled: false,
    detectedPlatforms: []
  }, () => {
    if (chrome.runtime.lastError) {
      console.warn('Failed to set default settings:', chrome.runtime.lastError);
    } else {
      console.log('Default settings saved');
    }
  });
});

// Listen for tab updates to track which platforms are being used
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // Check if extension context is still valid
  if (!isExtensionContextValid()) {
    console.warn('Extension context invalidated, ignoring tab update');
    return;
  }
  
  if (changeInfo.status === 'complete' && tab.url) {
    const supportedPlatforms = [
      'https://chat.openai.com',
      'https://chatgpt.com',
      'https://claude.ai',
      'https://gemini.google.com',
      'https://www.perplexity.ai'
    ];
    
    const platform = supportedPlatforms.find(platform => tab.url.startsWith(platform));
    
    if (platform) {
      // Update detected platforms in storage
      chrome.storage.sync.get(['detectedPlatforms'], (result) => {
        if (chrome.runtime.lastError) {
          console.warn('Failed to get detected platforms:', chrome.runtime.lastError);
          return;
        }
        
        let platforms = result.detectedPlatforms || [];
        
        if (!platforms.includes(platform)) {
          platforms.push(platform);
          chrome.storage.sync.set({ detectedPlatforms: platforms }, () => {
            if (chrome.runtime.lastError) {
              console.warn('Failed to set detected platforms:', chrome.runtime.lastError);
            } else {
              console.log('Detected platforms updated:', platforms);
            }
          });
        }
      });
    }
  }
});