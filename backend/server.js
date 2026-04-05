// server.js - Backend server for AI Prompt Guardian
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Google Generative AI with the correct model
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const genAI = GEMINI_API_KEY ? new GoogleGenerativeAI(GEMINI_API_KEY) : null;
// Use the correct model name: gemini-2.5-flash
const geminiModel = genAI ? genAI.getGenerativeModel({ model: "gemini-2.5-flash" }) : null;const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    // Allow Chrome extension origin
    if (origin.startsWith('chrome-extension://')) return callback(null, true);
    // Allow localhost for development
    if (origin.startsWith('http://localhost:')) return callback(null, true);
    // Allow the origins from environment variable
    const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',');
    if (allowedOrigins.includes(origin)) return callback(null, true);
    // Otherwise reject
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
// Supabase configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://txykyehcezcpkvhyhyql.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR4eWt5ZWhjZXpjcGt2aHloeXFsIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NTg5MjkxMiwiZXhwIjoyMDgxNDY4OTEyfQ.mFdOnjUg-ZezwWmSta44BKFeA3Bo_btrrQp9v6u5-aI';

// Initialize Supabase client
let supabase;
try {
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
  console.log('Supabase client initialized');
} catch (error) {
  console.error('Failed to initialize Supabase client:', error.message);
  console.error('Supabase functionality will be disabled');
  supabase = null;
}

// Helper function to convert camelCase to snake_case
function toSnakeCase(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
}

// Helper function to convert object keys from camelCase to snake_case
function convertToSnakeCase(obj, tableName = null) {
  if (obj === null || typeof obj !== 'object') return obj;
  
  if (Array.isArray(obj)) {
    return obj.map(item => convertToSnakeCase(item, tableName));
  }
  
  const converted = {};
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      // Skip undefined or null values
      if (obj[key] === undefined || obj[key] === null) {
        continue;
      }
      
      const snakeKey = toSnakeCase(key);
      
      // Special handling for IDs in document_processing table
      if (tableName === 'document_processing' && key === 'id' && typeof obj[key] === 'number') {
        // Convert numeric ID to UUID format
        converted[snakeKey] = generateUUIDFromTimestamp(obj[key]);
      } else {
        converted[snakeKey] = convertToSnakeCase(obj[key], tableName);
      }
    }
  }
  return converted;
}

// Helper function to generate a UUID-like string from a timestamp
function generateUUIDFromTimestamp(timestamp) {
  // This creates a pseudo-UUID from a timestamp
  // Format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
  const str = timestamp.toString();
  const padded = str.padStart(32, '0').substring(0, 32);

  return `${padded.substring(0, 8)}-${padded.substring(8, 12)}-4${padded.substring(13, 16)}-${getRandomHex()}${padded.substring(17, 20)}-${padded.substring(20, 32)}`;
}

// Helper function to generate a random hex character for UUID
function getRandomHex() {
  return Math.floor(Math.random() * 16).toString(16);
}

// Helper function to convert snake_case to camelCase
function toCamelCase(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/_([a-z])/g, (match, letter) => letter.toUpperCase());
}

// Helper function to convert object keys from snake_case to camelCase
function convertToCamelCase(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  
  if (Array.isArray(obj)) {
    return obj.map(convertToCamelCase);
  }
  
  const converted = {};
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      const camelKey = toCamelCase(key);
      converted[camelKey] = convertToCamelCase(obj[key]);
    }
  }
  return converted;
}

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    if (!supabase) {
      // The server is running but Supabase is not configured - this is not a failure
      return res.json({ 
        status: 'ok', 
        message: 'Server is running but Supabase is not configured or unavailable',
        details: 'Database functionality is disabled',
        supabaseAvailable: false,
        geminiAvailable: !!geminiModel
      });
    }
    
    // Test Supabase connection by checking if we can access the database
    // Use a simple query that doesn't depend on specific tables
    // Using Supabase's built-in functions to test connection
    const { data, error } = await supabase.from('pii_events').select('id').limit(1);
    
    if (error) {
      // If the table doesn't exist, try to verify connection differently
      if (error.code === '42P01' || error.code === 'PGRST205') {
        // Table doesn't exist, but connection might be valid
        // Try a basic connection test
        console.log('Testing basic Supabase connection...');
        try {
          // Test if we can at least get the auth status
          const { data: authData, error: authError } = await supabase.auth.getUser();
          
          if (authError) {
            // Connection is available but authentication failed (expected in anon context)
            return res.json({ 
              status: 'ok', 
              message: 'Server connected to Supabase but tables may not exist',
              details: 'Tables need to be created',
              supabaseAvailable: true,
              geminiAvailable: !!geminiModel
            });
          }
          
          return res.json({ 
            status: 'ok', 
            message: 'Server is running and connected to Supabase', 
            supabaseAvailable: true,
            geminiAvailable: !!geminiModel
          });
        } catch (connError) {
          console.error('Supabase connection error:', connError);
          return res.json({ 
            status: 'warning', 
            message: 'Supabase connection issue',
            details: connError.message,
            supabaseAvailable: false,
            geminiAvailable: !!geminiModel
          });
        }
      }
      
      console.error('Supabase connection error:', error);
      return res.json({ 
        status: 'warning', 
        message: 'Supabase connection issue',
        details: error.message,
        supabaseAvailable: false,
        geminiAvailable: !!geminiModel
      });
    }
    
    res.json({ 
      status: 'ok', 
      message: 'Server is running and connected to Supabase', 
      supabaseAvailable: true,
      geminiAvailable: !!geminiModel
    });
  } catch (error) {
    console.error('Health check error:', error);
    // Even if there's an error, the server is still running
    res.status(200).json({ 
      status: 'ok', 
      message: 'Server is running but Supabase health check failed',
      details: error.message,
      supabaseAvailable: false,
      geminiAvailable: !!geminiModel
    });
  }
});

// API Routes for PII Events

// Get all PII events
app.get('/api/pii-events', async (req, res) => {
  if (!supabase) {
    console.error('Supabase is not available, returning empty array');
    return res.json({ status: 'success', data: [] });
  }
  
  try {
    const { data, error } = await supabase
      .from('pii_events')
      .select('*')
      .order('timestamp', { ascending: false })
      .limit(100);
    
    if (error) {
      console.error('Error fetching PII events:', error);
      // Handle table not found error specifically
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'PII events table not found in database',
          details: 'Please run the database initialization script',
          code: 'TABLE_NOT_FOUND',
          supabaseError: error
        });
      }
      return res.status(500).json({ status: 'error', message: 'Failed to fetch PII events', details: error.message });
    }
    
    // Convert snake_case to camelCase for frontend
    const camelCaseData = data.map(convertToCamelCase);
    res.json({ status: 'success', data: camelCaseData });
  } catch (error) {
    console.error('Error fetching PII events:', error);
    res.status(500).json({ status: 'error', message: 'Internal server error', details: error.message });
  }
});

// Create a new PII event
app.post('/api/pii-events', async (req, res) => {
  if (!supabase) {
    console.error('Supabase is not available, returning success without storing');
    return res.json({ status: 'success', message: 'Supabase unavailable, event not stored' });
  }
  
  try {
    const eventData = req.body;
    
    console.log('Received PII event data:', JSON.stringify(eventData, null, 2));
    
    // Validate required fields
    if (!eventData.id || !eventData.timestamp || !eventData.url) {
      return res.status(400).json({ 
        status: 'error', 
        message: 'Missing required fields: id, timestamp, url',
        receivedData: {
          hasId: !!eventData.id,
          hasTimestamp: !!eventData.timestamp,
          hasUrl: !!eventData.url,
          id: eventData.id,
          timestamp: eventData.timestamp,
          url: eventData.url
        }
      });
    }
    
    // Convert camelCase to snake_case for database (with special handling for pii_events table)
    const snakeCaseData = convertToSnakeCase(eventData, 'pii_events');
    
    console.log('Converted data for database:', JSON.stringify(snakeCaseData, null, 2));
    
    const { data, error } = await supabase
      .from('pii_events')
      .upsert(snakeCaseData, { onConflict: 'id' });
    
    if (error) {
      console.error('Error creating PII event:', error);
      // Handle table not found error specifically
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'PII events table not found in database',
          details: 'Please run the database initialization script',
          code: 'TABLE_NOT_FOUND',
          supabaseError: error
        });
      }
      // Handle column not found error specifically
      if (error.code === 'PGRST204') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'Column not found in database table',
          details: error.message,
          code: 'COLUMN_NOT_FOUND',
          supabaseError: error
        });
      }
      // Handle invalid input syntax error specifically
      if (error.code === '22P02') {
        return res.status(400).json({ 
          status: 'error', 
          message: 'Invalid input syntax',
          details: error.message,
          code: 'INVALID_INPUT',
          supabaseError: error
        });
      }
      return res.status(500).json({ 
        status: 'error', 
        message: 'Failed to create PII event', 
        details: error.message,
        code: error.code,
        supabaseError: error
      });
    }
    
    // Convert snake_case back to camelCase for response
    const camelCaseData = convertToCamelCase(data);
    res.status(201).json({ status: 'success', data: camelCaseData });
  } catch (error) {
    console.error('Error creating PII event:', error);
    res.status(500).json({ 
      status: 'error', 
      message: 'Internal server error', 
      details: error.message,
      stack: error.stack
    });
  }
});

// Get a specific PII event by ID
app.get('/api/pii-events/:id', async (req, res) => {
  if (!supabase) {
    console.error('Supabase is not available');
    return res.status(500).json({ 
      status: 'error', 
      message: 'Supabase is not configured or unavailable',
      details: 'Database functionality is disabled'
    });
  }
  
  try {
    const { id } = req.params;
    
    const { data, error } = await supabase
      .from('pii_events')
      .select('*')
      .eq('id', id)
      .single();
    
    if (error) {
      console.error('Error fetching PII event:', error);
      // Handle table not found error specifically
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'PII events table not found in database',
          details: 'Please run the database initialization script',
          code: 'TABLE_NOT_FOUND'
        });
      }
      return res.status(500).json({ status: 'error', message: 'Failed to fetch PII event', details: error.message });
    }
    
    if (!data) {
      return res.status(404).json({ status: 'error', message: 'PII event not found' });
    }
    
    // Convert snake_case to camelCase for frontend
    const camelCaseData = convertToCamelCase(data);
    res.json({ status: 'success', data: camelCaseData });
  } catch (error) {
    console.error('Error fetching PII event:', error);
    res.status(500).json({ status: 'error', message: 'Internal server error', details: error.message });
  }
});

// Delete a PII event by ID
app.delete('/api/pii-events/:id', async (req, res) => {
  if (!supabase) {
    console.error('Supabase is not available');
    return res.status(500).json({ 
      status: 'error', 
      message: 'Supabase is not configured or unavailable',
      details: 'Database functionality is disabled'
    });
  }
  
  try {
    const { id } = req.params;
    
    const { data, error } = await supabase
      .from('pii_events')
      .delete()
      .eq('id', id);
    
    if (error) {
      console.error('Error deleting PII event:', error);
      // Handle table not found error specifically
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'PII events table not found in database',
          details: 'Please run the database initialization script',
          code: 'TABLE_NOT_FOUND'
        });
      }
      return res.status(500).json({ status: 'error', message: 'Failed to delete PII event', details: error.message });
    }
    
    res.json({ status: 'success', message: 'PII event deleted successfully' });
  } catch (error) {
    console.error('Error deleting PII event:', error);
    res.status(500).json({ status: 'error', message: 'Internal server error', details: error.message });
  }
});

// API Routes for Document Processing

// Get all document processing records
app.get('/api/documents', async (req, res) => {
  if (!supabase) {
    console.error('Supabase is not available, returning empty array');
    return res.json({ status: 'success', data: [] });
  }
  
  try {
    const { data, error } = await supabase
      .from('document_processing')
      .select('*')
      .order('processing_timestamp', { ascending: false })
      .limit(100);
    
    if (error) {
      console.error('Error fetching document records:', error);
      // Handle table not found error specifically
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'Document processing table not found in database',
          details: 'Please run the database initialization script',
          code: 'TABLE_NOT_FOUND',
          supabaseError: error
        });
      }
      return res.status(500).json({ status: 'error', message: 'Failed to fetch document records', details: error.message });
    }
    
    // Convert snake_case to camelCase for frontend
    const camelCaseData = data.map(convertToCamelCase);
    res.json({ status: 'success', data: camelCaseData });
  } catch (error) {
    console.error('Error fetching document records:', error);
    res.status(500).json({ status: 'error', message: 'Internal server error', details: error.message });
  }
});

// Create a new document processing record
app.post('/api/documents', async (req, res) => {
  if (!supabase) {
    console.error('Supabase is not available, returning success without storing');
    return res.json({ status: 'success', message: 'Supabase unavailable, document not stored' });
  }
  
  try {
    const docData = req.body;
    
    console.log('Received document data:', JSON.stringify(docData, null, 2));
    
    // Validate required fields
    if (!docData.id || !docData.filename) {
      return res.status(400).json({ 
        status: 'error', 
        message: 'Missing required fields: id, filename',
        receivedData: {
          hasId: !!docData.id,
          hasFilename: !!docData.filename,
          id: docData.id,
          filename: docData.filename
        }
      });
    }
    
    // Convert camelCase to snake_case for database (with special handling for document_processing table)
    const snakeCaseData = convertToSnakeCase(docData, 'document_processing');
    
    console.log('Converted data for database:', JSON.stringify(snakeCaseData, null, 2));
    
    const { data, error } = await supabase
      .from('document_processing')
      .upsert(snakeCaseData, { onConflict: 'id' });
    
    if (error) {
      console.error('Error creating document record:', error);
      // Handle table not found error specifically
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'Document processing table not found in database',
          details: 'Please run the database initialization script',
          code: 'TABLE_NOT_FOUND',
          supabaseError: error
        });
      }
      // Handle column not found error specifically
      if (error.code === 'PGRST204') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'Column not found in database table',
          details: error.message,
          code: 'COLUMN_NOT_FOUND',
          supabaseError: error
        });
      }
      // Handle invalid input syntax error specifically
      if (error.code === '22P02') {
        return res.status(400).json({ 
          status: 'error', 
          message: 'Invalid input syntax',
          details: error.message,
          code: 'INVALID_INPUT',
          supabaseError: error
        });
      }
      return res.status(500).json({ 
        status: 'error', 
        message: 'Failed to create document record', 
        details: error.message,
        code: error.code,
        supabaseError: error
      });
    }
    
    // Convert snake_case back to camelCase for response
    const camelCaseData = convertToCamelCase(data);
    res.status(201).json({ status: 'success', data: camelCaseData });
  } catch (error) {
    console.error('Error creating document record:', error);
    res.status(500).json({ 
      status: 'error', 
      message: 'Internal server error', 
      details: error.message,
      stack: error.stack
    });
  }
});

// Get a specific document record by ID
app.get('/api/documents/:id', async (req, res) => {
  if (!supabase) {
    console.error('Supabase is not available');
    return res.status(500).json({ 
      status: 'error', 
      message: 'Supabase is not configured or unavailable',
      details: 'Database functionality is disabled'
    });
  }
  
  try {
    const { id } = req.params;
    
    const { data, error } = await supabase
      .from('document_processing')
      .select('*')
      .eq('id', id)
      .single();
      
    if (error) {
      console.error('Error fetching document record:', error);
      // Handle table not found error specifically
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'Document processing table not found in database',
          details: 'Please run the database initialization script',
          code: 'TABLE_NOT_FOUND'
        });
      }
      return res.status(500).json({ status: 'error', message: 'Failed to fetch document record', details: error.message });
    }
    
    if (!data) {
      return res.status(404).json({ status: 'error', message: 'Document record not found' });
    }
    
    // Convert snake_case to camelCase for frontend
    const camelCaseData = convertToCamelCase(data);
    res.json({ status: 'success', data: camelCaseData });
  } catch (error) {
    console.error('Error fetching document record:', error);
    res.status(500).json({ status: 'error', message: 'Internal server error', details: error.message });
  }
});

// Delete a document record by ID
app.delete('/api/documents/:id', async (req, res) => {
  if (!supabase) {
    console.error('Supabase is not available');
    return res.status(500).json({ 
      status: 'error', 
      message: 'Supabase is not configured or unavailable',
      details: 'Database functionality is disabled'
    });
  }
  
  try {
    const { id } = req.params;
    
    const { data, error } = await supabase
      .from('document_processing')
      .delete()
      .eq('id', id);
      
    if (error) {
      console.error('Error deleting document record:', error);
      // Handle table not found error specifically
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'Document processing table not found in database',
          details: 'Please run the database initialization script',
          code: 'TABLE_NOT_FOUND'
        });
      }
      return res.status(500).json({ status: 'error', message: 'Failed to delete document record', details: error.message });
    }
    
    res.json({ status: 'success', message: 'Document record deleted successfully' });
  } catch (error) {
    console.error('Error deleting document record:', error);
    res.status(500).json({ status: 'error', message: 'Internal server error', details: error.message });
  }
});

// Statistics endpoint
app.get('/api/stats', async (req, res) => {
  if (!supabase) {
    console.error('Supabase is not available');
    return res.status(500).json({ 
      status: 'error', 
      message: 'Supabase is not configured or unavailable',
      details: 'Database functionality is disabled'
    });
  }
  
  try {
    // Get total PII events count
    const { count: piiEventsCount, error: piiError } = await supabase
      .from('pii_events')
      .select('*', { count: 'exact', head: true });
      
    if (piiError) {
      console.error('Error counting PII events:', piiError);
      // Handle table not found error specifically
      if (piiError.code === '42P01' || piiError.code === 'PGRST205') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'PII events table not found in database',
          details: 'Please run the database initialization script',
          code: 'TABLE_NOT_FOUND'
        });
      }
      return res.status(500).json({ status: 'error', message: 'Failed to count PII events', details: piiError.message });
    }
    
    // Get total document processing count
    const { count: documentsCount, error: docError } = await supabase
      .from('document_processing')
      .select('*', { count: 'exact', head: true });
      
    if (docError) {
      console.error('Error counting document records:', docError);
      // Handle table not found error specifically
      if (docError.code === '42P01' || docError.code === 'PGRST205') {
        return res.status(404).json({ 
          status: 'error', 
          message: 'Document processing table not found in database',
          details: 'Please run the database initialization script',
          code: 'TABLE_NOT_FOUND'
        });
      }
      return res.status(500).json({ status: 'error', message: 'Failed to count document records', details: docError.message });
    }
    
    res.json({
      status: 'success',
      data: {
        piiEventsCount: piiEventsCount || 0,
        documentsCount: documentsCount || 0
      }
    });
  } catch (error) {
    console.error('Error fetching statistics:', error);
    res.status(500).json({ status: 'error', message: 'Internal server error', details: error.message });
  }
});

// Document Chat API Routes

// Store document content for chat functionality
const documentStore = new Map(); // In-memory storage for document content (use database in production)

// Upload and process document for chat
app.post('/api/document-chat/upload', async (req, res) => {
  try {
    const { documentId, filename, content } = req.body;
    
    if (!documentId || !filename || !content) {
      return res.status(400).json({ 
        status: 'error', 
        message: 'Missing required fields: documentId, filename, content' 
      });
    }
    
    // Store document content for chat access
    documentStore.set(documentId, {
      id: documentId,
      filename: filename,
      content: content,
      timestamp: new Date().toISOString()
    });
    
    console.log(`Document uploaded for chat: ${filename} (ID: ${documentId})`);
    
    res.json({ 
      status: 'success', 
      message: 'Document uploaded and processed for chat',
      documentId: documentId
    });
  } catch (error) {
    console.error('Error uploading document for chat:', error);
    res.status(500).json({ 
      status: 'error', 
      message: 'Failed to upload document for chat',
      details: error.message 
    });
  }
});

// Generate document summary
app.post('/api/document-chat/summary', async (req, res) => {
  if (!geminiModel) {
    return res.status(500).json({ 
      status: 'error', 
      message: 'Gemini API is not configured',
      details: 'Please set GEMINI_API_KEY in environment variables'
    });
  }
  
  try {
    const { documentId, content } = req.body;
    
    if (!documentId && !content) {
      return res.status(400).json({ 
        status: 'error', 
        message: 'Either documentId or content is required' 
      });
    }
    
    // Get content from store if only documentId provided
    let documentContent = content;
    if (!documentContent && documentId) {
      const doc = documentStore.get(documentId);
      if (!doc) {
        return res.status(404).json({ 
          status: 'error', 
          message: 'Document not found' 
        });
      }
      documentContent = doc.content;
    }
    
    // Truncate content if too long (Gemini has token limits)
    const maxContentLength = 30000; // Approximately 7500 tokens
    if (documentContent.length > maxContentLength) {
      documentContent = documentContent.substring(0, maxContentLength) + '... [Content truncated]';
    }
    
    // Generate summary using Gemini
    const prompt = `Please provide a comprehensive summary of the following document content. Focus on the main points, key information, and important details:\n\n${documentContent}`;
      
    console.log('Generating summary with Gemini 1.5 Flash...');
    const result = await geminiModel.generateContent(prompt);
    const response = await result.response;
    const summary = response.text();
      
    res.json({ 
      status: 'success', 
      summary: summary,
      documentId: documentId
    });
  } catch (error) {
    console.error('Error generating document summary:', error);
    // Return 200 status with error details to prevent frontend errors
    res.status(200).json({ 
      status: 'error', 
      message: 'Failed to generate document summary with AI. Using fallback response.',
      details: error.message,
      summary: "I'm sorry, but I'm currently unable to generate a summary. The AI service may be temporarily unavailable or you may need to check your API key. Please try again later."
    });
  }
});

// Chat with document
app.post('/api/document-chat/query', async (req, res) => {
  if (!geminiModel) {
    return res.status(500).json({ 
      status: 'error', 
      message: 'Gemini API is not configured',
      details: 'Please set GEMINI_API_KEY in environment variables'
    });
  }
  
  try {
    const { documentId, query, content } = req.body;
    
    if (!query) {
      return res.status(400).json({ 
        status: 'error', 
        message: 'Query is required' 
      });
    }
    
    if (!documentId && !content) {
      return res.status(400).json({ 
        status: 'error', 
        message: 'Either documentId or content is required' 
      });
    }
    
    // Get content from store if only documentId provided
    let documentContent = content;
    if (!documentContent && documentId) {
      const doc = documentStore.get(documentId);
      if (!doc) {
        return res.status(404).json({ 
          status: 'error', 
          message: 'Document not found' 
        });
      }
      documentContent = doc.content;
    }
    
    // Truncate content if too long (Gemini has token limits)
    const maxContentLength = 30000; // Approximately 7500 tokens
    if (documentContent.length > maxContentLength) {
      documentContent = documentContent.substring(0, maxContentLength) + '... [Content truncated]';
    }
    
    // Generate response using Gemini with document context
    const prompt = `Based on the following document content, please answer the question: "${query}"

Document content:
${documentContent}

Please provide a clear, accurate, and helpful answer based on the document content.`;
      
    console.log('Processing query with Gemini 2.0 Flash...');
    const result = await geminiModel.generateContent(prompt);
    const response = await result.response;
    const answer = response.text();
      
    res.json({ 
      status: 'success', 
      answer: answer,
      documentId: documentId,
      query: query
    });
  } catch (error) {
    console.error('Error processing document query:', error);
    // Return 200 status with error details to prevent frontend errors
    res.status(200).json({ 
      status: 'error', 
      message: 'Failed to process document query with AI. Using fallback response.',
      details: error.message,
      answer: "I'm sorry, but I'm currently unable to process your query. The AI service may be temporarily unavailable or you may need to check your API key. Please try again later."
    });
  }
});

// Get stored document info
app.get('/api/document-chat/:documentId', (req, res) => {
  const { documentId } = req.params;
  
  const doc = documentStore.get(documentId);
  if (!doc) {
    return res.status(404).json({ 
      status: 'error', 
      message: 'Document not found' 
    });
  }
  
  res.json({ 
    status: 'success', 
    data: doc
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`AI Prompt Guardian backend server running on port ${PORT}`);
  console.log(`Health check endpoint: http://localhost:${PORT}/health`);
  console.log(`Gemini AI: ${geminiModel ? 'Enabled (gemini-2.5-flash)' : 'Disabled - GEMINI_API_KEY not set'}`);
});

module.exports = app;