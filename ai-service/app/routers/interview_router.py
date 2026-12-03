from fastapi import APIRouter
from typing import Optional, List
from app.services.interview_engine import interview_engine
from app.models.schemas import (
    InterviewPlanRequest,
    InterviewPlanResponse,
    InterviewAnswerEvaluateRequest,
    InterviewAnswerEvaluationResponse,
    InterviewReportRequest,
    InterviewReportResponse,
    InterviewRoadmapRequest,
    InterviewRoadmapResponse,
    WordExplainRequest,
    WordExplainResponse,
    InterviewHintRequest,
    InterviewHintResponse,
)

router = APIRouter(prefix="/api/ai/interview", tags=["AI Interview Preparation"])


@router.get("/status")
async def interview_ai_status():
    """Returns active AI provider configuration for interview generation & evaluation."""
    return interview_engine.get_provider_status()


@router.post("/generate-plan", response_model=InterviewPlanResponse)
async def generate_interview_plan(payload: InterviewPlanRequest):
    """Generates an adaptive, personalized sequence of mock interview questions."""
    return interview_engine.generate_interview_plan(payload)


@router.post("/evaluate-answer", response_model=InterviewAnswerEvaluationResponse)
async def evaluate_candidate_answer(payload: InterviewAnswerEvaluateRequest):
    """Evaluates a candidate's answer objectively and suggests an adaptive follow-up if needed."""
    return interview_engine.evaluate_answer(payload)


@router.post("/generate-report", response_model=InterviewReportResponse)
async def generate_interview_report(payload: InterviewReportRequest):
    """Generates the final multi-dimensional interview performance report."""
    return interview_engine.generate_final_report(payload)


@router.post("/roadmap", response_model=InterviewRoadmapResponse)
async def generate_interview_roadmap(payload: InterviewRoadmapRequest):
    """Generates a personalized multi-phase interview preparation roadmap."""
    return interview_engine.generate_roadmap(payload)


@router.post("/explain-word", response_model=WordExplainResponse)
async def explain_technical_word(payload: WordExplainRequest):
    """Explains a difficult English or technical word in programming context and simple Hindi."""
    return interview_engine.explain_word_contextually(payload)


@router.post("/hint", response_model=InterviewHintResponse)
async def get_question_hint(payload: InterviewHintRequest):
    """Provides a progressive hint without revealing the expected answer."""
    return interview_engine.generate_hint(payload)

