from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


# ---------------------------------------------------------
# Resume Parsing Schemas
# ---------------------------------------------------------
class ParsedEducation(BaseModel):
    degree: Optional[str] = None
    institution: Optional[str] = None
    year: Optional[str] = None
    grade: Optional[str] = None

class ParsedExperience(BaseModel):
    title: Optional[str] = None
    company: Optional[str] = None
    duration: Optional[str] = None
    description: Optional[str] = None

class ParsedProject(BaseModel):
    title: Optional[str] = None
    technologies: List[str] = []
    description: Optional[str] = None

class ResumeParseResponse(BaseModel):
    success: bool
    skills: List[str] = []
    technical_skills: List[str] = []
    soft_skills: List[str] = []
    education: List[ParsedEducation] = []
    experience: List[ParsedExperience] = []
    projects: List[ParsedProject] = []
    certifications: List[str] = []
    experience_years_estimated: float = 0.0
    raw_text: str = ""
    summary: Optional[str] = None


# ---------------------------------------------------------
# Job Matching Schemas (Explainable 60 / 20 / 10 / 10)
# ---------------------------------------------------------
class CandidateProfileInput(BaseModel):
    skills: List[str] = []
    experience_years: float = 0.0
    education_level: Optional[str] = "Bachelor's"
    major: Optional[str] = None
    projects: List[str] = []
    bio: Optional[str] = None

class JobRequirementInput(BaseModel):
    title: str
    required_skills: List[str] = []
    preferred_skills: List[str] = []
    min_exp_years: float = 0.0
    education_required: Optional[str] = "Bachelor's"
    description: Optional[str] = ""

class ScoreBreakdown(BaseModel):
    skill_score: float = Field(..., description="Out of 60%")
    experience_score: float = Field(..., description="Out of 20%")
    education_score: float = Field(..., description="Out of 10%")
    project_score: float = Field(..., description="Out of 10%")
    total_score: float = Field(..., description="Overall match percentage out of 100%")

class JobMatchResponse(BaseModel):
    match_percentage: float
    breakdown: ScoreBreakdown
    matched_skills: List[str] = []
    missing_skills: List[str] = []
    preferred_matched: List[str] = []
    explanation: str
    recommendation_verdict: str


# ---------------------------------------------------------
# Career Recommendation Schemas
# ---------------------------------------------------------
class CareerRecommendationItem(BaseModel):
    role_id: int
    title: str
    category: str
    match_score: float
    avg_salary: str
    growth_rate: str
    matched_skills: List[str] = []
    missing_skills: List[str] = []
    recommended_skills: List[str] = []
    explanation: str
    roadmap: List[str] = []

class CareerRecommendationResponse(BaseModel):
    candidate_skills: List[str]
    top_recommendations: List[CareerRecommendationItem]


# ---------------------------------------------------------
# Skill Gap Analysis Schemas
# ---------------------------------------------------------
class SkillGapRequest(BaseModel):
    candidate_skills: List[str]
    target_role_or_job_title: Optional[str] = None
    target_skills: List[str] = []

class SkillGapResponse(BaseModel):
    target: str
    overall_readiness: float
    strong_skills: List[str] = []
    moderate_skills: List[str] = []
    missing_skills: List[str] = []
    recommended_to_learn: List[str] = []
    action_plan: List[str] = []


# ---------------------------------------------------------
# AI Interview Preparation & Mock Interview Schemas
# ---------------------------------------------------------
class InterviewQuestionItem(BaseModel):
    id: Optional[int] = None
    role: str
    prep_track: str = "Technical"
    category: str
    difficulty: str
    company_tag: Optional[str] = None
    topic: str
    question_text: str
    expected_answer: str
    key_points: List[str] = []
    explanation: Optional[str] = ""
    follow_up_questions: List[str] = []
    personalization_reason: Optional[str] = None


class InterviewPlanRequest(BaseModel):
    target_role: str = "Full Stack Developer"
    interview_type: str = "Technical"  # Technical, HR, Behavioural, Coding, Aptitude, Project-Based, Mixed, Company-Specific
    difficulty: str = "Intermediate"   # Beginner, Intermediate, Advanced
    duration_minutes: int = 20         # 10, 20, 30
    company_name: Optional[str] = None
    interview_language: str = "English"
    hindi_assistance_mode: str = "English + Hindi Explanation"
    interview_style: str = "Friendly Interviewer"
    company_scenario: str = "General Fresher Interview"
    candidate_skills: List[str] = []
    missing_skills: List[str] = []
    weak_topics: List[str] = []
    projects: List[str] = []


class InterviewPlanResponse(BaseModel):
    ai_provider_mode: str
    provider_notice: str
    target_question_count: int
    focus_topics: List[str] = []
    interviewer_greeting: Optional[str] = None
    questions: List[InterviewQuestionItem] = []


class InterviewAnswerEvaluateRequest(BaseModel):
    question_text: str
    expected_answer: str = ""
    key_points: List[str] = []
    category: str = "Technical"
    topic: str = "General"
    difficulty: str = "Intermediate"
    target_role: str = "Software Engineer"
    answer_text: str
    candidate_skills: List[str] = []
    ask_follow_up_allowed: bool = True
    available_follow_ups: List[str] = []
    interview_style: str = "Friendly Interviewer"
    hindi_assistance_mode: str = "English + Hindi Explanation"


class InterviewAnswerEvaluationResponse(BaseModel):
    score: float
    technical_correctness: float
    relevance_score: float
    completeness_score: float
    clarity_score: float
    problem_solving_score: float
    communication_score: float
    positive_points: List[str] = []
    missing_concepts: List[str] = []
    mistakes: List[str] = []
    suggested_improved_answer: str
    tips: List[str] = []
    hindi_feedback: Optional[str] = None
    should_ask_follow_up: bool = False
    follow_up_question: Optional[str] = None
    evaluation_mode: str
    provider_notice: str
    observable_metrics: Dict[str, Any] = {}


class SessionTurnSummary(BaseModel):
    turn_order: int
    question_text: str
    category: str = "Technical"
    topic: str = "General"
    difficulty: str = "Intermediate"
    is_follow_up: bool = False
    answer_text: str = ""
    score: float = 0.0
    technical_correctness: float = 0.0
    relevance_score: float = 0.0
    completeness_score: float = 0.0
    communication_score: float = 0.0
    problem_solving_score: float = 0.0
    positive_points: List[str] = []
    missing_concepts: List[str] = []
    mistakes: List[str] = []
    suggested_improved_answer: str = ""


class InterviewReportRequest(BaseModel):
    target_role: str
    interview_type: str
    difficulty: str
    turns: List[SessionTurnSummary] = []
    missing_job_skills: List[str] = []
    hindi_assistance_mode: str = "English + Hindi Explanation"


class InterviewReportResponse(BaseModel):
    overall_score: float
    technical_knowledge_score: float
    answer_relevance_score: float
    answer_completeness_score: float
    communication_clarity_score: float
    problem_solving_score: float
    strong_areas: List[str] = []
    weak_areas: List[str] = []
    incorrect_questions: List[Dict[str, Any]] = []
    recommended_topics: List[str] = []
    preparation_suggestions: List[str] = []
    question_wise_evaluation: List[Dict[str, Any]] = []
    feedback_hindi: Optional[str] = None
    ai_provider_mode: str


class InterviewRoadmapRequest(BaseModel):
    target_role: str = "Full Stack Developer"
    candidate_skills: List[str] = []
    missing_skills: List[str] = []
    weak_topics: List[str] = []
    average_score: Optional[float] = None


class InterviewRoadmapResponse(BaseModel):
    target_role: str
    readiness_level: str
    focus_skills: List[str] = []
    weak_topics: List[str] = []
    phases: List[Dict[str, Any]] = []
    ai_provider_mode: str


class WordExplainRequest(BaseModel):
    word: str
    question_context: str = ""
    topic: str = "Software Engineering"
    assistance_mode: str = "English + Hindi Explanation"


class WordExplainResponse(BaseModel):
    word: str
    simple_english_meaning: str
    hindi_meaning: str
    hindi_explanation: str
    practical_example: str
    pronunciation: str
    interview_usage: str
    matched_terms_in_context: List[str] = []
    explanation_source: str


class InterviewHintRequest(BaseModel):
    question_text: str
    topic: str = "General"
    category: str = "Technical"
    key_points: List[str] = []
    hindi_assistance_mode: str = "English + Hindi Explanation"


class InterviewHintResponse(BaseModel):
    hint_english: str
    hint_hindi: Optional[str] = None
    hint_source: str


