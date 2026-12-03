import json
import os
import re
import urllib.request
import urllib.error
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.services.skill_normalizer import skill_normalizer
from app.models.schemas import (
    InterviewQuestionItem,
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

BANK_PATH = Path(__file__).resolve().parent.parent / "data" / "interview_questions_bank.json"
GLOSSARY_PATH = Path(__file__).resolve().parent.parent / "data" / "technical_glossary_hi.json"


class InterviewEngine:
    def __init__(self):
        self.questions_bank: List[Dict[str, Any]] = self._load_questions_bank()
        self.glossary: Dict[str, Dict[str, Any]] = self._load_glossary()

    def _load_questions_bank(self) -> List[Dict[str, Any]]:
        if not BANK_PATH.exists():
            return []
        with open(BANK_PATH, "r", encoding="utf-8-sig") as f:
            return json.load(f)

    def _load_glossary(self) -> Dict[str, Dict[str, Any]]:
        if not GLOSSARY_PATH.exists():
            return {}
        with open(GLOSSARY_PATH, "r", encoding="utf-8-sig") as f:
            return json.load(f)

    def get_provider_status(self) -> Dict[str, Any]:
        """Reports the active AI provider mode transparently without exposing keys."""
        provider = os.getenv("LLM_PROVIDER", "").strip().lower()
        openai_key = os.getenv("OPENAI_API_KEY", "").strip()
        gemini_key = os.getenv("GEMINI_API_KEY", "").strip()

        if (provider == "openai" or (not provider and openai_key)) and openai_key:
            return {
                "mode": "llm_openai",
                "llm_configured": True,
                "provider": "openai",
                "model": os.getenv("LLM_MODEL", "gpt-4o-mini"),
                "notice": "External OpenAI LLM provider active for adaptive interviewing and evaluation.",
            }
        if (provider == "gemini" or (not provider and gemini_key)) and gemini_key:
            return {
                "mode": "llm_gemini",
                "llm_configured": True,
                "provider": "gemini",
                "model": os.getenv("LLM_MODEL", "gemini-1.5-flash"),
                "notice": "External Gemini LLM provider active for adaptive interviewing and evaluation.",
            }

        return {
            "mode": "nlp_rubric_fallback",
            "llm_configured": False,
            "provider": "local_nlp_rubric",
            "model": "tfidf-rubric-v1",
            "notice": "Using Local Python NLP Rubric Engine & Curated Question Bank (no external LLM API key configured).",
        }

    def _call_external_llm_json(self, system_prompt: str, user_prompt: str) -> Optional[Dict[str, Any]]:
        """Attempts to call configured external LLM provider and parse JSON output."""
        status = self.get_provider_status()
        if not status["llm_configured"]:
            return None

        try:
            if status["provider"] == "openai":
                api_key = os.getenv("OPENAI_API_KEY", "").strip()
                payload = {
                    "model": status["model"],
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    "temperature": 0.3,
                }
                req = urllib.request.Request(
                    "https://api.openai.com/v1/chat/completions",
                    data=json.dumps(payload).encode("utf-8"),
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {api_key}",
                    },
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=18) as resp:
                    body = json.loads(resp.read().decode("utf-8"))
                    content = body["choices"][0]["message"]["content"]
                    return json.loads(content)

            if status["provider"] == "gemini":
                api_key = os.getenv("GEMINI_API_KEY", "").strip()
                model = status["model"]
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
                payload = {
                    "contents": [{"parts": [{"text": f"{system_prompt}\n\n{user_prompt}\nReturn valid JSON only."}]}],
                    "generationConfig": {"responseMimeType": "application/json", "temperature": 0.3},
                }
                req = urllib.request.Request(
                    url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=18) as resp:
                    body = json.loads(resp.read().decode("utf-8"))
                    content = body["candidates"][0]["content"]["parts"][0]["text"]
                    return json.loads(content)
        except Exception as exc:
            print(f"External LLM call failed, falling back to local NLP rubric: {exc}")
            return None

        return None

    def _compute_tfidf_similarity(self, text_a: str, text_b: str) -> float:
        if not text_a.strip() or not text_b.strip():
            return 0.0
        try:
            vec = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
            matrix = vec.fit_transform([text_a, text_b])
            sim = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
            return max(0.0, min(1.0, sim))
        except Exception:
            tokens_a = set(re.findall(r"[a-z0-9]+", text_a.lower()))
            tokens_b = set(re.findall(r"[a-z0-9]+", text_b.lower()))
            if not tokens_a or not tokens_b:
                return 0.0
            return len(tokens_a & tokens_b) / max(len(tokens_b), 1)

    def _score_question_relevance(
        self,
        q: Dict[str, Any],
        req: InterviewPlanRequest,
        norm_skills: set,
        norm_missing: set,
        weak_lower: set,
    ) -> Tuple[float, Optional[str]]:
        score = 0.0
        reasons: List[str] = []

        q_role = (q.get("role") or "").lower()
        target_role = req.target_role.lower()
        if q_role == target_role:
            score += 4.0
        elif target_role in q_role or q_role == "software engineer":
            score += 2.0

        # Interview type matching across all 8 types
        itype = req.interview_type.lower()
        q_cat = (q.get("category") or "").lower()
        q_track = (q.get("prep_track") or "").lower()
        if itype in ("hr", "behavioural", "behavioral"):
            if "hr" in q_cat or "behavioral" in q_cat or q_track == "hr":
                score += 7.0
            else:
                score -= 3.5
        elif itype == "coding":
            if "coding" in q_cat or "algorithm" in q_cat or q_track == "coding":
                score += 7.0
            else:
                score -= 3.0
        elif itype == "aptitude":
            if "aptitude" in q_cat or q_track == "aptitude":
                score += 8.0
            else:
                score -= 4.0
        elif itype == "project-based":
            if "project" in q_cat or "scenario" in q_cat:
                score += 7.0
            else:
                score -= 2.0
        elif itype == "technical":
            if "hr" not in q_cat and q_track not in ("hr", "aptitude"):
                score += 5.0
            else:
                score -= 4.0
        elif itype == "company-specific":
            if req.company_name and q.get("company_tag") and req.company_name.lower() in q["company_tag"].lower():
                score += 6.0
                reasons.append(f"Targeted for {q['company_tag']}")
            elif q.get("company_tag"):
                score += 3.0
        else:  # Mixed
            score += 2.0

        # Company Interview Scenario adaptation (practice simulation)
        scenario = (req.company_scenario or "").lower()
        if "service-based" in scenario or "campus placement" in scenario:
            if q_track in ("aptitude", "technical", "hr") or q.get("difficulty") == "Beginner":
                score += 2.0
        elif "product-based" in scenario:
            if "algorithm" in q_cat or "scenario" in q_cat or q.get("difficulty") in ("Intermediate", "Advanced"):
                score += 2.0
        elif "startup" in scenario:
            if "project" in q_cat or "scenario" in q_cat or "coding" in q_cat:
                score += 2.0

        # Difficulty matching
        if (q.get("difficulty") or "").lower() == req.difficulty.lower():
            score += 2.5

        # Personalization by resume skills, missing job skills, and weak topics
        q_blob = f"{q.get('topic', '')} {q.get('question_text', '')}".lower()
        matched_skill_hits = [s for s in norm_skills if s.lower() in q_blob]
        if matched_skill_hits:
            score += 3.5
            reasons.append(f"Matches your skill: {matched_skill_hits[0]}")

        missing_hits = [s for s in norm_missing if s.lower() in q_blob]
        if missing_hits:
            score += 3.0
            reasons.append(f"Addresses job gap: {missing_hits[0]}")

        for w in weak_lower:
            if w and w in q_blob:
                score += 4.0
                reasons.append(f"Targets weak area: {w}")
                break

        return score, ("; ".join(reasons) if reasons else f"Core {req.target_role} topic: {q.get('topic')}")

    def _build_interviewer_greeting(self, req: InterviewPlanRequest) -> str:
        style = req.interview_style or "Friendly Interviewer"
        scenario = req.company_scenario or "General Fresher Interview"
        if req.interview_language == "Hindi":
            return (
                f"Namaste! Main aapka AI Interviewer hoon ({style} - {scenario} practice simulation). "
                f"Aaj hum {req.target_role} role ke liye {req.interview_type} interview karenge. "
                "Aap ek-ek karke aaram se jawab de sakte hain."
            )
        if "Strict" in style:
            return (
                f"Welcome to this {req.company_scenario} practice simulation for the {req.target_role} role. "
                "I will evaluate clarity, technical accuracy, and edge-case reasoning. Let us begin."
            )
        if "Campus" in style or "Fresher" in scenario:
            return (
                f"Hello and welcome to your {scenario} practice session for {req.target_role}! "
                "We will start with comfortable fundamentals and gradually build up. Take your time and feel free to use 'Explain This Word' or ask for a hint anytime."
            )
        return (
            f"Hello! Welcome to your {scenario} ({style}) practice session for the {req.target_role} role. "
            "Let us have a clear, structured conversation—one question at a time."
        )

    def generate_interview_plan(self, req: InterviewPlanRequest) -> InterviewPlanResponse:
        status = self.get_provider_status()
        duration_map = {10: 5, 20: 8, 30: 12}
        target_count = duration_map.get(req.duration_minutes, 8)
        greeting = self._build_interviewer_greeting(req)

        norm_skills = set(skill_normalizer.normalize_skill_list(req.candidate_skills))
        norm_missing = set(skill_normalizer.normalize_skill_list(req.missing_skills))
        weak_lower = {w.strip().lower() for w in req.weak_topics if w.strip()}

        # Try optional external LLM question generation if configured
        if status["llm_configured"]:
            llm_sys = (
                "You are an Indian campus-placement & corporate interviewer. Generate structured interview questions tailored "
                "to the candidate's role, scenario, interviewer style, skills, skill gaps, weak topics, and projects. "
                "For fresher/beginner roles, use understandable language and progress difficulty gradually. Return JSON: "
                "{\"questions\": [{\"role\": str, \"prep_track\": str, \"category\": str, \"difficulty\": str, "
                "\"company_tag\": str|null, \"topic\": str, \"question_text\": str, \"expected_answer\": str, "
                "\"key_points\": [str], \"explanation\": str, \"follow_up_questions\": [str], \"personalization_reason\": str}]}"
            )
            llm_user = json.dumps({
                "target_role": req.target_role,
                "interview_type": req.interview_type,
                "interview_style": req.interview_style,
                "company_scenario": req.company_scenario,
                "interview_language": req.interview_language,
                "difficulty": req.difficulty,
                "count": target_count,
                "company_name": req.company_name,
                "candidate_skills": list(norm_skills)[:12],
                "missing_skills": list(norm_missing)[:8],
                "weak_topics": req.weak_topics[:6],
                "projects": req.projects[:4],
            })
            llm_res = self._call_external_llm_json(llm_sys, llm_user)
            if llm_res and isinstance(llm_res.get("questions"), list) and len(llm_res["questions"]) > 0:
                items = [InterviewQuestionItem(**q) for q in llm_res["questions"][:target_count]]
                focus = list({q.topic for q in items})
                return InterviewPlanResponse(
                    ai_provider_mode=status["mode"],
                    provider_notice=status["notice"],
                    target_question_count=len(items),
                    focus_topics=focus,
                    interviewer_greeting=greeting,
                    questions=items,
                )

        # Deterministic personalized selection from curated question bank
        scored: List[Tuple[float, Dict[str, Any], Optional[str]]] = []
        for q in self.questions_bank:
            rel_score, reason = self._score_question_relevance(q, req, norm_skills, norm_missing, weak_lower)
            scored.append((rel_score, q, reason))

        scored.sort(key=lambda x: x[0], reverse=True)

        selected: List[InterviewQuestionItem] = []
        seen_texts = set()

        # Inject a personalized project-based question if candidate has projects and interview allows project/technical/mixed
        if req.projects and req.interview_type.lower() in ("technical", "mixed", "project-based", "company-specific"):
            proj_preview = req.projects[0][:140]
            custom_proj_q = InterviewQuestionItem(
                role=req.target_role,
                prep_track="Technical",
                category="Project-Based",
                difficulty=req.difficulty,
                company_tag=req.company_name,
                topic="Candidate Project Deep-Dive",
                question_text=(
                    f"Looking at your project ({proj_preview}), explain the core architecture, "
                    "how you designed the data flow, and one concrete technical bottleneck or trade-off you handled."
                ),
                expected_answer=(
                    "A strong answer explains the system components, API/database design choices, security or error handling, "
                    "a specific technical bottleneck encountered during development, and how it was solved and verified."
                ),
                key_points=[
                    "architecture components",
                    "data flow and database design",
                    "trade-offs",
                    "technical bottleneck",
                    "concrete solution and verification",
                ],
                explanation="Personalized directly from your saved project portfolio.",
                follow_up_questions=[
                    "If concurrent usage increased 10x on this project, what would you optimize first?",
                    "What testing or validation did you perform to verify reliability?",
                ],
                personalization_reason="Generated from your project portfolio",
            )
            selected.append(custom_proj_q)
            seen_texts.add(custom_proj_q.question_text)

        for _, q, reason in scored:
            if len(selected) >= target_count:
                break
            qt = q["question_text"]
            if qt in seen_texts:
                continue
            seen_texts.add(qt)
            selected.append(
                InterviewQuestionItem(
                    role=q["role"],
                    prep_track=q.get("prep_track", "Technical"),
                    category=q["category"],
                    difficulty=q["difficulty"],
                    company_tag=q.get("company_tag"),
                    topic=q["topic"],
                    question_text=qt,
                    expected_answer=q["expected_answer"],
                    key_points=q.get("key_points", []),
                    explanation=q.get("explanation", ""),
                    follow_up_questions=q.get("follow_up_questions", []),
                    personalization_reason=reason,
                )
            )

        # Gradual difficulty progression for Beginner / Fresher / Campus Placement scenarios
        diff_order = {"Beginner": 0, "Intermediate": 1, "Advanced": 2}
        if req.difficulty == "Beginner" or "fresher" in (req.company_scenario or "").lower() or "campus" in (req.company_scenario or "").lower():
            selected.sort(key=lambda item: diff_order.get(item.difficulty, 1))

        focus_topics = list(dict.fromkeys(q.topic for q in selected))
        return InterviewPlanResponse(
            ai_provider_mode=status["mode"],
            provider_notice=status["notice"],
            target_question_count=len(selected),
            focus_topics=focus_topics,
            interviewer_greeting=greeting,
            questions=selected,
        )

    def evaluate_answer(self, req: InterviewAnswerEvaluateRequest) -> InterviewAnswerEvaluationResponse:
        status = self.get_provider_status()
        answer_clean = (req.answer_text or "").strip()

        # Guard empty or non-answers immediately using observable check
        words = re.findall(r"\b[a-zA-Z0-9_+#.-]+\b", answer_clean)
        word_count = len(words)

        if word_count == 0 or re.match(r"^(idk|i don'?t know|no idea|skip|pass|na|n/a|\.+)$", answer_clean.lower()):
            follow_up = req.available_follow_ups[0] if (req.ask_follow_up_allowed and req.available_follow_ups) else None
            return InterviewAnswerEvaluationResponse(
                score=0.5 if word_count > 0 else 0.0,
                technical_correctness=0.5 if word_count > 0 else 0.0,
                relevance_score=0.5 if word_count > 0 else 0.0,
                completeness_score=0.0,
                clarity_score=1.0 if word_count > 0 else 0.0,
                problem_solving_score=0.0,
                communication_score=1.0 if word_count > 0 else 0.0,
                positive_points=[],
                missing_concepts=list(req.key_points),
                mistakes=["No substantive explanation was provided for this question."],
                suggested_improved_answer=req.expected_answer or "Structure your answer around core definitions, trade-offs, and a concrete example.",
                tips=[
                    "Even if unsure, walk the interviewer through what you do know and how you would reason about the problem.",
                    "Address the key concepts listed in the missing concepts section.",
                ],
                should_ask_follow_up=bool(follow_up),
                follow_up_question=follow_up,
                evaluation_mode=status["mode"] if not status["llm_configured"] else "nlp_rubric_fallback",
                provider_notice=status["notice"],
                observable_metrics={"word_count": word_count, "sentence_count": 0, "concepts_matched": 0, "concepts_total": len(req.key_points)},
            )

        # Optional External LLM evaluation when key is configured
        if status["llm_configured"]:
            llm_sys = (
                "You are an objective technical & behavioral interview evaluator. Evaluate ONLY based on observable answer characteristics "
                "(correctness, relevance, completeness, explanation clarity, problem-solving, written/transcript communication). "
                "Do NOT claim to measure confidence, emotion, or personality. Return strict JSON with keys: "
                "score (0-10), technical_correctness (0-10), relevance_score (0-10), completeness_score (0-10), "
                "clarity_score (0-10), problem_solving_score (0-10), communication_score (0-10), "
                "positive_points ([str]), missing_concepts ([str]), mistakes ([str]), "
                "suggested_improved_answer (str), tips ([str]), should_ask_follow_up (bool), follow_up_question (str|null)."
            )
            llm_user = json.dumps({
                "role": req.target_role,
                "category": req.category,
                "topic": req.topic,
                "difficulty": req.difficulty,
                "question": req.question_text,
                "expected_answer": req.expected_answer,
                "key_points": req.key_points,
                "candidate_answer": answer_clean,
                "ask_follow_up_allowed": req.ask_follow_up_allowed,
            })
            llm_eval = self._call_external_llm_json(llm_sys, llm_user)
            if llm_eval and "score" in llm_eval:
                return InterviewAnswerEvaluationResponse(
                    score=round(float(llm_eval.get("score", 5.0)), 1),
                    technical_correctness=round(float(llm_eval.get("technical_correctness", 5.0)), 1),
                    relevance_score=round(float(llm_eval.get("relevance_score", 5.0)), 1),
                    completeness_score=round(float(llm_eval.get("completeness_score", 5.0)), 1),
                    clarity_score=round(float(llm_eval.get("clarity_score", 5.0)), 1),
                    problem_solving_score=round(float(llm_eval.get("problem_solving_score", 5.0)), 1),
                    communication_score=round(float(llm_eval.get("communication_score", 5.0)), 1),
                    positive_points=llm_eval.get("positive_points", []),
                    missing_concepts=llm_eval.get("missing_concepts", []),
                    mistakes=llm_eval.get("mistakes", []),
                    suggested_improved_answer=llm_eval.get("suggested_improved_answer", req.expected_answer),
                    tips=llm_eval.get("tips", []),
                    should_ask_follow_up=bool(llm_eval.get("should_ask_follow_up", False)) and req.ask_follow_up_allowed,
                    follow_up_question=llm_eval.get("follow_up_question") if req.ask_follow_up_allowed else None,
                    evaluation_mode=status["mode"],
                    provider_notice=status["notice"],
                    observable_metrics={"word_count": word_count, "evaluated_by": status["provider"]},
                )

        # Deterministic Local Python NLP & Semantic Rubric Evaluation
        answer_lower = answer_clean.lower()
        sentences = [s.strip() for s in re.split(r"[.!?]+", answer_clean) if len(s.strip()) > 3]
        sentence_count = max(len(sentences), 1)

        # 1. Concept coverage against key_points (with stem-prefix matching for inflections)
        matched_concepts: List[str] = []
        missing_concepts: List[str] = []
        for kp in req.key_points:
            kp_tokens = [t for t in re.findall(r"[a-z0-9+#]+", kp.lower()) if len(t) > 1]
            if not kp_tokens:
                continue
            hits = 0
            for t in kp_tokens:
                stem = t[:5] if len(t) >= 5 else t
                if t in answer_lower or (len(stem) >= 4 and stem in answer_lower):
                    hits += 1
            if kp.lower() in answer_lower or (hits / len(kp_tokens)) >= 0.5:
                matched_concepts.append(kp)
            else:
                missing_concepts.append(kp)

        # Detect technical skills & concrete engineering concepts present in candidate answer
        tech_vocab = [
            "index", "pool", "cache", "redis", "n+1", "explain", "query", "transaction",
            "acid", "commit", "rollback", "jwt", "xss", "csrf", "httponly", "oauth",
            "complexity", "o(n)", "o(log", "o(1)", "hash", "queue", "stack", "trie",
            "async", "promise", "microtask", "closure", "debounce", "throttle", "test",
            "integration", "unit", "replica", "shard", "latency", "throughput", "scale",
            "middleware", "rest", "put", "patch", "idempotent", "normalization", "regularization"
        ]
        recognized_terms = [t for t in tech_vocab if t in answer_lower]

        if req.key_points:
            kp_ratio = len(matched_concepts) / len(req.key_points)
        else:
            # Follow-up or open-ended prompt without fixed key_points list
            kp_ratio = min(1.0, (len(recognized_terms) * 0.18) + (min(word_count, 40) / 40.0 * 0.45))

        # 2. Semantic TF-IDF similarity against expected_answer & question
        sim_expected = self._compute_tfidf_similarity(answer_clean, req.expected_answer) if req.expected_answer else 0.0
        sim_question = self._compute_tfidf_similarity(answer_clean, f"{req.question_text} {req.topic}")

        # 3. Observable reasoning & clarity signals
        reasoning_cues = [
            "because", "therefore", "however", "whereas", "trade-off", "tradeoff",
            "for example", "such as", "specifically", "complexity", "o(", "first", "second",
            "finally", "instead", "result", "situation", "action", "task", "when", "so that"
        ]
        reasoning_hits = sum(1 for cue in reasoning_cues if cue in answer_lower)
        example_present = any(w in answer_lower for w in ["for example", "e.g", "in my project", "scenario", "such as", "when traffic"])

        # Dimension calculations (0.0 to 10.0)
        term_bonus = min(3.0, len(recognized_terms) * 0.75)
        technical_correctness = min(10.0, max(1.5, 1.5 + (kp_ratio * 5.0) + (sim_expected * 3.5) + term_bonus))
        relevance_score = min(10.0, max(2.0, 2.5 + (sim_question * 4.5) + (kp_ratio * 2.5) + (1.5 if word_count >= 15 else 0.0)))
        completeness_score = min(10.0, max(1.0, 1.0 + (kp_ratio * 6.0) + (min(word_count, 50) / 50.0 * 3.0)))

        depth_bonus = min(3.0, (word_count / 25.0))
        structure_bonus = min(3.5, sentence_count * 1.1) + min(2.0, reasoning_hits * 0.7)
        clarity_score = min(10.0, max(2.0, 2.0 + depth_bonus + structure_bonus))

        if "hr" in req.category.lower() or "behavioral" in req.category.lower():
            star_hits = sum(1 for k in ["situation", "task", "action", "result", "when", "outcome", "learned"] if k in answer_lower)
            problem_solving_score = min(10.0, max(2.0, 2.5 + (star_hits * 1.4) + (2.0 if example_present else 0.0)))
        else:
            ps_cues = sum(1 for k in ["edge case", "complexity", "scale", "o(", "index", "cache", "pool", "n+1", "explain", "fallback", "trade-off", "step", "test"] if k in answer_lower)
            problem_solving_score = min(10.0, max(2.0, 1.5 + (kp_ratio * 3.5) + min(4.0, ps_cues * 1.2) + (1.5 if example_present else 0.0)))

        # Communication clarity from observable transcript structure (no claims about emotion or voice tone)
        avg_words_per_sentence = word_count / sentence_count
        pace_balance = 2.0 if 8 <= avg_words_per_sentence <= 32 else 1.0
        communication_score = min(10.0, max(2.0, 2.5 + min(3.0, sentence_count * 0.9) + min(2.5, reasoning_hits * 0.8) + pace_balance))

        # Penalize overly short answers (< 12 words) honestly
        if word_count < 12:
            technical_correctness = min(technical_correctness, 3.8)
            completeness_score = min(completeness_score, 2.8)
            clarity_score = min(clarity_score, 4.2)

        overall = (
            technical_correctness * 0.30
            + relevance_score * 0.15
            + completeness_score * 0.20
            + clarity_score * 0.12
            + problem_solving_score * 0.13
            + communication_score * 0.10
        )
        overall = round(min(10.0, max(0.5, overall)), 1)

        # Positive points
        positive_points: List[str] = []
        if matched_concepts:
            positive_points.append(f"Covered key concepts: {', '.join(matched_concepts[:4])}.")
        if example_present:
            positive_points.append("Included concrete examples or practical context to support your explanation.")
        if reasoning_hits >= 2:
            positive_points.append("Used structured reasoning and cause-effect explanations.")
        if word_count >= 35 and not positive_points:
            positive_points.append("Provided a detailed, multi-sentence response addressing the prompt.")
        if not positive_points:
            positive_points.append("Attempted to address the core topic directly.")

        # Mistakes / weaknesses observed
        mistakes: List[str] = []
        if word_count < 18:
            mistakes.append("Response is very brief ({0} words); lacks technical depth and concrete justification.".format(word_count))
        if sim_expected < 0.12 and kp_ratio < 0.3:
            mistakes.append("Answer shows low conceptual overlap with the expected technical/behavioral criteria for this topic.")
        if len(missing_concepts) > len(matched_concepts) and req.key_points:
            mistakes.append("Missed critical core concepts expected at the {0} level.".format(req.difficulty))

        # Tips
        tips: List[str] = []
        if missing_concepts:
            tips.append(f"Explicitly discuss missing points: {', '.join(missing_concepts[:3])}.")
        if not example_present:
            tips.append("Anchor your explanation with a brief real-world or project example.")
        if "hr" in req.category.lower():
            tips.append("Follow the STAR structure (Situation, Task, Action, Result) with a measurable outcome.")
        else:
            tips.append("Mention trade-offs, edge cases, or performance implications to demonstrate seniority.")

        # Decide whether an adaptive follow-up is appropriate (style-aware)
        should_follow_up = False
        follow_up_q: Optional[str] = None
        style_lower = (req.interview_style or "").lower()
        if req.ask_follow_up_allowed:
            if (overall < 7.5 or len(missing_concepts) >= 2) and req.available_follow_ups:
                should_follow_up = True
                follow_up_q = req.available_follow_ups[0]
            elif missing_concepts and overall < 6.5:
                should_follow_up = True
                if "friendly" in style_lower or "campus" in style_lower:
                    follow_up_q = f"Good start! Could you also share a bit about '{missing_concepts[0]}' and how it fits into {req.topic}?"
                elif "strict" in style_lower:
                    follow_up_q = f"Be specific: how does '{missing_concepts[0]}' work here, and what edge case does it affect?"
                else:
                    follow_up_q = f"Can you elaborate specifically on '{missing_concepts[0]}' and how it applies to {req.topic}?"

        hindi_feedback = None
        if (req.hindi_assistance_mode or "") != "English Only":
            if overall >= 7.5:
                hindi_feedback = (
                    f"बहुत अच्छा उत्तर ({overall}/10)! आपने {req.topic} के मुख्य बिंदुओं को स्पष्ट रूप से समझाया।"
                    + (f" इसे और बेहतर बनाने के लिए {', '.join(missing_concepts[:2])} का भी उल्लेख करें।" if missing_concepts else "")
                )
            elif overall >= 5.0:
                hindi_feedback = (
                    f"संतोषजनक प्रयास ({overall}/10)। आपने सही दिशा में उत्तर दिया है, लेकिन "
                    + (f"{', '.join(missing_concepts[:2])} जैसे मुख्य technical concepts छूट गए हैं। " if missing_concepts else "उत्तर में थोड़ा और technical depth जोड़ें। ")
                    + "एक छोटा practical example देने से आपका उत्तर काफी मजबूत बनेगा।"
                )
            else:
                hindi_feedback = (
                    f"इस उत्तर में सुधार की आवश्यकता है ({overall}/10)। कृपया "
                    + (f"{', '.join(missing_concepts[:3])} " if missing_concepts else f"{req.topic} के मूल सिद्धांतों ")
                    + "को साफ उदाहरण (example) के साथ विस्तार से समझाने का अभ्यास करें।"
                )

        return InterviewAnswerEvaluationResponse(
            score=overall,
            technical_correctness=round(technical_correctness, 1),
            relevance_score=round(relevance_score, 1),
            completeness_score=round(completeness_score, 1),
            clarity_score=round(clarity_score, 1),
            problem_solving_score=round(problem_solving_score, 1),
            communication_score=round(communication_score, 1),
            positive_points=positive_points,
            missing_concepts=missing_concepts,
            mistakes=mistakes,
            suggested_improved_answer=req.expected_answer or "Provide a concise definition, explain key trade-offs, and conclude with a concrete example.",
            tips=tips,
            hindi_feedback=hindi_feedback,
            should_ask_follow_up=should_follow_up,
            follow_up_question=follow_up_q,
            evaluation_mode="nlp_rubric_fallback",
            provider_notice=status["notice"],
            observable_metrics={
                "word_count": word_count,
                "sentence_count": sentence_count,
                "concepts_matched": len(matched_concepts),
                "concepts_total": len(req.key_points),
                "semantic_similarity": round(sim_expected, 3),
            },
        )

    def generate_final_report(self, req: InterviewReportRequest) -> InterviewReportResponse:
        status = self.get_provider_status()
        turns = req.turns

        if not turns:
            return InterviewReportResponse(
                overall_score=0.0,
                technical_knowledge_score=0.0,
                answer_relevance_score=0.0,
                answer_completeness_score=0.0,
                communication_clarity_score=0.0,
                problem_solving_score=0.0,
                strong_areas=[],
                weak_areas=["No questions were answered in this session."],
                incorrect_questions=[],
                recommended_topics=req.missing_job_skills[:5] or ["Core Fundamentals"],
                preparation_suggestions=["Complete at least 3-5 interview questions to receive a full diagnostic report."],
                question_wise_evaluation=[],
                feedback_hindi=(
                    "इस इंटरव्यू सेशन में कोई उत्तर सबमिट नहीं किया गया। पूरी रिपोर्ट पाने के लिए कम से कम 3–5 प्रश्नों के उत्तर दें।"
                    if req.hindi_assistance_mode != "English Only" else None
                ),
                ai_provider_mode=status["mode"],
            )

        avg_overall = sum(t.score for t in turns) / len(turns)
        avg_tech = sum(t.technical_correctness for t in turns) / len(turns)
        avg_rel = sum((t.relevance_score if t.relevance_score > 0 else t.score) for t in turns) / len(turns)
        avg_comp = sum((t.completeness_score if t.completeness_score > 0 else t.score) for t in turns) / len(turns)
        avg_comm = sum(t.communication_score for t in turns) / len(turns)
        avg_ps = sum(t.problem_solving_score for t in turns) / len(turns)

        topic_scores: Dict[str, List[float]] = {}
        incorrect_questions: List[Dict[str, Any]] = []
        q_wise: List[Dict[str, Any]] = []

        for t in turns:
            topic_scores.setdefault(t.topic or "General", []).append(t.score)
            if t.score < 5.5:
                incorrect_questions.append({
                    "turn_order": t.turn_order,
                    "question_text": t.question_text,
                    "topic": t.topic,
                    "score": t.score,
                    "missing_concepts": t.missing_concepts,
                    "suggested_improved_answer": t.suggested_improved_answer,
                })
            q_wise.append({
                "turn_order": t.turn_order,
                "question_text": t.question_text,
                "category": t.category,
                "topic": t.topic,
                "difficulty": t.difficulty,
                "is_follow_up": t.is_follow_up,
                "answer_text": t.answer_text,
                "score": t.score,
                "positive_points": t.positive_points,
                "missing_concepts": t.missing_concepts,
                "mistakes": t.mistakes,
                "suggested_improved_answer": t.suggested_improved_answer,
            })

        strong_areas: List[str] = []
        weak_areas: List[str] = []
        for topic, scores in topic_scores.items():
            avg_t = sum(scores) / len(scores)
            if avg_t >= 7.0:
                strong_areas.append(f"{topic} ({round(avg_t * 10)}%)")
            elif avg_t < 6.0:
                weak_areas.append(f"{topic} ({round(avg_t * 10)}%)")

        recommended_topics: List[str] = [w.split(" (")[0] for w in weak_areas]
        for skill in req.missing_job_skills:
            if skill not in recommended_topics:
                recommended_topics.append(skill)
        recommended_topics = recommended_topics[:6]

        suggestions: List[str] = []
        if weak_areas:
            suggestions.append(f"Prioritize targeted practice on your weak topics: {', '.join(w.split(' (')[0] for w in weak_areas[:3])}.")
        if avg_comm < 6.5:
            suggestions.append("Structure answers with clear opening definitions, step-by-step reasoning, and concrete examples.")
        if avg_ps < 6.5:
            suggestions.append("Explicitly walk through edge cases, time/space complexity, or trade-offs before concluding.")
        if req.missing_job_skills:
            suggestions.append(f"Bridge job-matching skill gaps by practicing: {', '.join(req.missing_job_skills[:3])}.")
        if not suggestions:
            suggestions.append(f"Strong overall performance for {req.target_role}! Challenge yourself next with Advanced difficulty or Company-Specific sessions.")

        overall_pct = round(avg_overall * 10, 1)
        feedback_hindi = None
        if req.hindi_assistance_mode != "English Only":
            strong_txt = ", ".join([s.split(" (")[0] for s in strong_areas]) if strong_areas else "Basic attempt"
            weak_txt = ", ".join([w.split(" (")[0] for w in weak_areas]) if weak_areas else "कोई बड़ा कमजोर टॉपिक नहीं मिला"
            rec_txt = ", ".join(recommended_topics[:3]) if recommended_topics else req.target_role
            feedback_hindi = (
                f"{req.target_role} इंटरव्यू का आपका कुल स्कोर {overall_pct}% रहा। "
                f"मज़बूत क्षेत्र: {strong_txt}। सुधार के क्षेत्र: {weak_txt}। "
                f"अगले अभ्यास के लिए सुझाव: {rec_txt} पर practical examples और स्पष्ट steps के साथ उत्तर देने का अभ्यास करें।"
            )

        return InterviewReportResponse(
            overall_score=overall_pct,
            technical_knowledge_score=round(avg_tech * 10, 1),
            answer_relevance_score=round(avg_rel * 10, 1),
            answer_completeness_score=round(avg_comp * 10, 1),
            communication_clarity_score=round(avg_comm * 10, 1),
            problem_solving_score=round(avg_ps * 10, 1),
            strong_areas=strong_areas,
            weak_areas=weak_areas,
            incorrect_questions=incorrect_questions,
            recommended_topics=recommended_topics,
            preparation_suggestions=suggestions,
            question_wise_evaluation=q_wise,
            feedback_hindi=feedback_hindi,
            ai_provider_mode=status["mode"],
        )

    def generate_roadmap(self, req: InterviewRoadmapRequest) -> InterviewRoadmapResponse:
        status = self.get_provider_status()
        avg = req.average_score
        if avg is None:
            readiness = "Assessment Pending (Complete a mock interview to benchmark)"
        elif avg >= 75:
            readiness = "Interview Ready (High)"
        elif avg >= 55:
            readiness = "Developing (Moderate)"
        else:
            readiness = "Needs Focused Practice (Foundational)"

        weak_clean = [w for w in req.weak_topics if w][:4]
        missing_clean = skill_normalizer.normalize_skill_list(req.missing_skills)[:5]
        core_clean = skill_normalizer.normalize_skill_list(req.candidate_skills)[:6]

        phases = [
            {
                "phase": "Phase 1: Strengthen Core Stack & Resume Topics",
                "focus": core_clean[:3] if core_clean else [req.target_role],
                "action": f"Practice technical deep-dive questions covering your existing skills ({', '.join(core_clean[:3]) or req.target_role}) so you can defend every item on your resume.",
            },
            {
                "phase": "Phase 2: Close Weak Interview Areas & Skill Gaps",
                "focus": (weak_clean + missing_clean)[:4] or ["SQL", "System Design"],
                "action": (
                    f"Target weak topics ({', '.join(weak_clean)}) and job-matching skill gaps ({', '.join(missing_clean)})."
                    if (weak_clean or missing_clean)
                    else "Complete a Technical Mock Interview to identify specific weak topics automatically."
                ),
            },
            {
                "phase": "Phase 3: Coding, DSA & Scenario Problem Solving",
                "focus": ["Data Structures & Algorithms", "Scenario-Based Architecture", "Complexity Analysis"],
                "action": "Solve timed coding and scenario questions while articulating time/space complexity and trade-offs aloud.",
            },
            {
                "phase": "Phase 4: Full Mixed & Company-Specific Mock Interviews",
                "focus": ["HR & Behavioral (STAR)", "Voice + Text Mock Simulation", "Timed 20-30 Min Sessions"],
                "action": "Run 20-30 minute Mixed or Company-Specific mock interviews using voice/text mode and review every score breakdown.",
            },
        ]

        return InterviewRoadmapResponse(
            target_role=req.target_role,
            readiness_level=readiness,
            focus_skills=missing_clean or core_clean[:4],
            weak_topics=weak_clean,
            phases=phases,
            ai_provider_mode=status["mode"],
        )

    def explain_word_contextually(self, req: WordExplainRequest) -> WordExplainResponse:
        status = self.get_provider_status()
        cleaned = re.sub(r"[^a-zA-Z0-9+#\s-]", "", (req.word or "").strip())
        key = cleaned.lower()

        # Scan question context for glossary terms so UI can show quick clickable chips
        context_lower = (req.question_context or "").lower()
        matched_in_ctx = [
            entry["word"]
            for g_key, entry in self.glossary.items()
            if g_key in context_lower or entry["word"].lower() in context_lower
        ]

        # 1. Exact or stem match in curated domain glossary
        entry = self.glossary.get(key)
        if not entry and key:
            for g_key, g_val in self.glossary.items():
                if key in g_key or g_key in key or (len(key) >= 5 and g_key.startswith(key[:5])):
                    entry = g_val
                    break

        if entry:
            return WordExplainResponse(
                word=entry["word"],
                simple_english_meaning=entry["simple_english_meaning"],
                hindi_meaning=entry["hindi_meaning"],
                hindi_explanation=entry["hindi_explanation"],
                practical_example=entry["practical_example"],
                pronunciation=entry["pronunciation"],
                interview_usage=entry["interview_usage"],
                matched_terms_in_context=matched_in_ctx,
                explanation_source="curated_technical_glossary",
            )

        # 2. Optional external LLM contextual explanation if configured
        if status["llm_configured"] and cleaned:
            llm_sys = (
                "You are an Indian software engineering interview mentor. Explain the requested English word or technical phrase "
                "STRICTLY in the programming/interview context provided (never a literal dictionary translation). "
                "Return valid JSON with exact keys: word, simple_english_meaning, hindi_meaning (Devanagari), "
                "hindi_explanation (simple Hindi keeping technical keywords in English), practical_example, pronunciation "
                "(easy Devanagari + phonetic guide), interview_usage."
            )
            llm_user = json.dumps({
                "word": cleaned,
                "question_context": req.question_context,
                "topic": req.topic,
                "assistance_mode": req.assistance_mode,
            })
            llm_res = self._call_external_llm_json(llm_sys, llm_user)
            if llm_res and llm_res.get("simple_english_meaning"):
                return WordExplainResponse(
                    word=llm_res.get("word", cleaned),
                    simple_english_meaning=llm_res["simple_english_meaning"],
                    hindi_meaning=llm_res.get("hindi_meaning", ""),
                    hindi_explanation=llm_res.get("hindi_explanation", ""),
                    practical_example=llm_res.get("practical_example", ""),
                    pronunciation=llm_res.get("pronunciation", cleaned),
                    interview_usage=llm_res.get("interview_usage", ""),
                    matched_terms_in_context=matched_in_ctx,
                    explanation_source=status["mode"],
                )

        # 3. Honest contextual NLP fallback for arbitrary terms
        display_word = cleaned or "Term"
        ctx_lower = f"{display_word} {req.question_context or ''}".lower()
        norm_skills = []
        for alias, canonical in skill_normalizer.alias_to_canonical.items():
            if len(alias) >= 2 and re.search(rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", ctx_lower):
                if canonical not in norm_skills:
                    norm_skills.append(canonical)
            if len(norm_skills) >= 3:
                break
        skill_ctx = ", ".join(norm_skills[:3]) if norm_skills else (req.topic or "software development")
        topic_label = req.topic or "this interview topic"
        return WordExplainResponse(
            word=display_word,
            simple_english_meaning=(
                f"In the context of {topic_label}, '{display_word}' refers to a key technical or interview concept "
                f"related to {skill_ctx} as asked in this question."
            ),
            hindi_meaning=f"{req.topic} के संदर्भ में '{display_word}' एक महत्वपूर्ण तकनीकी या इंटरव्यू शब्द है।",
            hindi_explanation=(
                f"इस प्रश्न ({req.topic}) में '{display_word}' का इस्तेमाल {skill_ctx} के व्यावहारिक काम और "
                "उसकी सही कार्यप्रणाली को समझाने के लिए किया गया है। उत्तर देते समय इसे अपने प्रोजेक्ट या कोड के उदाहरण से जोड़ें।"
            ),
            practical_example=(
                f"When answering about {skill_ctx}, explain what '{display_word}' does in production and why it matters."
            ),
            pronunciation=f"{display_word} (Speak clearly syllable-by-syllable)",
            interview_usage=(
                f"\"Could you explain how {display_word} impacts {skill_ctx} in your recent project?\""
            ),
            matched_terms_in_context=matched_in_ctx,
            explanation_source="contextual_nlp_fallback",
        )

    def generate_hint(self, req: InterviewHintRequest) -> InterviewHintResponse:
        status = self.get_provider_status()
        kps = [k for k in req.key_points if k]
        cat_lower = (req.category or "").lower()

        if status["llm_configured"]:
            llm_sys = (
                "You are a supportive Indian interview mentor. Give a short, helpful HINT to nudge the candidate without "
                "giving away the direct answer. Return JSON: {\"hint_english\": str, \"hint_hindi\": str}."
            )
            llm_user = json.dumps({
                "question": req.question_text,
                "topic": req.topic,
                "category": req.category,
                "key_points": kps[:3],
            })
            llm_res = self._call_external_llm_json(llm_sys, llm_user)
            if llm_res and llm_res.get("hint_english"):
                return InterviewHintResponse(
                    hint_english=llm_res["hint_english"],
                    hint_hindi=llm_res.get("hint_hindi") if req.hindi_assistance_mode != "English Only" else None,
                    hint_source=status["mode"],
                )

        if "hr" in cat_lower or "behavioral" in cat_lower:
            hint_en = (
                f"Structure your answer using STAR: describe the Situation, your specific Task, the concrete Action you took"
                + (f" (focusing on {kps[0]})" if kps else "")
                + ", and the measurable Result."
            )
            hint_hi = (
                "संकेत (Hint): अपना उत्तर STAR तरीके से दें — पहले स्थिति (Situation), फिर आपका काम (Task), "
                "आपने क्या कदम उठाए (Action), और अंत में क्या परिणाम (Result) मिला।"
            )
        elif kps:
            hint_en = (
                f"Think about how '{kps[0]}'"
                + (f" and '{kps[1]}'" if len(kps) > 1 else "")
                + f" relate to {req.topic}. Give a concrete example or trade-off."
            )
            hint_hi = (
                f"संकेत (Hint): {req.topic} के संदर्भ में '{kps[0]}'"
                + (f" और '{kps[1]}'" if len(kps) > 1 else "")
                + " के बारे में सोचें और एक छोटा real-world उदाहरण जोड़ें।"
            )
        else:
            hint_en = (
                f"Break down your answer for {req.topic} into three steps: core definition, how it works in practice, and one trade-off or edge case."
            )
            hint_hi = (
                f"संकेत (Hint): {req.topic} पर अपना उत्तर 3 हिस्सों में बाँटें — मुख्य परिभाषा, असली प्रोजेक्ट में उपयोग, और एक trade-off या edge case।"
            )

        return InterviewHintResponse(
            hint_english=hint_en,
            hint_hindi=hint_hi if req.hindi_assistance_mode != "English Only" else None,
            hint_source="nlp_rubric_fallback",
        )


interview_engine = InterviewEngine()
