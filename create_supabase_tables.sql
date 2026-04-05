-- Supabase Tables Creation Script for AI Prompt Guardian

-- Create pii_events table
CREATE TABLE IF NOT EXISTS pii_events (
  id BIGINT PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL,
  url TEXT,
  pii_data JSONB,
  prompt TEXT,
  user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create document_processing table
CREATE TABLE IF NOT EXISTS document_processing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename TEXT NOT NULL,
  file_size INTEGER,
  processing_timestamp TIMESTAMPTZ DEFAULT NOW(),
  pii_detected BOOLEAN,
  pii_types JSONB,
  masked_content TEXT,
  user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create security_settings table
CREATE TABLE IF NOT EXISTS security_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key TEXT UNIQUE NOT NULL,
  setting_value BOOLEAN NOT NULL,
  description TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_pii_events_timestamp ON pii_events(timestamp);
CREATE INDEX IF NOT EXISTS idx_document_processing_timestamp ON document_processing(processing_timestamp);
CREATE INDEX IF NOT EXISTS idx_security_settings_key ON security_settings(setting_key);

-- Insert default security settings
INSERT INTO security_settings (setting_key, setting_value, description) 
VALUES 
  ('pii_detection_enabled', true, 'Enable PII detection in prompts'),
  ('pii_blocking_enabled', false, 'Block prompts containing PII')
ON CONFLICT (setting_key) DO NOTHING;

-- Grant necessary permissions
GRANT ALL ON TABLE pii_events TO authenticated;
GRANT ALL ON TABLE document_processing TO authenticated;
GRANT ALL ON TABLE security_settings TO authenticated;

-- Enable RLS (Row Level Security)
ALTER TABLE pii_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_processing ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_settings ENABLE ROW LEVEL SECURITY;

-- Create policies for RLS
CREATE POLICY "Users can view their own PII events" ON pii_events
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own PII events" ON pii_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view their own document processing records" ON document_processing
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own document processing records" ON document_processing
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view security settings" ON security_settings
  FOR SELECT USING (true);

CREATE POLICY "Admins can update security settings" ON security_settings
  FOR UPDATE USING (auth.uid() IN (SELECT id FROM auth.users WHERE role = 'admin'));