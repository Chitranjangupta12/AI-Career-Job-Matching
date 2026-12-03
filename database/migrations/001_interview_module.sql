-- ==========================================================
-- Migration 001: AI-Powered Interview Preparation & Mock Interview Module
-- Safe, idempotent migration (preserves all existing tables and data)
-- ==========================================================

CREATE TABLE IF NOT EXISTS interview_questions (
    id SERIAL PRIMARY KEY,
    role VARCHAR(150) NOT NULL,
    prep_track VARCHAR(100) NOT NULL DEFAULT 'Technical',
    category VARCHAR(100) NOT NULL,
    difficulty VARCHAR(50) NOT NULL CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
    company_tag VARCHAR(100),
    topic VARCHAR(120) NOT NULL,
    question_text TEXT NOT NULL,
    expected_answer TEXT NOT NULL,
    key_points JSONB DEFAULT '[]'::jsonb,
    explanation TEXT,
    follow_up_questions JSONB DEFAULT '[]'::jsonb,
    is_ai_generated BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(role, category, question_text)
);

CREATE TABLE IF NOT EXISTS interview_sessions (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    target_role VARCHAR(150) NOT NULL,
    company_name VARCHAR(150),
    interview_type VARCHAR(50) NOT NULL CHECK (interview_type IN ('Technical', 'HR', 'Mixed', 'Company-Specific')),
    difficulty VARCHAR(50) NOT NULL CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes IN (10, 20, 30)),
    mode VARCHAR(20) DEFAULT 'text' CHECK (mode IN ('text', 'voice', 'hybrid')),
    status VARCHAR(30) DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
    ai_provider_mode VARCHAR(50) DEFAULT 'nlp_rubric_fallback',
    total_questions INTEGER DEFAULT 0,
    answered_questions INTEGER DEFAULT 0,
    current_question_index INTEGER DEFAULT 0,
    personalization_context JSONB DEFAULT '{}'::jsonb,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS interview_session_questions (
    id SERIAL PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    question_id INTEGER REFERENCES interview_questions(id) ON DELETE SET NULL,
    turn_order INTEGER NOT NULL,
    is_follow_up BOOLEAN DEFAULT FALSE,
    parent_turn_id INTEGER REFERENCES interview_session_questions(id) ON DELETE SET NULL,
    question_text TEXT NOT NULL,
    category VARCHAR(100),
    topic VARCHAR(120),
    difficulty VARCHAR(50),
    expected_answer TEXT,
    key_points JSONB DEFAULT '[]'::jsonb,
    asked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS interview_answers (
    id SERIAL PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    session_question_id INTEGER UNIQUE NOT NULL REFERENCES interview_session_questions(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    answer_text TEXT NOT NULL,
    input_mode VARCHAR(20) DEFAULT 'text' CHECK (input_mode IN ('text', 'voice')),
    response_time_seconds INTEGER DEFAULT 0,
    score NUMERIC(4,2) DEFAULT 0.0,
    technical_correctness NUMERIC(4,2) DEFAULT 0.0,
    relevance_score NUMERIC(4,2) DEFAULT 0.0,
    completeness_score NUMERIC(4,2) DEFAULT 0.0,
    clarity_score NUMERIC(4,2) DEFAULT 0.0,
    problem_solving_score NUMERIC(4,2) DEFAULT 0.0,
    communication_score NUMERIC(4,2) DEFAULT 0.0,
    evaluation_data JSONB DEFAULT '{}'::jsonb,
    submitted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS interview_reports (
    id SERIAL PRIMARY KEY,
    session_id INTEGER UNIQUE NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    overall_score NUMERIC(5,2) DEFAULT 0.0,
    technical_knowledge_score NUMERIC(5,2) DEFAULT 0.0,
    communication_clarity_score NUMERIC(5,2) DEFAULT 0.0,
    problem_solving_score NUMERIC(5,2) DEFAULT 0.0,
    strong_areas JSONB DEFAULT '[]'::jsonb,
    weak_areas JSONB DEFAULT '[]'::jsonb,
    incorrect_questions JSONB DEFAULT '[]'::jsonb,
    recommended_topics JSONB DEFAULT '[]'::jsonb,
    preparation_suggestions JSONB DEFAULT '[]'::jsonb,
    question_wise_evaluation JSONB DEFAULT '[]'::jsonb,
    ai_provider_mode VARCHAR(50) DEFAULT 'nlp_rubric_fallback',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS practice_progress (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES interview_questions(id) ON DELETE CASCADE,
    answer_text TEXT,
    score NUMERIC(4,2),
    evaluation_data JSONB DEFAULT '{}'::jsonb,
    practiced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_interview_questions_role ON interview_questions(role);
CREATE INDEX IF NOT EXISTS idx_interview_questions_track ON interview_questions(prep_track);
CREATE INDEX IF NOT EXISTS idx_interview_questions_category ON interview_questions(category);
CREATE INDEX IF NOT EXISTS idx_interview_questions_difficulty ON interview_questions(difficulty);
CREATE INDEX IF NOT EXISTS idx_interview_questions_topic ON interview_questions(topic);
CREATE INDEX IF NOT EXISTS idx_interview_sessions_student ON interview_sessions(student_id);
CREATE INDEX IF NOT EXISTS idx_interview_sessions_status ON interview_sessions(status);
CREATE INDEX IF NOT EXISTS idx_interview_sq_session ON interview_session_questions(session_id);
CREATE INDEX IF NOT EXISTS idx_interview_answers_session ON interview_answers(session_id);
CREATE INDEX IF NOT EXISTS idx_interview_reports_student ON interview_reports(student_id);
CREATE INDEX IF NOT EXISTS idx_practice_progress_student ON practice_progress(student_id);
