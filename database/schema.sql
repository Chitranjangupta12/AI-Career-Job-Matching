-- ==========================================================
-- AI-Powered Career Guidance & Intelligent Job Matching System
-- PostgreSQL Database Schema
-- ==========================================================

DROP TABLE IF EXISTS practice_progress CASCADE;
DROP TABLE IF EXISTS interview_reports CASCADE;
DROP TABLE IF EXISTS interview_answers CASCADE;
DROP TABLE IF EXISTS interview_session_questions CASCADE;
DROP TABLE IF EXISTS interview_sessions CASCADE;
DROP TABLE IF EXISTS interview_questions CASCADE;
DROP TABLE IF EXISTS job_recommendations CASCADE;
DROP TABLE IF EXISTS career_recommendations CASCADE;
DROP TABLE IF EXISTS career_skills CASCADE;
DROP TABLE IF EXISTS career_roles CASCADE;
DROP TABLE IF EXISTS applications CASCADE;
DROP TABLE IF EXISTS job_skills CASCADE;
DROP TABLE IF EXISTS jobs CASCADE;
DROP TABLE IF EXISTS resumes CASCADE;
DROP TABLE IF EXISTS student_projects CASCADE;
DROP TABLE IF EXISTS student_experience CASCADE;
DROP TABLE IF EXISTS student_education CASCADE;
DROP TABLE IF EXISTS student_skills CASCADE;
DROP TABLE IF EXISTS skills CASCADE;
DROP TABLE IF EXISTS recruiter_profiles CASCADE;
DROP TABLE IF EXISTS student_profiles CASCADE;
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('student', 'recruiter', 'admin')),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE student_profiles (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    headline VARCHAR(255),
    phone VARCHAR(50),
    location VARCHAR(100),
    bio TEXT,
    education_level VARCHAR(100),
    major VARCHAR(150),
    experience_years NUMERIC(4,1) DEFAULT 0.0,
    interests TEXT,
    github_url VARCHAR(255),
    linkedin_url VARCHAR(255),
    portfolio_url VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE recruiter_profiles (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    company_name VARCHAR(255) NOT NULL,
    company_website VARCHAR(255),
    company_description TEXT,
    designation VARCHAR(150),
    company_logo VARCHAR(255),
    location VARCHAR(150),
    industry VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE skills (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    category VARCHAR(100) DEFAULT 'Technical',
    normalized_name VARCHAR(100) NOT NULL
);

CREATE TABLE student_skills (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    skill_id INTEGER NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    proficiency_level VARCHAR(50) DEFAULT 'Intermediate' CHECK (proficiency_level IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')),
    years_of_experience NUMERIC(4,1) DEFAULT 0.0,
    UNIQUE(student_id, skill_id)
);

CREATE TABLE student_education (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    institution VARCHAR(255) NOT NULL,
    degree VARCHAR(150) NOT NULL,
    field_of_study VARCHAR(150),
    start_year INTEGER,
    end_year INTEGER,
    grade VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE student_experience (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    company VARCHAR(255) NOT NULL,
    location VARCHAR(150),
    start_date DATE,
    end_date DATE,
    is_current BOOLEAN DEFAULT FALSE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE student_projects (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    technologies TEXT,
    project_url VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE resumes (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size INTEGER,
    mime_type VARCHAR(100),
    raw_text TEXT,
    parsed_data JSONB,
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE jobs (
    id SERIAL PRIMARY KEY,
    recruiter_id INTEGER NOT NULL REFERENCES recruiter_profiles(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    company_name VARCHAR(255) NOT NULL,
    location VARCHAR(150) NOT NULL,
    job_type VARCHAR(50) DEFAULT 'Full-Time' CHECK (job_type IN ('Full-Time', 'Part-Time', 'Contract', 'Internship', 'Remote')),
    experience_level VARCHAR(50) DEFAULT 'Mid-Level' CHECK (experience_level IN ('Entry-Level', 'Junior', 'Mid-Level', 'Senior', 'Lead')),
    min_exp_years NUMERIC(4,1) DEFAULT 0.0,
    education_required VARCHAR(150) DEFAULT 'Bachelor''s Degree',
    salary_range VARCHAR(100),
    description TEXT NOT NULL,
    responsibilities TEXT,
    benefits TEXT,
    status VARCHAR(50) DEFAULT 'Active' CHECK (status IN ('Active', 'Closed', 'Draft')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE job_skills (
    id SERIAL PRIMARY KEY,
    job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    skill_id INTEGER NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    is_required BOOLEAN DEFAULT TRUE,
    UNIQUE(job_id, skill_id)
);

CREATE TABLE applications (
    id SERIAL PRIMARY KEY,
    job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    resume_id INTEGER REFERENCES resumes(id) ON DELETE SET NULL,
    match_score NUMERIC(5,2) DEFAULT 0.0,
    match_details JSONB,
    cover_letter TEXT,
    status VARCHAR(50) DEFAULT 'Applied' CHECK (status IN ('Applied', 'Under Review', 'Shortlisted', 'Rejected', 'Selected')),
    applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(job_id, student_id)
);

CREATE TABLE career_roles (
    id SERIAL PRIMARY KEY,
    title VARCHAR(150) UNIQUE NOT NULL,
    description TEXT NOT NULL,
    avg_salary VARCHAR(100),
    industry VARCHAR(100) DEFAULT 'Technology',
    growth_rate VARCHAR(50) DEFAULT 'High',
    icon VARCHAR(50) DEFAULT 'Code'
);

CREATE TABLE career_skills (
    id SERIAL PRIMARY KEY,
    career_role_id INTEGER NOT NULL REFERENCES career_roles(id) ON DELETE CASCADE,
    skill_id INTEGER NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    importance_weight NUMERIC(3,2) DEFAULT 1.0,
    is_core BOOLEAN DEFAULT TRUE,
    UNIQUE(career_role_id, skill_id)
);

CREATE TABLE career_recommendations (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    career_role_id INTEGER NOT NULL REFERENCES career_roles(id) ON DELETE CASCADE,
    score NUMERIC(5,2) NOT NULL,
    matched_skills JSONB DEFAULT '[]'::jsonb,
    missing_skills JSONB DEFAULT '[]'::jsonb,
    explanation TEXT,
    recommended_skills JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE job_recommendations (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    match_score NUMERIC(5,2) NOT NULL,
    matched_skills JSONB DEFAULT '[]'::jsonb,
    missing_skills JSONB DEFAULT '[]'::jsonb,
    explanation TEXT,
    score_breakdown JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_student_profiles_user_id ON student_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_recruiter_profiles_user_id ON recruiter_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_skills_normalized_name ON skills(normalized_name);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_recruiter_id ON jobs(recruiter_id);
CREATE INDEX IF NOT EXISTS idx_applications_job_id ON applications(job_id);
CREATE INDEX IF NOT EXISTS idx_applications_student_id ON applications(student_id);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_career_skills_role_id ON career_skills(career_role_id);

-- ==========================================================
-- Interview Preparation & Mock Interview Module Tables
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
    interview_type VARCHAR(50) NOT NULL CHECK (interview_type IN ('Technical', 'HR', 'Behavioural', 'Coding', 'Aptitude', 'Project-Based', 'Mixed', 'Company-Specific')),
    difficulty VARCHAR(50) NOT NULL CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes IN (10, 20, 30)),
    mode VARCHAR(20) DEFAULT 'text' CHECK (mode IN ('text', 'voice', 'hybrid')),
    interview_language VARCHAR(50) DEFAULT 'English',
    hindi_assistance_mode VARCHAR(80) DEFAULT 'English + Hindi Explanation',
    interview_style VARCHAR(80) DEFAULT 'Friendly Interviewer',
    company_scenario VARCHAR(80) DEFAULT 'General Fresher Interview',
    voice_preference VARCHAR(80) DEFAULT 'Device Default',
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
    answer_relevance_score NUMERIC(5,2) DEFAULT 0.0,
    answer_completeness_score NUMERIC(5,2) DEFAULT 0.0,
    communication_clarity_score NUMERIC(5,2) DEFAULT 0.0,
    problem_solving_score NUMERIC(5,2) DEFAULT 0.0,
    strong_areas JSONB DEFAULT '[]'::jsonb,
    weak_areas JSONB DEFAULT '[]'::jsonb,
    incorrect_questions JSONB DEFAULT '[]'::jsonb,
    recommended_topics JSONB DEFAULT '[]'::jsonb,
    preparation_suggestions JSONB DEFAULT '[]'::jsonb,
    question_wise_evaluation JSONB DEFAULT '[]'::jsonb,
    feedback_hindi TEXT,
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

