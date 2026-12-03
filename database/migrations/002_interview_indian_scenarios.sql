-- ==========================================================
-- Migration 002: Indian Voice, Hindi Assistance, Scenario Preferences & Extended Report Metrics
-- Safe, non-destructive migration (preserves existing data)
-- ==========================================================

-- Expand allowed interview_type values on interview_sessions
ALTER TABLE interview_sessions
  DROP CONSTRAINT IF EXISTS interview_sessions_interview_type_check;

ALTER TABLE interview_sessions
  ADD CONSTRAINT interview_sessions_interview_type_check
  CHECK (interview_type IN (
    'Technical',
    'HR',
    'Behavioural',
    'Coding',
    'Aptitude',
    'Project-Based',
    'Mixed',
    'Company-Specific'
  ));

-- Add scenario, language, Hindi assistance, and voice preference columns
ALTER TABLE interview_sessions
  ADD COLUMN IF NOT EXISTS interview_language VARCHAR(50) DEFAULT 'English',
  ADD COLUMN IF NOT EXISTS hindi_assistance_mode VARCHAR(80) DEFAULT 'English + Hindi Explanation',
  ADD COLUMN IF NOT EXISTS interview_style VARCHAR(80) DEFAULT 'Friendly Interviewer',
  ADD COLUMN IF NOT EXISTS company_scenario VARCHAR(80) DEFAULT 'General Fresher Interview',
  ADD COLUMN IF NOT EXISTS voice_preference VARCHAR(80) DEFAULT 'Device Default';

-- Add relevance, completeness, and optional Hindi feedback to interview_reports
ALTER TABLE interview_reports
  ADD COLUMN IF NOT EXISTS answer_relevance_score NUMERIC(5,2) DEFAULT 0.0,
  ADD COLUMN IF NOT EXISTS answer_completeness_score NUMERIC(5,2) DEFAULT 0.0,
  ADD COLUMN IF NOT EXISTS feedback_hindi TEXT;
