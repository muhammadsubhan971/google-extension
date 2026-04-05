// Popup script for AI Prompt Guardian
document.addEventListener('DOMContentLoaded', function() {
  // Check if extension context is still valid
  function isExtensionContextValid() {
    try {
      return typeof chrome !== 'undefined' && chrome.runtime && !chrome.runtime.lastError;
    } catch (e) {
      return false;
    }
  }
  
  if (!isExtensionContextValid()) {
    console.warn('Extension context invalidated, exiting popup script');
    return;
  }
  
  // Get DOM elements
  const detectionToggle = document.getElementById('detection-toggle');
  const blockingToggle = document.getElementById('blocking-toggle');
  const platformList = document.getElementById('platform-list');
  const statusMessage = document.getElementById('status-message');
  const documentWizardBtn = document.getElementById('document-wizard-btn');
  const dashboardBtn = document.getElementById('dashboard-btn');
  
  // Debugging: Log whether buttons were found
  console.log('Document Wizard Button:', documentWizardBtn);
  console.log('Dashboard Button:', dashboardBtn);
  
  // Load saved settings
  chrome.storage.sync.get([
    'piiDetectionEnabled', 
    'piiBlockingEnabled',
    'detectedPlatforms'
  ], (result) => {
    if (chrome.runtime.lastError) {
      console.warn('Failed to get settings:', chrome.runtime.lastError);
      return;
    }
    
    // Set toggle states
    detectionToggle.checked = result.piiDetectionEnabled !== false; // Default to true
    blockingToggle.checked = result.piiBlockingEnabled === true; // Default to false
    
    // Display detected platforms
    if (result.detectedPlatforms && result.detectedPlatforms.length > 0) {
      platformList.innerHTML = '';
      result.detectedPlatforms.forEach(platform => {
        const li = document.createElement('li');
        li.className = 'platform-item';
        li.textContent = platform;
        platformList.appendChild(li);
      });
    }
  });
  
  // Save settings when toggles change
  detectionToggle.addEventListener('change', () => {
    chrome.storage.sync.set({
      piiDetectionEnabled: detectionToggle.checked
    }, () => {
      if (chrome.runtime.lastError) {
        console.warn('Failed to save detection setting:', chrome.runtime.lastError);
      } else {
        showStatus('PII detection setting updated', 'success');
      }
    });
  });
  
  blockingToggle.addEventListener('change', () => {
    chrome.storage.sync.set({
      piiBlockingEnabled: blockingToggle.checked
    }, () => {
      if (chrome.runtime.lastError) {
        console.warn('Failed to save blocking setting:', chrome.runtime.lastError);
      } else {
        showStatus('Prompt blocking setting updated', 'success');
      }
    });
  });
  
  // Open Document Wizard
  if (documentWizardBtn) {
    documentWizardBtn.addEventListener('click', () => {
      console.log('Document Wizard button clicked');
      chrome.tabs.create({
        url: chrome.runtime.getURL('document-wizard.html')
      }, (tab) => {
        if (chrome.runtime.lastError) {
          console.error('Error creating tab for document wizard:', chrome.runtime.lastError);
        } else {
          console.log('Document wizard tab created successfully:', tab);
        }
      });
    });
  } else {
    console.warn('Document Wizard button not found');
  }
  
  // Open Dashboard
  if (dashboardBtn) {
    dashboardBtn.addEventListener('click', () => {
      console.log('Dashboard button clicked');
      chrome.tabs.create({
        url: chrome.runtime.getURL('dashboard.html')
      }, (tab) => {
        if (chrome.runtime.lastError) {
          console.error('Error creating tab for dashboard:', chrome.runtime.lastError);
        } else {
          console.log('Dashboard tab created successfully:', tab);
        }
      });
    });
  } else {
    console.warn('Dashboard button not found');
  }
  
  // Function to show status messages
  function showStatus(message, type) {
    statusMessage.textContent = message;
    statusMessage.className = 'status ' + type;
    statusMessage.style.display = 'block';
    
    // Hide after 3 seconds
    setTimeout(() => {
      statusMessage.style.display = 'none';
    }, 3000);
  }
});