// Content script to monitor text inputs on AI platforms
console.log('AI Prompt Guardian content script loaded');

// Check if extension context is still valid
function isExtensionContextValid() {
  try {
    return typeof chrome !== 'undefined' && chrome.runtime && !chrome.runtime.lastError;
  } catch (e) {
    return false;
  }
}

// Utility function to safely call chrome APIs
function safeChromeCall(apiCall) {
  if (!isExtensionContextValid()) {
    console.warn('Extension context invalidated, skipping chrome API call');
    return Promise.reject(new Error('Extension context invalidated'));
  }
  return apiCall();
}

// Store last detected PII to prevent duplicates
let lastDetectedPII = null;
let lastDetectionTime = 0;

// Define PII patterns with more specific boundaries
const piiPatterns = {
  email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
  phone: /(?<!\d)(\+\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b(?!\d)/g,
  ssn: /\b\d{3}-?\d{2}-?\d{4}\b/g,
  creditCard: /(?<!\d)\b(?:\d{4}[-\s]?){3}\d{4}\b(?!\d)/g,
  ipAddress: /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g,
  // Continuous numbers (8 or more digits in a row)
  continuousNumbers: /\b\d{8,}\b/g
};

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

// Function to detect PII in text
function detectPII(text) {
  const detectedPII = [];
  
  for (const [type, pattern] of Object.entries(piiPatterns)) {
    // Reset the regex lastIndex to ensure we start from the beginning
    pattern.lastIndex = 0;
    const matches = text.match(pattern);
    if (matches) {
      // Remove duplicates and ensure we only capture complete matches
      const uniqueMatches = [...new Set(matches)];
      detectedPII.push({
        type: type,
        matches: uniqueMatches
      });
    }
  }
  
  return detectedPII;
}

// Function to mask PII data with asterisks
function maskPII(text, piiData) {
  let maskedText = text;
  
  // For each type of PII detected
  piiData.forEach(item => {
    // For each match of that type
    item.matches.forEach(match => {
      // Replace with asterisks of the same length
      const masked = '*'.repeat(match.length);
      // Escape special regex characters properly
      const escapedMatch = match.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      try {
        // Create a regex that matches the exact string
        const regex = new RegExp(escapedMatch, 'g');
        maskedText = maskedText.replace(regex, masked);
      } catch (e) {
        // Fallback: simple string replacement
        maskedText = maskedText.split(match).join(masked);
      }
    });
  });
  
  return maskedText;
}

// Function to check if this is a duplicate detection
function isDuplicateDetection(piiData) {
  // If no PII detected, not a duplicate
  if (!piiData || piiData.length === 0) {
    return false;
  }
  
  // Create hash of current PII data
  const currentHash = hashPIIData(piiData);
  
  // If no previous detection, not a duplicate
  if (!lastDetectedPII) {
    lastDetectedPII = currentHash;
    lastDetectionTime = Date.now();
    return false;
  }
  
  // If same PII data detected within 2 seconds, consider it a duplicate
  if (lastDetectedPII === currentHash && (Date.now() - lastDetectionTime) < 2000) {
    return true;
  }
  
  // Update last detection
  lastDetectedPII = currentHash;
  lastDetectionTime = Date.now();
  return false;
}

// Function to show warning
function showWarning(element, piiData) {
  // Check if this is a duplicate detection
  if (isDuplicateDetection(piiData)) {
    console.log('Skipping duplicate PII detection');
    return;
  }
  
  // Check if warnings are enabled
  safeChromeCall(() => new Promise((resolve) => {
    // Check if chrome.storage exists before using it
    if (chrome && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.get(['piiDetectionEnabled', 'piiBlockingEnabled'], (settings) => {
        resolve(settings || {});
      });
    } else {
      // Fallback to default settings if chrome.storage is not available
      resolve({
        piiDetectionEnabled: true,
        piiBlockingEnabled: false
      });
    }
  })).then((settings) => {
    // If detection is disabled, don't show warnings
    if (settings.piiDetectionEnabled === false) {
      return;
    }
    
    // Create warning element
    const warningDiv = document.createElement('div');
    warningDiv.className = 'ai-prompt-guardian-warning';
    warningDiv.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border: none;
      border-radius: 10px;
      padding: 20px;
      z-index: 2147483647; // Maximum z-index value
      box-shadow: 0 10px 25px rgba(0,0,0,0.2);
      max-width: 400px;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      color: white;
    `;
    
    const isBlocking = settings.piiBlockingEnabled === true;
    
    warningDiv.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
        <h3 style="margin: 0; color: white; font-size: 18px;">⚠️ PII ${isBlocking ? 'Blocked' : 'Detected'}</h3>
        <button class="close-warning" style="background: rgba(255,255,255,0.2); border: none; color: white; font-size: 20px; cursor: pointer; border-radius: 50%; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center;">×</button>
      </div>
      <p style="margin: 10px 0; font-size: 14px;">${isBlocking ? 'Sensitive information has been blocked:' : 'Potentially sensitive information detected:'}</p>
      <ul style="padding-left: 20px; margin: 15px 0; font-size: 13px;">
        ${piiData.map(item => `<li>${item.type}: ${item.matches.join(', ')}</li>`).join('')}
      </ul>
      <div style="display: flex; gap: 10px; margin-top: 15px;">
        ${isBlocking ? '' : '<button class="send-anyway" style="flex: 1; background-color: #ff6b6b; color: white; border: none; padding: 10px; border-radius: 5px; cursor: pointer; font-weight: bold;">Send Anyway</button>'}
        <button class="mask-pii" style="flex: 1; background-color: #4ecdc4; color: white; border: none; padding: 10px; border-radius: 5px; cursor: pointer; font-weight: bold;">Mask PII</button>
        <button class="cancel-send" style="flex: 1; background-color: #1a1a2e; color: white; border: none; padding: 10px; border-radius: 5px; cursor: pointer; font-weight: bold;">Edit Prompt</button>
      </div>
    `;
    
    document.body.appendChild(warningDiv);
    
    // Add event listeners using querySelector after the element is added to DOM
    setTimeout(() => {
      const closeBtn = warningDiv.querySelector('.close-warning');
      const sendAnywayBtn = warningDiv.querySelector('.send-anyway');
      const maskPiiBtn = warningDiv.querySelector('.mask-pii');
      const cancelBtn = warningDiv.querySelector('.cancel-send');
      
      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          if (document.body.contains(warningDiv)) {
            document.body.removeChild(warningDiv);
          }
        });
      }
      
      if (sendAnywayBtn) {
        sendAnywayBtn.addEventListener('click', () => {
          if (document.body.contains(warningDiv)) {
            document.body.removeChild(warningDiv);
          }
          // Allow the original action to proceed
          element.dispatchEvent(new Event('pii-confirmed'));
        });
      } else if (isBlocking) {
        // If blocking is enabled, prevent any further action on the element
        element.disabled = true;
        element.style.opacity = '0.7';
      }
      
      if (maskPiiBtn) {
        maskPiiBtn.addEventListener('click', () => {
          // Mask the PII in the input field
          const currentText = element.value || element.textContent || '';
          const maskedText = maskPII(currentText, piiData);
          
          if ('value' in element) {
            element.value = maskedText;
          } else {
            element.textContent = maskedText;
          }
          
          // Re-enable the element if it was disabled
          if (element.disabled) {
            element.disabled = false;
            element.style.opacity = '1';
          }
          
          if (document.body.contains(warningDiv)) {
            document.body.removeChild(warningDiv);
          }
        });
      }
      
      if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
          if (document.body.contains(warningDiv)) {
            document.body.removeChild(warningDiv);
          }
          // Re-enable the element if it was disabled
          if (element.disabled) {
            element.disabled = false;
            element.style.opacity = '1';
          }
          // Focus back on the input to allow editing
          element.focus();
        });
      }
    }, 0);
    
    // Send message to background script to log the event
    safeChromeCall(() => new Promise((resolve) => {
      if (chrome && chrome.runtime) {
        chrome.runtime.sendMessage({
          action: "piiDetected",
          piiData: piiData,
          prompt: element.value || element.textContent || ''
        }, resolve);
      } else {
        resolve();
      }
    })).catch(err => {
      console.warn('Failed to send message to background script:', err);
    });
  }).catch(err => {
    console.warn('Failed to get settings from storage:', err);
  });
}

// Attach event listeners to an element
function attachListeners(element) {
  // Skip if already monitored
  if (element.dataset.piGuardianMonitored) {
    return;
  }
  
  element.dataset.piGuardianMonitored = 'true';
  
  // Store original event handlers
  const originalKeyDownHandler = function(e) {
    // Check if Enter was pressed (but not Shift+Enter for new lines)
    if (e.key === 'Enter' && !e.shiftKey) {
      const text = e.target.value || e.target.textContent || '';
      const piiData = detectPII(text);
      
      if (piiData.length > 0) {
        // Check if blocking is enabled
        safeChromeCall(() => new Promise((resolve) => {
          // Check if chrome.storage exists before using it
          if (chrome && chrome.storage && chrome.storage.sync) {
            chrome.storage.sync.get(['piiBlockingEnabled'], (settings) => {
              resolve(settings || {});
            });
          } else {
            // Fallback to default settings if chrome.storage is not available
            resolve({
              piiBlockingEnabled: false
            });
          }
        })).then((settings) => {
          if (settings.piiBlockingEnabled === true) {
            // Prevent submission and disable the element
            e.preventDefault();
            e.stopPropagation();
            e.target.disabled = true;
            e.target.style.opacity = '0.7';
          } else {
            // Just show warning for non-blocking mode
            e.preventDefault(); // Prevent submission
            showWarning(e.target, piiData);
          }
        }).catch(err => {
          console.warn('Failed to get blocking settings:', err);
          // Fallback to non-blocking mode if there's an error
          e.preventDefault(); // Prevent submission
          showWarning(e.target, piiData);
        });
        return;
      }
    }
  };
  
  // Add event listener for input changes with debouncing
  let inputTimeout;
  element.addEventListener('input', function(e) {
    // Clear previous timeout
    clearTimeout(inputTimeout);
    
    // Set new timeout to debounce input events
    inputTimeout = setTimeout(() => {
      const text = e.target.value || e.target.textContent || '';
      const piiData = detectPII(text);
      
      if (piiData.length > 0) {
        console.log('PII detected:', piiData);
        // Show warning
        showWarning(e.target, piiData);
      }
    }, 300); // Debounce for 300ms
  });
  
  // Also monitor for form submissions or send button clicks
  element.addEventListener('keydown', originalKeyDownHandler);
  
  // Handle PII confirmed event (when user chooses to send anyway)
  element.addEventListener('pii-confirmed', function(e) {
    console.log('User confirmed sending PII data');
    // Re-enable the element if it was disabled
    if (e.target.disabled) {
      e.target.disabled = false;
      e.target.style.opacity = '1';
    }
    
    // Dispatch a new Enter key event to trigger the original action
    const enterEvent = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true
    });
    e.target.dispatchEvent(enterEvent);
  });
}

// Function to attach listener to send buttons
function attachButtonListener(button) {
  button.addEventListener('click', function(e) {
    // Find the associated input/textarea in the same form or container
    const container = e.target.closest('form') || e.target.parentElement;
    if (container) {
      const inputSelectors = [
        'textarea',
        'input[type="text"]',
        '[contenteditable="true"]',
        '#prompt-textarea',
        '.ProseMirror',
        '[data-testid="message-input"]'
      ];
      
      const selector = inputSelectors.join(', ');
      const inputElement = container.querySelector(selector);
      
      if (inputElement) {
        const text = inputElement.value || inputElement.textContent || '';
        const piiData = detectPII(text);
        
        if (piiData.length > 0) {
          // Check if blocking is enabled
          safeChromeCall(() => new Promise((resolve) => {
            if (chrome && chrome.storage && chrome.storage.sync) {
              chrome.storage.sync.get(['piiBlockingEnabled'], (settings) => {
                resolve(settings || {});
              });
            } else {
              resolve({
                piiBlockingEnabled: false
              });
            }
          })).then((settings) => {
            if (settings.piiBlockingEnabled === true) {
              // Prevent submission and disable the button
              e.preventDefault();
              e.stopPropagation();
              e.target.disabled = true;
              e.target.style.opacity = '0.7';
            } else {
              // Just show warning for non-blocking mode
              e.preventDefault(); // Prevent submission
              showWarning(inputElement, piiData);
            }
          }).catch(err => {
            console.warn('Failed to get blocking settings:', err);
            // Fallback to non-blocking mode if there's an error
            e.preventDefault(); // Prevent submission
            showWarning(inputElement, piiData);
          });
          return;
        }
      }
    }
    
    // If no PII detected, allow normal button behavior
  });
  
  // Handle PII confirmed event for buttons
  button.addEventListener('pii-confirmed', function(e) {
    console.log('User confirmed sending PII data via button');
    // Re-enable the button if it was disabled
    if (e.target.disabled) {
      e.target.disabled = false;
      e.target.style.opacity = '1';
    }
    
    // Dispatch a new click event to trigger the original action
    const clickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true
    });
    e.target.dispatchEvent(clickEvent);
  });
}

// Monitor text inputs
function monitorInputs() {
  // Early exit if extension context is invalid
  if (!isExtensionContextValid()) {
    console.warn('Extension context invalidated, skipping input monitoring');
    return;
  }
  
  // Common selectors for input areas on AI platforms
  const inputSelectors = [
    'textarea', // Generic textarea
    'input[type="text"]', // Generic text input
    '[contenteditable="true"]', // Content editable divs
    // Platform specific selectors
    '#prompt-textarea', // ChatGPT
    '.ProseMirror', // Some rich text editors
    '[data-testid="message-input"]', // Some platforms
    '[role="textbox"]', // Generic textbox role
    '[data-id="root"] textarea', // ChatGPT specific
    'div[contenteditable="true"]' // Generic contenteditable
  ];
  
  // Combine all selectors
  const selector = inputSelectors.join(', ');
  
  // Get all matching elements
  const elements = document.querySelectorAll(selector);
  
  elements.forEach(element => {
    attachListeners(element);
  });
  
  // Also monitor send buttons
  const buttonSelectors = [
    'button[type="submit"]',
    '[data-testid="send-button"]',
    '[aria-label*="send" i]',
    '.send-button',
    '.submit-button'
  ];
  
  const buttonSelector = buttonSelectors.join(', ');
  const buttons = document.querySelectorAll(buttonSelector);
  
  buttons.forEach(button => {
    attachButtonListener(button);
  });
}

// Initial monitoring
monitorInputs();

// Set up a MutationObserver to monitor for new elements added to the DOM
const observer = new MutationObserver(function(mutations) {
  mutations.forEach(function(mutation) {
    mutation.addedNodes.forEach(function(node) {
      // Check if the added node is an element
      if (node.nodeType === 1) {
        // Check if this is an input element
        if (node.matches && node.matches('textarea, input[type="text"], [contenteditable="true"]')) {
          attachListeners(node);
        }
        
        // Also check for send buttons
        if (node.matches && node.matches('button[type="submit"], [data-testid="send-button"]')) {
          attachButtonListener(node);
        }
        
        // Check for input elements within the added node
        if (node.querySelectorAll) {
          const inputs = node.querySelectorAll('textarea, input[type="text"], [contenteditable="true"]');
          inputs.forEach(attachListeners);
          
          const buttons = node.querySelectorAll('button[type="submit"], [data-testid="send-button"]');
          buttons.forEach(attachButtonListener);
        }
      }
    });
  });
});

// Start observing
observer.observe(document.body, {
  childList: true,
  subtree: true
});

// Periodically re-scan the page for any missed elements with longer interval
setInterval(monitorInputs, 5000);