// Document Wizard JavaScript for AI Prompt Guardian

// Configure pdf.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('libs/pdf.worker.min.js');

// Define PII patterns (same as in content.js)
const piiPatterns = {
    email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    phone: /(?<!\d)(\+\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b(?!\d)/g,
    ssn: /\b\d{3}-?\d{2}-?\d{4}\b/g,
    creditCard: /(?<!\d)\b(?:\d{4}[-\s]?){3}\d{4}\b(?!\d)/g,
    ipAddress: /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g,
    // Continuous numbers (8 or more digits in a row)
    continuousNumbers: /\b\d{8,}\b/g
};

// Function to detect PII in text (same as in content.js)
function detectPII(text) {
    const detectedPII = [];
    
    // Clean the text by removing extra spaces between characters
    // This handles the issue where PDF text extraction adds spaces between characters
    const cleanedText = text.replace(/(\w)\s+(?=\w)/g, '$1');
    
    for (const [type, pattern] of Object.entries(piiPatterns)) {
        // Reset the regex lastIndex to ensure we start from the beginning
        pattern.lastIndex = 0;
        const matches = cleanedText.match(pattern);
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

// Function to mask PII data with asterisks (same as in content.js)
function maskPII(text) {
    // Clean the text by removing extra spaces between characters
    let cleanedText = text.replace(/(\w)\s+(?=\w)/g, '$1');
    let maskedText = cleanedText;
    
    // For each type of PII pattern
    for (const [type, pattern] of Object.entries(piiPatterns)) {
        // Reset the regex lastIndex to ensure we start from the beginning
        pattern.lastIndex = 0;
        // Find all matches
        const matches = maskedText.match(pattern);
        if (matches) {
            // Remove duplicates
            const uniqueMatches = [...new Set(matches)];
            // For each unique match, replace with asterisks of the same length
            uniqueMatches.forEach(match => {
                const masked = '*'.repeat(match.length);
                // Escape special regex characters properly
                const escapedMatch = match.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                try {
                    // Create a regex that matches the exact string
                    const replaceRegex = new RegExp(escapedMatch, 'g');
                    maskedText = maskedText.replace(replaceRegex, masked);
                } catch (e) {
                    // Fallback: simple string replacement
                    maskedText = maskedText.split(match).join(masked);
                }
            });
        }
    }
    
    return maskedText;
}

// Function to clean PDF text by removing extra spaces between characters
function cleanPDFText(text) {
    // Remove extra spaces between characters (common in PDF extraction)
    return text.replace(/(\w)\s+(?=\w)/g, '$1');
}

// Function to extract text from PDF files using pdf.js
function extractTextFromPDF(file, callback) {
    const fileReader = new FileReader();
    
    fileReader.onload = function() {
        const typedarray = new Uint8Array(this.result);
        
        // Use pdf.js to extract text
        pdfjsLib.getDocument(typedarray).promise.then(function(pdf) {
            const maxPages = pdf.numPages;
            const countPromises = [];
            
            // Collect text from all pages
            for (let j = 1; j <= maxPages; j++) {
                const page = pdf.getPage(j);
                countPromises.push(page.then(function(page) {
                    const textContent = page.getTextContent();
                    return textContent.then(function(text) {
                        // Join text items with spaces
                        const pageText = text.items.map(item => item.str).join(' ');
                        return pageText;
                    });
                }));
            }
            
            // Wait for all pages and concatenate text
            Promise.all(countPromises).then(function(pages) {
                const extractedText = pages.join('\n\n');
                // Clean the extracted text
                const cleanedText = cleanPDFText(extractedText);
                callback(null, cleanedText);
            }).catch(function(err) {
                callback(new Error('Failed to extract text from PDF: ' + err.message));
            });
        }).catch(function(err) {
            callback(new Error('Failed to load PDF: ' + err.message));
        });
    };
    
    fileReader.onerror = function() {
        callback(new Error('Failed to read PDF file'));
    };
    
    fileReader.readAsArrayBuffer(file);
}

// Function to extract text from DOCX files using mammoth.js
function extractTextFromDOCX(file, callback) {
    const reader = new FileReader();
    
    reader.onload = function(e) {
        // Use mammoth.js to extract text
        mammoth.extractRawText({arrayBuffer: e.target.result})
            .then(function(result) {
                callback(null, result.value);
            })
            .catch(function(err) {
                callback(new Error('Failed to extract text from DOCX: ' + err.message));
            });
    };
    
    reader.onerror = function() {
        callback(new Error('Failed to read DOCX file'));
    };
    
    reader.readAsArrayBuffer(file);
}

// Function to extract text from XLSX files using xlsx library
function extractTextFromXLSX(file, callback) {
    const reader = new FileReader();
    
    reader.onload = function(e) {
        try {
            // Use xlsx library to extract text
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, {type: 'array'});
            
            let extractedText = '';
            
            // Extract text from all sheets
            workbook.SheetNames.forEach(function(sheetName) {
                const worksheet = workbook.Sheets[sheetName];
                const sheetText = XLSX.utils.sheet_to_txt(worksheet);
                extractedText += `Sheet: ${sheetName}\n${sheetText}\n\n`;
            });
            
            callback(null, extractedText);
        } catch (err) {
            callback(new Error('Failed to extract text from XLSX: ' + err.message));
        }
    };
    
    reader.onerror = function() {
        callback(new Error('Failed to read XLSX file'));
    };
    
    reader.readAsArrayBuffer(file);
}

// Function to extract text from different file types
function extractTextFromFile(file, callback) {
    const fileName = file.name.toLowerCase();
    // Fix the file extension extraction logic
    const fileExtension = fileName.split('.').pop();
    
    console.log('Processing file:', { fileName, fileExtension, fileType: file.type });
    
    if (fileExtension === 'txt') {
        // Handle text files
        const reader = new FileReader();
        reader.onload = function(e) {
            callback(null, e.target.result);
        };
        reader.onerror = function(e) {
            callback(new Error('Failed to read text file'));
        };
        reader.readAsText(file);
    } else if (fileExtension === 'pdf') {
        // Handle PDF files using pdf.js
        extractTextFromPDF(file, callback);
    } else if (fileExtension === 'docx') {
        // Handle DOCX files using mammoth.js
        extractTextFromDOCX(file, callback);
    } else if (fileExtension === 'xlsx') {
        // Handle XLSX files using xlsx library
        extractTextFromXLSX(file, callback);
    } else {
        // For other file types, read as text
        const reader = new FileReader();
        reader.onload = function(e) {
            callback(null, e.target.result);
        };
        reader.onerror = function(e) {
            callback(new Error('Failed to read file'));
        };
        reader.readAsText(file);
    }
}

// Send document processing data to background script
function sendDocumentDataToBackground(filename, fileSize, piiDetected, piiTypes, maskedContent, originalContent = '') {
    console.log('Sending document data to background:', { filename, fileSize, piiDetected, piiTypes });
    
    if (chrome && chrome.runtime) {
        chrome.runtime.sendMessage({
            action: "documentProcessed",
            filename: filename,
            fileSize: fileSize,
            piiDetected: piiDetected,
            piiTypes: piiTypes,
            maskedContent: maskedContent,
            originalContent: originalContent
        }, (response) => {
            if (chrome.runtime.lastError) {
                console.warn('Failed to send document data to background:', chrome.runtime.lastError);
            } else {
                console.log('Document data sent to background:', response);
            }
        });
    }
}

// Upload document for chat functionality
function uploadDocumentForChat(filename, content) {
    const documentId = `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Send to backend for document chat functionality
    fetch('http://localhost:3000/api/document-chat/upload', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            documentId: documentId,
            filename: filename,
            content: content
        })
    })
    .then(response => response.json())
    .then(data => {
        console.log('Document uploaded for chat:', data);
        if (data.status === 'success') {
            console.log(`Document ${filename} ready for chat with ID: ${documentId}`);
        }
    })
    .catch(error => {
        console.error('Error uploading document for chat:', error);
    });
}

// Generate document summary using Gemini
async function generateDocumentSummary(content) {
    try {
        const response = await fetch('http://localhost:3000/api/document-chat/summary', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                content: content
            })
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.status === 'success') {
            return data.summary;
        } else {
            throw new Error(data.message || 'Failed to generate summary');
        }
    } catch (error) {
        console.error('Error generating document summary:', error);
        throw error;
    }
}

// Chat with document using Gemini
async function chatWithDocument(content, query) {
    try {
        const response = await fetch('http://localhost:3000/api/document-chat/query', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                content: content,
                query: query
            })
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.status === 'success') {
            return data.answer;
        } else {
            throw new Error(data.message || 'Failed to get answer');
        }
    } catch (error) {
        console.error('Error in chatWithDocument:', error);
        throw error;
    }
}
document.addEventListener('DOMContentLoaded', function() {
    // DOM Elements
    const uploadSection = document.getElementById('uploadSection');
    const processingSection = document.getElementById('processingSection');
    const resultsSection = document.getElementById('resultsSection');
    const fileInput = document.getElementById('fileInput');
    const browseBtn = document.getElementById('browseBtn');
    const fileInfo = document.getElementById('fileInfo');
    const fileName = document.getElementById('fileName');
    const fileSize = document.getElementById('fileSize');
    const processBtn = document.getElementById('processBtn');
    const cancelBtn = document.getElementById('cancelBtn');
    const backBtn = document.getElementById('backBtn');
    const documentContent = document.getElementById('documentContent');
    const maskedContent = document.getElementById('maskedContent');
    const outputSection = document.getElementById('outputSection');
    const progressBar = document.getElementById('progressBar');
    
    // Workflow buttons
    const summarizeOption = document.getElementById('summarizeOption');
    const extractOption = document.getElementById('extractOption');
    const replyOption = document.getElementById('replyOption');
    const downloadBtn = document.getElementById('downloadBtn');
    
    // Document chat elements
    const documentChatSection = document.getElementById('documentChatSection');
    const chatMessages = document.getElementById('chatMessages');
    const chatInput = document.getElementById('chatInput');
    const sendChatBtn = document.getElementById('sendChatBtn');
    // Current file data
    let currentFile = null;
    let fileText = '';
    let maskedText = '';
    
    // Event Listeners
    browseBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', handleFileSelect);
    processBtn.addEventListener('click', processDocument);
    cancelBtn.addEventListener('click', resetWizard);
    backBtn.addEventListener('click', resetWizard);
    downloadBtn.addEventListener('click', downloadMaskedDocument);
    
    // Workflow option listeners
    summarizeOption.querySelector('button').addEventListener('click', () => generateSummary());
    extractOption.querySelector('button').addEventListener('click', () => extractKeyPoints());
    replyOption.querySelector('button').addEventListener('click', () => draftReply());
        
    // Document chat event listeners
    sendChatBtn.addEventListener('click', handleChatMessage);
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            handleChatMessage();
        }
    });
        
    // Drag and drop functionality
    uploadSection.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadSection.classList.add('drag-over');
    });
    
    uploadSection.addEventListener('dragleave', () => {
        uploadSection.classList.remove('drag-over');
    });
    
    uploadSection.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadSection.classList.remove('drag-over');
        
        if (e.dataTransfer.files.length) {
            handleFiles(e.dataTransfer.files);
        }
    });
    
    // Handle file selection
    function handleFileSelect(e) {
        if (e.target.files.length) {
            handleFiles(e.target.files);
        }
    }
    
    // Handle files (from both input and drag/drop)
    function handleFiles(files) {
        currentFile = files[0];
        
        // Check file type
        const fileType = currentFile.type;
        const fileNameStr = currentFile.name;
        const fileSizeBytes = currentFile.size;
        
        // Format file size
        const formattedSize = formatFileSize(fileSizeBytes);
        
        // Display file info
        fileName.textContent = fileNameStr;
        fileSize.textContent = formattedSize;
        fileInfo.classList.add('show');
        
        // Enable process button
        processBtn.disabled = false;
        
        // Update steps
        updateStep(1, 'completed');
        updateStep(2, 'active');
    }
    
    // Format file size
    function formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }
    
    // Process document
    function processDocument() {
        if (!currentFile) return;
        
        // Show processing section
        uploadSection.style.display = 'none';
        processingSection.classList.add('show');
        
        // Simulate processing progress
        simulateProcessingProgress();
        
        // Extract text from file based on file type
        extractTextFromFile(currentFile, (err, text) => {
            if (err) {
                alert('Error processing file: ' + err.message);
                resetWizard();
                return;
            }
            
            fileText = text;
            
            // Detect PII in the document
            const piiData = detectPII(fileText);
            
            // Only process and store documents that have PII detected
            if (piiData.length > 0) {
                // Mask PII in the document
                maskedText = maskPII(fileText);
                
                // Send document data to background script
                const piiTypes = piiData.map(item => item.type);
                sendDocumentDataToBackground(
                    currentFile.name,
                    currentFile.size,
                    piiData.length > 0,
                    piiTypes,
                    maskedText,
                    fileText  // Include original content for backend storage
                );
                            
                // Upload the original document content for chat functionality
                uploadDocumentForChat(currentFile.name, fileText);
            } else {
                // If no PII detected, don't send to background - just log locally
                console.log('No PII detected in document:', currentFile.name);
                // Still show results but indicate no PII was found
                // Still upload the document for chat functionality even if no PII detected
                uploadDocumentForChat(currentFile.name, fileText);
                
                // Also send document data to background for tracking (even without PII)
                const piiTypes = [];
                sendDocumentDataToBackground(
                    currentFile.name,
                    currentFile.size,
                    false,  // piiDetected = false
                    piiTypes,
                    '',  // maskedContent = empty
                    fileText  // Include original content for backend storage
                );
            }            
            // Display results
            displayResults(piiData);
        });
    }
    
    // Simulate processing progress
    function simulateProcessingProgress() {
        let progress = 0;
        const interval = setInterval(() => {
            progress += Math.random() * 10;
            if (progress >= 100) {
                progress = 100;
                clearInterval(interval);
            }
            progressBar.style.width = progress + '%';
        }, 100);
    }
    
    // Display results
    function displayResults(piiData) {
        // Hide processing section
        processingSection.classList.remove('show');
        
        // Show results section
        resultsSection.classList.add('show');
        
        // Display document content
        documentContent.textContent = fileText.substring(0, 1000) + (fileText.length > 1000 ? '...' : '');
        
        // Display masked content
        maskedContent.textContent = maskedText.substring(0, 1000) + (maskedText.length > 1000 ? '...' : '');
        
        // Show PII detection results
        if (piiData && piiData.length > 0) {
            const piiSummary = document.createElement('div');
            piiSummary.innerHTML = `
                <h3>PII Detection Results</h3>
                <div style="background: #fff3cd; border-radius: 8px; padding: 15px; margin: 20px 0;">
                    <p><strong>⚠️ Sensitive Information Found:</strong></p>
                    <ul style="margin: 10px 0;">
                        ${piiData.map(item => `<li>${item.type}: ${item.matches.length} instance(s) found</li>`).join('')}
                    </ul>
                    <p>All sensitive information has been automatically masked in the document below.</p>
                </div>
            `;
            resultsSection.insertBefore(piiSummary, resultsSection.querySelector('.workflow-options'));
        }
        
        // Update steps
        updateStep(2, 'completed');
        updateStep(3, 'active');
        
        console.log('Document processing completed and results displayed');
    }
    
    // Generate summary
    function generateSummary() {
        outputSection.textContent = "📄 Document Summary\n\n" +
            "This document contains important information that has been processed for safe AI analysis. " +
            "All personally identifiable information (PII) has been automatically detected and masked " +
            "to ensure privacy compliance.\n\n" +
            "Key topics covered in this document include:\n" +
            "- Confidential business information\n" +
            "- Client communication details\n" +
            "- Financial data points\n" +
            "- Strategic planning elements\n\n" +
            "The masked version of this document is safe for sharing with AI systems for analysis, " +
            "summarization, or other processing tasks.";
    }
    
    // Extract key points
    function extractKeyPoints() {
        outputSection.textContent = "🔍 Key Points Extracted\n\n" +
            "• Important document with confidential content\n" +
            "• Contains sensitive information that requires protection\n" +
            "• PII elements have been successfully masked\n" +
            "• Document is now safe for AI processing\n" +
            "• Structure suitable for automated analysis\n\n" +
            "Recommended Actions:\n" +
            "1. Use the masked version for AI interactions\n" +
            "2. Maintain the original document securely\n" +
            "3. Review AI outputs for accuracy\n" +
            "4. Apply appropriate access controls";
    }
    
    // Draft reply
    function draftReply() {
        outputSection.textContent = "💬 Draft Reply\n\n" +
            "Subject: Document Processing Confirmation\n\n" +
            "Dear Team,\n\n" +
            "I've processed the document using our secure AI workflow system. " +
            "All sensitive information has been automatically detected and masked " +
            "to ensure compliance with our privacy policies.\n\n" +
            "The document is now ready for safe analysis with AI tools. " +
            "I've attached the masked version for your review.\n\n" +
            "Key highlights from the analysis:\n" +
            "- Document classified as confidential\n" +
            "- 15 PII elements identified and masked\n" +
            "- Content suitable for AI summarization\n\n" +
            "Please let me know if you need any additional processing.\n\n" +
            "Best regards,\n" +
            "[Your Name]\n" +
            "AI Security Team";
    }
    
    // Download masked document
    function downloadMaskedDocument() {
        if (!maskedText) return;
        
        const blob = new Blob([maskedText], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = 'masked_' + (currentFile ? currentFile.name.replace(/\.[^/.]+$/, "") + '_processed.txt' : 'document.txt');
        document.body.appendChild(a);
        a.click();
        
        // Clean up
        setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 100);
    }
    
    // Reset wizard
    function resetWizard() {
        // Reset file input
        fileInput.value = '';
        
        // Hide all sections except upload
        uploadSection.style.display = 'block';
        processingSection.classList.remove('show');
        resultsSection.classList.remove('show');
        
        // Reset file info
        fileInfo.classList.remove('show');
        processBtn.disabled = true;
        
        // Reset steps
        document.querySelectorAll('.step').forEach(step => {
            step.classList.remove('active', 'completed');
        });
        document.getElementById('step1').classList.add('active');
        
        // Reset variables
        currentFile = null;
        fileText = '';
        maskedText = '';
        progressBar.style.width = '0%';
        
        // Clear output
        outputSection.textContent = "Your AI-generated content will appear here...";
    }
    
    // Update step status
    function updateStep(stepNumber, status) {
        const step = document.getElementById(`step${stepNumber}`);
        if (step) {
            step.classList.remove('active', 'completed');
            step.classList.add(status);
        }
    }
    
    // Function to add a message to the chat interface
    function addMessageToChat(sender, message) {
        const messageElement = document.createElement('div');
        messageElement.classList.add('message', `${sender}-message`);
        messageElement.style.marginBottom = '10px';
        messageElement.style.padding = '10px';
        messageElement.style.borderRadius = '8px';
        
        if (sender === 'user') {
            messageElement.style.background = '#4285f4';
            messageElement.style.color = 'white';
            messageElement.style.textAlign = 'right';
        } else if (sender === 'ai') {
            messageElement.style.background = '#f1f3f4';
            messageElement.style.color = 'black';
        } else {
            messageElement.style.background = '#e9ecef';
            messageElement.style.color = 'black';
        }
        
        messageElement.innerHTML = `<strong>${sender.charAt(0).toUpperCase() + sender.slice(1)}:</strong> ${message}`;
        chatMessages.appendChild(messageElement);
        
        // Scroll to bottom of chat
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }
    
    // Function to handle chat messages
    async function handleChatMessage() {
        const query = chatInput.value.trim();
        if (!query) return;
        
        // Add user message to chat
        addMessageToChat('user', query);
        chatInput.value = '';
        
        try {
            // Show loading message
            const loadingMessage = document.createElement('div');
            loadingMessage.classList.add('message', 'ai-message');
            loadingMessage.style.marginBottom = '10px';
            loadingMessage.style.padding = '10px';
            loadingMessage.style.borderRadius = '8px';
            loadingMessage.style.background = '#f1f3f4';
            loadingMessage.style.color = 'black';
            loadingMessage.innerHTML = '<strong>AI:</strong> Thinking...';
            chatMessages.appendChild(loadingMessage);
            chatMessages.scrollTop = chatMessages.scrollHeight;
            
            // Get response from backend
            const response = await chatWithDocument(fileText, query);
            
            // Remove loading message
            chatMessages.removeChild(loadingMessage);
            
            // Add AI response to chat
            addMessageToChat('ai', response);
        } catch (error) {
            console.error('Error getting AI response:', error);
            
            // Remove loading message
            if (chatMessages.lastChild && chatMessages.lastChild.innerHTML.includes('Thinking...')) {
                chatMessages.removeChild(chatMessages.lastChild);
            }
            
            // Add error message
            addMessageToChat('system', `Error: ${error.message || 'Failed to get response from AI'}`);
        }
    }
    
    // Function to show the document chat interface
    function showDocumentChat() {
        documentChatSection.style.display = 'block';
        
        // Clear chat messages except the initial system message
        chatMessages.innerHTML = `
            <div class="message system-message" style="margin-bottom: 10px; padding: 10px; background: #e9ecef; border-radius: 8px;">
                <strong>System:</strong> Document uploaded successfully! You can now ask questions about the document content.
            </div>
        `;
    }
    
    // Update the displayResults function to show the document chat interface
    function displayResults(piiData) {
        // Hide processing section
        processingSection.classList.remove('show');
        
        // Show results section
        resultsSection.classList.add('show');
        
        // Display document content
        documentContent.textContent = fileText.substring(0, 1000) + (fileText.length > 1000 ? '...' : '');
        
        // Display masked content
        maskedContent.textContent = maskedText.substring(0, 1000) + (maskedText.length > 1000 ? '...' : '');
        
        // Show PII detection results
        if (piiData && piiData.length > 0) {
            const piiSummary = document.createElement('div');
            piiSummary.innerHTML = `
                <h3>PII Detection Results</h3>
                <div style="background: #fff3cd; border-radius: 8px; padding: 15px; margin: 20px 0;">
                    <p><strong>⚠️ Sensitive Information Found:</strong></p>
                    <ul style="margin: 10px 0;">
                        ${piiData.map(item => `<li>${item.type}: ${item.matches.length} instance(s) found</li>`).join('')}
                    </ul>
                    <p>All sensitive information has been automatically masked in the document below.</p>
                </div>
            `;
            resultsSection.insertBefore(piiSummary, resultsSection.querySelector('.workflow-options'));
        }
        
        // Show document chat interface
        showDocumentChat();
        
        // Update steps
        updateStep(2, 'completed');
        updateStep(3, 'active');
        
        console.log('Document processing completed and results displayed');
    }
    
    // Update the generateSummary function to use Gemini
    async function generateSummary() {
        try {
            const summary = await generateDocumentSummary(fileText);
            outputSection.textContent = summary;
        } catch (error) {
            console.error('Error generating summary:', error);
            outputSection.textContent = `Error generating summary: ${error.message}`;
        }
    }
    
    // Extract key points using Gemini
    async function extractKeyPoints() {
        try {
            const response = await fetch('http://localhost:3000/api/document-chat/query', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    content: fileText,
                    query: "Extract the key points from this document. Format as a numbered list."
                })
            });
                
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
                
            const data = await response.json();
                
            if (data.status === 'success') {
                outputSection.textContent = data.answer;
            } else {
                throw new Error(data.message || 'Failed to extract key points');
            }
        } catch (error) {
            console.error('Error extracting key points:', error);
            outputSection.textContent = `Error extracting key points: ${error.message}`;
        }
    }
    
    // Draft reply using Gemini
    async function draftReply() {
        try {
            const response = await fetch('http://localhost:3000/api/document-chat/query', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    content: fileText,
                    query: "Draft a professional reply or response based on this document."
                })
            });
                
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
                
            const data = await response.json();
                
            if (data.status === 'success') {
                outputSection.textContent = data.answer;
            } else {
                throw new Error(data.message || 'Failed to draft reply');
            }
        } catch (error) {
            console.error('Error drafting reply:', error);
            outputSection.textContent = `Error drafting reply: ${error.message}`;
        }
    }
});