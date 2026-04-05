// Dashboard JavaScript for AI Prompt Guardian

// Backend server configuration
const BACKEND_URL = 'http://localhost:3000';

// Polyfill for fetch if needed
function fetchWithFallback(url, options = {}) {
  // Check if we're in a browser environment
  if (typeof window === 'undefined') {
    console.error('Window object not available, cannot make fetch request');
    return Promise.reject(new Error('Window object not available'));
  }
  
  // Check if fetch is available
  if (typeof fetch === 'undefined') {
    console.error('Fetch API is not available in this browser');
    return Promise.reject(new Error('Fetch API not available'));
  }
  
  // Validate URL
  try {
    new URL(url);
  } catch (urlError) {
    console.error('Invalid URL provided:', url);
    return Promise.reject(new Error(`Invalid URL: ${url}`));
  }
  
  // Add timeout to prevent hanging requests
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout
  
  // Merge abort signal with options
  const fetchOptions = {
    ...options,
    signal: controller.signal
  };
  
  return fetch(url, fetchOptions)
    .then(response => {
      clearTimeout(timeoutId);
      return response;
    })
    .catch(error => {
      clearTimeout(timeoutId);
      // Re-throw the error
      throw error;
    });
}

// Global variables to store data
let currentPiiEvents = [];
let currentDocumentData = [];
let currentSettings = {};

// Initialize dashboard
async function initializeDashboard() {
    console.log('Initializing dashboard...');
    // Test backend connectivity first
    const isBackendReachable = await testBackendConnectivity();
    if (!isBackendReachable) {
        console.warn('Backend server is not reachable. Dashboard will use local data only.');
        showError('Backend server is not reachable. Data will not persist across sessions.');
    }
    
    // Load data and initialize UI
    await loadData();
    setupEventListeners();
    
    // Set up periodic data refresh
    setInterval(loadData, 10000); // Refresh every 10 seconds
    console.log('Dashboard initialized');
}

// Load data from backend server
async function loadData() {
    try {
        console.log('Loading dashboard data from backend...');
        
        // Load PII events from backend
        const piiEvents = await getPIIEvents();
        const backendPiiEvents = await getBackendPIIEvents();
        
        // Merge events, prioritizing backend data
        const mergedPiiEvents = mergePIIEvents(piiEvents, backendPiiEvents);
        currentPiiEvents = mergedPiiEvents;
        
        // Load settings from Chrome storage
        const settings = await getSettings();
        currentSettings = settings;
        
        // Load document processing data
        const documentData = await getDocumentProcessingData();
        const backendDocumentData = await getBackendDocumentData();
        
        // Merge document data
        const mergedDocumentData = mergeDocumentData(documentData, backendDocumentData);
        currentDocumentData = mergedDocumentData;
        
        // Update UI with loaded data
        updateStats(mergedPiiEvents, settings, mergedDocumentData);
        updateTables(mergedPiiEvents, mergedDocumentData);
        updatePolicyControls(settings);
        
        console.log('Dashboard data loaded successfully', {
            piiEvents: mergedPiiEvents,
            settings: settings,
            documentData: mergedDocumentData
        });
    } catch (error) {
        console.error('Error loading dashboard data:', error);
        showError('Failed to load dashboard data. Please try again.');
    }
}

// Merge PII events from background and backend
function mergePIIEvents(backgroundEvents, backendEvents) {
    console.log('Merging PII events:', { backgroundEvents, backendEvents });
    
    // Combine both arrays
    const allEvents = [...backgroundEvents, ...backendEvents];
    
    // Remove duplicates based on a more robust comparison
    const uniqueEvents = [];
    const seenEvents = new Map(); // Use Map to store event keys and their best versions
    
    allEvents.forEach((event) => {
        // Create a unique key based on URL, and PII data content (ignoring timestamp for deduplication)
        const eventKey = `${event.url}-${JSON.stringify(event.piiData)}`;
        
        // Get timestamp
        const eventTime = event.timestamp ? new Date(event.timestamp).getTime() : 0;
        
        if (!seenEvents.has(eventKey)) {
            // First time seeing this event
            seenEvents.set(eventKey, {
                data: event,
                timestamp: eventTime
            });
        } else {
            // We've seen this event before, keep the one with better data
            const existingEntry = seenEvents.get(eventKey);
            
            // If new event has a valid timestamp and the existing one doesn't, or if new one is more recent
            if ((eventTime > 0 && existingEntry.timestamp === 0) || (eventTime > existingEntry.timestamp)) {
                seenEvents.set(eventKey, {
                    data: event,
                    timestamp: eventTime
                });
            }
        }
    });
    
    // Extract the best versions of each event
    seenEvents.forEach(entry => {
        uniqueEvents.push(entry.data);
    });
    
    console.log('Merged PII events:', uniqueEvents);
    
    // Sort by timestamp (newest first)
    return uniqueEvents.sort((a, b) => {
        const timeA = new Date(a.timestamp || 0).getTime();
        const timeB = new Date(b.timestamp || 0).getTime();
        return timeB - timeA;
    });
}

// Merge document data from background and backend
function mergeDocumentData(backgroundData, backendData) {
    console.log('Merging document data:', { 
        backgroundData: backgroundData.length, 
        backendData: backendData.length,
        backgroundSample: backgroundData.slice(0, 2),
        backendSample: backendData.slice(0, 2)
    });
    
    // Create a map to track documents by filename and file_size
    const documentMap = new Map();
    
    // Process background data first
    backgroundData.forEach(doc => {
        const docKey = `${doc.filename}-${doc.file_size}`;
        
        // If this document key doesn't exist yet, add the background version
        if (!documentMap.has(docKey)) {
            documentMap.set(docKey, {
                data: doc,
                source: 'background'
            });
        }
    });
    
    // Process backend data, potentially overwriting background data
    backendData.forEach(doc => {
        const docKey = `${doc.filename}-${doc.file_size}`;
        
        // If we already have this document from background, check if we should replace it
        if (documentMap.has(docKey)) {
            const existing = documentMap.get(docKey);
            
            // Prefer backend data as it's more authoritative
            // Or if timestamps are different, prefer the more recent one
            const existingTime = new Date(existing.data.processing_timestamp || existing.data.timestamp || 0).getTime();
            const newTime = new Date(doc.processing_timestamp || doc.timestamp || 0).getTime();
            
            if (newTime >= existingTime) {
                documentMap.set(docKey, {
                    data: doc,
                    source: 'backend'
                });
            }
        } else {
            // Document only exists in backend, add it
            documentMap.set(docKey, {
                data: doc,
                source: 'backend'
            });
        }
    });
    
    // Extract the unique documents
    const uniqueData = Array.from(documentMap.values()).map(item => item.data);
    
    console.log('Merged document data:', uniqueData.length, uniqueData);
    
    // Sort by processing timestamp (newest first)
    return uniqueData.sort((a, b) => {
        const timeA = new Date(a.processing_timestamp || a.timestamp || 0).getTime();
        const timeB = new Date(b.processing_timestamp || b.timestamp || 0).getTime();
        return timeB - timeA;
    });
}

// Get PII events from background script
function getPIIEvents() {
    return new Promise((resolve, reject) => {
        if (chrome && chrome.runtime) {
            chrome.runtime.sendMessage({ action: "getPIIEvents" }, (response) => {
                if (chrome.runtime.lastError) {
                    console.warn('Failed to get PII events from background:', chrome.runtime.lastError);
                    resolve([]); // Resolve with empty array instead of rejecting
                } else {
                    console.log('Received PII events from background:', response);
                    resolve(response.events || []);
                }
            });
        } else {
            // Fallback for testing
            resolve([]);
        }
    });
}

// Get document processing data from background script
function getDocumentProcessingData() {
    return new Promise((resolve, reject) => {
        if (chrome && chrome.runtime) {
            chrome.runtime.sendMessage({ action: "getDocumentProcessingData" }, (response) => {
                if (chrome.runtime.lastError) {
                    console.warn('Failed to get document processing data from background:', chrome.runtime.lastError);
                    resolve([]); // Resolve with empty array instead of rejecting
                } else {
                    console.log('Received document processing data from background:', response);
                    resolve(response.documents || []);
                }
            });
        } else {
            // Fallback for testing
            resolve([]);
        }
    });
}

// Get settings from Chrome storage
function getSettings() {
    return new Promise((resolve, reject) => {
        if (chrome && chrome.storage) {
            chrome.storage.sync.get([
                'piiDetectionEnabled', 
                'piiBlockingEnabled',
                'detectedPlatforms'
            ], (result) => {
                if (chrome.runtime.lastError) {
                    console.warn('Failed to get settings:', chrome.runtime.lastError);
                    resolve({}); // Resolve with empty object instead of rejecting
                } else {
                    console.log('Received settings:', result);
                    resolve(result);
                }
            });
        } else {
            // Fallback for testing
            resolve({
                piiDetectionEnabled: true,
                piiBlockingEnabled: false,
                detectedPlatforms: []
            });
        }
    });
}

// Get PII events from backend server
async function getBackendPIIEvents() {
  try {
    console.log('Fetching PII events from backend...');
    const response = await fetchWithFallback(`${BACKEND_URL}/api/pii-events`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const result = await response.json();
    console.log('Fetched PII events from backend:', result);
    return result.data || [];
  } catch (error) {
    console.error('Error fetching PII events from backend:', error);
    
    // Provide more specific error information
    if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
      console.error('This typically indicates:');
      console.error('- Backend server is not running');
      console.error('- Network connectivity issues');
      console.error('- CORS policy violations');
      console.error('- Firewall or proxy blocking requests');
    }
    
    return [];
  }
}

// Get document processing data from backend server
async function getBackendDocumentData() {
  try {
    console.log('Fetching document data from backend...');
    const response = await fetchWithFallback(`${BACKEND_URL}/api/documents`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const result = await response.json();
    console.log('Fetched document data from backend:', result);
    return result.data || [];
  } catch (error) {
    console.error('Error fetching document data from backend:', error);
    
    // Provide more specific error information
    if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
      console.error('This typically indicates:');
      console.error('- Backend server is not running');
      console.error('- Network connectivity issues');
      console.error('- CORS policy violations');
      console.error('- Firewall or proxy blocking requests');
    }
    
    // Return empty array instead of throwing to prevent breaking the UI
    return [];
  }
}

// Save PII event to backend server
async function savePIIEventToBackend(event) {
  try {
    const response = await fetchWithFallback(`${BACKEND_URL}/api/pii-events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(event)
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    console.log('Saved PII event to backend:', result);
    return true;
  } catch (error) {
    console.error('Error saving PII event to backend:', error);
    
    // Provide more specific error information
    if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
      console.error('This typically indicates:');
      console.error('- Backend server is not running');
      console.error('- Network connectivity issues');
      console.error('- CORS policy violations');
      console.error('- Firewall or proxy blocking requests');
    }
    
    return false;
  }
}

// Save document data to backend server
async function saveDocumentDataToBackend(docData) {
  try {
    const response = await fetchWithFallback(`${BACKEND_URL}/api/documents`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(docData)
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    console.log('Saved document data to backend:', result);
    return true;
  } catch (error) {
    console.error('Error saving document data to backend:', error);
    
    // Provide more specific error information
    if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
      console.error('This typically indicates:');
      console.error('- Backend server is not running');
      console.error('- Network connectivity issues');
      console.error('- CORS policy violations');
      console.error('- Firewall or proxy blocking requests');
    }
    
    return false;
  }
}

// Update statistics
function updateStats(piiEvents, settings, documentData) {
    console.log('Updating stats with:', { piiEvents, settings, documentData });
    
    // Scanned AI Requests
    const scannedRequests = piiEvents.length;
    document.getElementById('scannedRequests').textContent = scannedRequests;
    
    // Blocked Risky Prompts
    const blockedPrompts = piiEvents.filter(event => 
        settings.piiBlockingEnabled
    ).length;
    document.getElementById('blockedPrompts').textContent = blockedPrompts;
    
    // Processed Documents
    const processedDocuments = documentData.length;
    document.getElementById('processedDocuments').textContent = processedDocuments;
    
    console.log('Stats updated:', {
        scannedRequests,
        blockedPrompts,
        processedDocuments
    });
    
    // Active Users (simulate for now)
    document.getElementById('activeUsers').textContent = '1';
}

// Update tables
function updateTables(piiEvents, documentData) {
    console.log('Updating tables with:', { piiEvents, documentData });
    updateRequestsTable(piiEvents);
    updateDocumentsTable(documentData);
}

// Update requests table
function updateRequestsTable(piiEvents) {
    const tableBody = document.getElementById('requests-table-body');
    
    if (!tableBody) {
        console.warn('Requests table body not found');
        return;
    }
    
    if (!piiEvents || piiEvents.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="4" style="text-align: center;">No PII events detected yet</td></tr>';
        return;
    }
    
    // Sort events by timestamp (newest first)
    const sortedEvents = [...piiEvents].sort((a, b) => {
        const timeA = new Date(a.timestamp || 0).getTime();
        const timeB = new Date(b.timestamp || 0).getTime();
        return timeB - timeA;
    });
    
    // Take only the latest 20 events for display
    const recentEvents = sortedEvents.slice(0, 20);
    
    tableBody.innerHTML = recentEvents.map(event => {
        // Count unique PII instances for display
        let totalPIIInstances = 0;
        if (event.piiData && event.piiData.length > 0) {
            event.piiData.forEach(item => {
                if (item.matches) {
                    totalPIIInstances += item.matches.length;
                }
            });
        }
        
        const piiTypes = event.piiData && event.piiData.length > 0 
            ? event.piiData.map(item => `${item.type} (${item.matches ? item.matches.length : 0})`).join(', ') 
            : 'None detected';
        const platform = event.url ? (new URL(event.url).hostname || 'Unknown') : 'Unknown';
        const action = currentSettings.piiBlockingEnabled ? 'Blocked' : 'Detected';
        
        // Handle missing timestamps gracefully
        let timestampDisplay = 'Unknown';
        if (event.timestamp) {
            try {
                timestampDisplay = new Date(event.timestamp).toLocaleString();
            } catch (e) {
                timestampDisplay = 'Invalid Date';
            }
        }
        
        return `
            <tr>
                <td>${timestampDisplay}</td>
                <td>${platform}</td>
                <td>${piiTypes}</td>
                <td>${action}</td>
            </tr>
        `;
    }).join('');
}

// Update documents table
function updateDocumentsTable(documentData) {
    const tableBody = document.getElementById('documents-table-body');
    
    if (!tableBody) {
        console.warn('Documents table body not found');
        return;
    }
    
    if (!documentData || documentData.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="4" style="text-align: center;">No documents processed yet</td></tr>';
        return;
    }
    
    // Sort documents by processing timestamp (newest first)
    const sortedDocuments = [...documentData].sort((a, b) => {
        const timeA = new Date(a.processing_timestamp || a.timestamp || 0).getTime();
        const timeB = new Date(b.processing_timestamp || b.timestamp || 0).getTime();
        return timeB - timeA;
    });
    
    // Take only the latest 20 documents for display
    const recentDocuments = sortedDocuments.slice(0, 20);
    
    tableBody.innerHTML = recentDocuments.map(doc => {
        const piiTypes = doc.pii_types && doc.pii_types.length > 0 
            ? doc.pii_types.join(', ') 
            : 'None detected';
        const status = doc.pii_detected ? 'PII Detected & Masked' : 'No PII Found';
        
        // Handle missing timestamps gracefully
        let timestampDisplay = 'Unknown';
        const timestamp = doc.processing_timestamp || doc.timestamp;
        if (timestamp) {
            try {
                timestampDisplay = new Date(timestamp).toLocaleString();
            } catch (e) {
                timestampDisplay = 'Invalid Date';
            }
        }
        
        return `
            <tr>
                <td>${timestampDisplay}</td>
                <td>${doc.filename || 'Unknown'}</td>
                <td>${piiTypes}</td>
                <td>${status}</td>
            </tr>
        `;
    }).join('');
}

// Update policy controls
function updatePolicyControls(settings) {
    console.log('Updating policy controls with:', settings);
    
    const detectionToggle = document.getElementById('detection-toggle');
    const blockingToggle = document.getElementById('blocking-toggle');
    const documentProcessingToggle = document.getElementById('document-processing-toggle');
    
    if (detectionToggle) {
        detectionToggle.checked = settings.piiDetectionEnabled !== false;
    }
    
    if (blockingToggle) {
        blockingToggle.checked = settings.piiBlockingEnabled === true;
    }
    
    // Document processing is always enabled for now
    if (documentProcessingToggle) {
        documentProcessingToggle.checked = true;
    }
}

// Setup event listeners
function setupEventListeners() {
    // Tab switching
    document.querySelectorAll('.tab').forEach(tab => {
        console.log('Adding event listener to tab:', tab);
        tab.addEventListener('click', function() {
            console.log('Tab clicked:', this);
            // Remove active class from all tabs and tab contents
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(tc => tc.classList.remove('active'));
            
            // Add active class to clicked tab
            this.classList.add('active');
            
            // Show corresponding tab content
            const tabId = this.getAttribute('data-tab');
            console.log('Tab ID:', tabId);
            const tabContent = document.getElementById(`${tabId}-tab`);
            console.log('Tab content element:', tabContent);
            if (tabContent) {
                tabContent.classList.add('active');
            } else {
                console.error('Tab content not found for ID:', `${tabId}-tab`);
            }
        });
    });
    
    // Policy control toggles
    const detectionToggle = document.getElementById('detection-toggle');
    if (detectionToggle) {
        detectionToggle.addEventListener('change', function() {
            saveSetting('piiDetectionEnabled', this.checked);
        });
    }
    
    const blockingToggle = document.getElementById('blocking-toggle');
    if (blockingToggle) {
        blockingToggle.addEventListener('change', function() {
            saveSetting('piiBlockingEnabled', this.checked);
        });
    }
    
    const documentProcessingToggle = document.getElementById('document-processing-toggle');
    if (documentProcessingToggle) {
        documentProcessingToggle.addEventListener('change', function() {
            // For now, just revert the toggle as document processing is always enabled
            this.checked = true;
            showNotification('Document processing is always enabled in this version.');
        });
    }
    
    // Export PDF button
    const exportPdfBtn = document.getElementById('exportPdfBtn');
    if (exportPdfBtn) {
        exportPdfBtn.addEventListener('click', exportPdfReport);
    }
    
    // Add manual refresh button for testing
    const refreshBtn = document.createElement('button');
    refreshBtn.textContent = 'Refresh Data';
    refreshBtn.className = 'btn btn-primary';
    refreshBtn.style.marginLeft = '10px';
    refreshBtn.addEventListener('click', loadData);
    
    const controlsDiv = document.querySelector('.controls');
    if (controlsDiv) {
        controlsDiv.appendChild(refreshBtn);
    }
}

// Save setting to Chrome storage
function saveSetting(key, value) {
    if (chrome && chrome.storage) {
        const setting = {};
        setting[key] = value;
        
        chrome.storage.sync.set(setting, () => {
            if (chrome.runtime.lastError) {
                console.warn(`Failed to save ${key} setting:`, chrome.runtime.lastError);
                showError(`Failed to save ${key} setting.`);
            } else {
                showNotification(`${key} setting updated successfully.`);
                // Update current settings
                currentSettings[key] = value;
            }
        });
    }
}

// Export PDF report
async function exportPdfReport() {
    showNotification('Generating PDF report...');
    
    try {
        // Load fresh data for the report
        const piiEvents = await getPIIEvents();
        const backendPiiEvents = await getBackendPIIEvents();
        const mergedPiiEvents = mergePIIEvents(piiEvents, backendPiiEvents);
        
        const settings = await getSettings();
        
        const documentData = await getDocumentProcessingData();
        const backendDocumentData = await getBackendDocumentData();
        const mergedDocumentData = mergeDocumentData(documentData, backendDocumentData);
        
        // Create a detailed report
        const reportContent = generateReportContent(mergedPiiEvents, settings, mergedDocumentData);
        
        // Create and download the report
        const blob = new Blob([reportContent], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = `ai-prompt-guardian-report-${new Date().toISOString().split('T')[0]}.txt`;
        document.body.appendChild(a);
        a.click();
        
        // Clean up
        setTimeout(() => {
            if (a.parentNode) {
                a.parentNode.removeChild(a);
            }
            URL.revokeObjectURL(url);
        }, 100);
        
        showNotification('PDF report exported successfully!');
    } catch (error) {
        console.error('Error exporting PDF report:', error);
        showError('Failed to export PDF report. Please try again.');
    }
}

// Generate report content
function generateReportContent(piiEvents, settings, documentData) {
    const date = new Date().toLocaleDateString();
    const time = new Date().toLocaleTimeString();
    
    // Generate PII events section
    let eventsSection = "No PII events detected.\n";
    if (piiEvents && piiEvents.length > 0) {
        eventsSection = piiEvents.map(event => {
            let piiDetails = "None detected";
            if (event.piiData && event.piiData.length > 0) {
                piiDetails = event.piiData.map(item => 
                    `${item.type}: ${item.matches ? item.matches.length : 0} instances`
                ).join(', ');
            }
            return `- ${new Date(event.timestamp).toLocaleString()} | ${event.url ? new URL(event.url).hostname : 'Unknown'} | ${piiDetails}`;
        }).join('\n');
    }
    
    // Generate document processing section
    let documentsSection = "No documents processed.\n";
    if (documentData && documentData.length > 0) {
        documentsSection = documentData.map(doc => {
            const piiTypes = doc.pii_types && doc.pii_types.length > 0 
                ? doc.pii_types.join(', ')
                : 'None detected';
            return `- ${new Date(doc.processing_timestamp).toLocaleString()} | ${doc.filename || 'Unknown'} | ${piiTypes} | ${doc.pii_detected ? 'PII Detected & Masked' : 'No PII Found'}`;
        }).join('\n');
    }
    
    return `AI Prompt Guardian - Security Report
Generated on: ${date} at ${time}

SUMMARY STATISTICS
==================
- Scanned AI Requests: ${piiEvents ? piiEvents.length : 0}
- Blocked Risky Prompts: ${settings.piiBlockingEnabled ? (piiEvents ? piiEvents.length : 0) : 0}
- Processed Documents: ${documentData ? documentData.length : 0}
- Active Users: 1

DETECTED PII EVENTS
===================
${eventsSection}

PROCESSED DOCUMENTS
===================
${documentsSection}

SECURITY POLICY STATUS
======================
- PII Detection: ${settings.piiDetectionEnabled !== false ? 'ENABLED' : 'DISABLED'}
- Prompt Blocking: ${settings.piiBlockingEnabled === true ? 'ENABLED' : 'DISABLED'}
- Document Processing: ENABLED

NOTE: This is a text report. A full PDF report would include charts, detailed logs, and more comprehensive analytics.
`;
}

// Show notification
function showNotification(message) {
    // Remove any existing notifications
    const existingNotifications = document.querySelectorAll('.dashboard-notification');
    existingNotifications.forEach(el => el.remove());
    
    // Create a simple notification element
    const notification = document.createElement('div');
    notification.className = 'dashboard-notification';
    notification.style.position = 'fixed';
    notification.style.top = '20px';
    notification.style.right = '20px';
    notification.style.backgroundColor = '#43cea2';
    notification.style.color = 'white';
    notification.style.padding = '15px 20px';
    notification.style.borderRadius = '8px';
    notification.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
    notification.style.zIndex = '1000';
    notification.style.fontWeight = '600';
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Remove notification after 3 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
        }
    }, 3000);
}

// Show error message
function showError(message) {
    // Remove any existing notifications
    const existingNotifications = document.querySelectorAll('.dashboard-notification');
    existingNotifications.forEach(el => el.remove());
    
    // Create an error notification element
    const notification = document.createElement('div');
    notification.className = 'dashboard-notification';
    notification.style.position = 'fixed';
    notification.style.top = '20px';
    notification.style.right = '20px';
    notification.style.backgroundColor = '#ff6b6b';
    notification.style.color = 'white';
    notification.style.padding = '15px 20px';
    notification.style.borderRadius = '8px';
    notification.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
    notification.style.zIndex = '1000';
    notification.style.fontWeight = '600';
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Remove notification after 5 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
        }
    }, 5000);
}

// Test backend connectivity
async function testBackendConnectivity() {
  try {
    console.log('Testing backend connectivity...');
    const response = await fetchWithFallback(`${BACKEND_URL}/health`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const result = await response.json();
    console.log('Backend connectivity test result:', result);
    return result.status === 'ok';
  } catch (error) {
    console.error('Backend connectivity test failed:', error);
    return false;
  }
}

// Initialize dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    // The dashboard initialization
    console.log('Dashboard DOM loaded');
    
    // Log all tabs to verify they exist
    const tabs = document.querySelectorAll('.tab');
    console.log('Found tabs:', tabs);
    
    // Log tab contents to verify they exist
    const tabContents = document.querySelectorAll('.tab-content');
    console.log('Found tab contents:', tabContents);
    
    // Initialize the dashboard
    initializeDashboard();
});