const db = require('../config/db');
const aiService = require('../services/aiService');
const { successResponse, errorResponse } = require('../utils/responseHelper');

const VALID_INTERVIEW_TYPES = new Set([
  'Technical',
  'HR',
  'Behavioural',
  'Coding',
  'Aptitude',
  'Project-Based',
  'Mixed',
  'Company-Specific',
]);
const VALID_DIFFICULTIES = new Set(['Beginner', 'Intermediate', 'Advanced']);
const VALID_DURATIONS = new Set([10, 20, 30]);
const VALID_MODES = new Set(['text', 'voice', 'hybrid']);

/**
 * Gathers student's resume skills, project titles, job-matching skill gaps,
 * and past interview weak/strong topics to personalize interview prep.
 */
async function getStudentPersonalizationContext(studentId) {
  const [profileRes, skillsRes, projectsRes, appsRes, recsRes, reportsRes, weakAnsRes] = await Promise.all([
    db.query('SELECT headline, interests, education_level, major, experience_years FROM student_profiles WHERE id = $1', [studentId]),
    db.query(
      `SELECT s.name FROM student_skills ss
       JOIN skills s ON ss.skill_id = s.id
       WHERE ss.student_id = $1`,
      [studentId]
    ),
    db.query(
      `SELECT title, technologies, description FROM student_projects WHERE student_id = $1 ORDER BY created_at DESC LIMIT 5`,
      [studentId]
    ),
    db.query(
      `SELECT match_details, j.title as job_title
       FROM applications a
       JOIN jobs j ON a.job_id = j.id
       WHERE a.student_id = $1
       ORDER BY a.applied_at DESC LIMIT 5`,
      [studentId]
    ),
    db.query(
      `SELECT missing_skills FROM job_recommendations WHERE student_id = $1 ORDER BY created_at DESC LIMIT 5`,
      [studentId]
    ),
    db.query(
      `SELECT overall_score, strong_areas, weak_areas FROM interview_reports WHERE student_id = $1 ORDER BY created_at DESC LIMIT 10`,
      [studentId]
    ),
    db.query(
      `SELECT sq.topic, AVG(ia.score) as avg_score
       FROM interview_answers ia
       JOIN interview_session_questions sq ON ia.session_question_id = sq.id
       WHERE ia.student_id = $1 AND sq.topic IS NOT NULL
       GROUP BY sq.topic
       HAVING AVG(ia.score) < 6.0
       ORDER BY avg_score ASC
       LIMIT 6`,
      [studentId]
    ),
  ]);

  const profile = profileRes.rows[0] || {};
  const skills = skillsRes.rows.map((r) => r.name);
  const projects = projectsRes.rows.map((p) => `${p.title}${p.technologies ? ` (${p.technologies})` : ''}`);

  const missingSet = new Set();
  for (const app of appsRes.rows) {
    const missing = app.match_details?.missing_skills || [];
    for (const s of missing) missingSet.add(s);
  }
  for (const rec of recsRes.rows) {
    const missing = Array.isArray(rec.missing_skills) ? rec.missing_skills : [];
    for (const s of missing) missingSet.add(s);
  }

  const weakTopics = weakAnsRes.rows.map((r) => r.topic);
  const strongAreas = [];
  for (const r of reportsRes.rows) {
    if (Array.isArray(r.strong_areas)) {
      for (const a of r.strong_areas) {
        if (!strongAreas.includes(a)) strongAreas.push(a);
      }
    }
    if (Array.isArray(r.weak_areas)) {
      for (const w of r.weak_areas) {
        const cleanTopic = String(w).split(' (')[0];
        if (cleanTopic && !weakTopics.includes(cleanTopic)) weakTopics.push(cleanTopic);
      }
    }
  }

  const scores = reportsRes.rows.map((r) => parseFloat(r.overall_score || 0));
  const avgScore = scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;
  const bestScore = scores.length > 0 ? Math.max(...scores) : null;

  const targetJobTitle = appsRes.rows[0]?.job_title || profile.headline || 'Full Stack Developer';

  return {
    profile,
    skills,
    projects,
    missingSkills: Array.from(missingSet),
    weakTopics,
    strongAreas: strongAreas.slice(0, 6),
    averageScore: avgScore,
    bestScore,
    totalCompletedReports: reportsRes.rows.length,
    targetJobTitle,
  };
}

// GET /api/interviews/dashboard
exports.getDashboard = async (req, res) => {
  try {
    const studentId = req.user.studentProfileId;
    if (!studentId) {
      return errorResponse(res, 'Student profile not found.', 404);
    }

    const [ctx, aiStatus, sessionsRes, practiceRes] = await Promise.all([
      getStudentPersonalizationContext(studentId),
      aiService.getInterviewAIStatus(),
      db.query(
        `SELECT s.id, s.target_role, s.interview_type, s.difficulty, s.duration_minutes, s.status, s.started_at, s.ended_at,
                r.overall_score
         FROM interview_sessions s
         LEFT JOIN interview_reports r ON r.session_id = s.id
         WHERE s.student_id = $1
         ORDER BY s.started_at DESC LIMIT 8`,
        [studentId]
      ),
      db.query(
        `SELECT COUNT(*) as total_practiced, COALESCE(ROUND(AVG(score)::numeric, 1), 0) as avg_practice_score
         FROM practice_progress WHERE student_id = $1`,
        [studentId]
      ),
    ]);

    let roadmap = null;
    try {
      roadmap = await aiService.generateInterviewRoadmap({
        target_role: req.query.role || ctx.targetJobTitle || 'Full Stack Developer',
        candidate_skills: ctx.skills,
        missing_skills: ctx.missingSkills,
        weak_topics: ctx.weakTopics,
        average_score: ctx.averageScore,
      });
    } catch {
      roadmap = {
        target_role: ctx.targetJobTitle || 'Full Stack Developer',
        readiness_level: ctx.averageScore !== null ? `Average Score: ${ctx.averageScore}%` : 'Assessment Pending',
        focus_skills: ctx.missingSkills.slice(0, 5),
        weak_topics: ctx.weakTopics,
        phases: [
          {
            phase: 'Phase 1: Core Resume Skills Verification',
            focus: ctx.skills.slice(0, 4),
            action: 'Practice technical questions covering your listed resume skills.',
          },
          {
            phase: 'Phase 2: Weak Areas & Job Gap Closing',
            focus: [...ctx.weakTopics, ...ctx.missingSkills].slice(0, 4),
            action: 'Focus on missing job requirements and any topics below 60% in mock interviews.',
          },
        ],
        ai_provider_mode: 'fallback_question_bank',
      };
    }

    return successResponse(res, {
      ai_status: aiStatus,
      stats: {
        completed_interviews: ctx.totalCompletedReports,
        average_score: ctx.averageScore,
        best_score: ctx.bestScore,
        questions_practiced: parseInt(practiceRes.rows[0]?.total_practiced || 0, 10),
        avg_practice_score: parseFloat(practiceRes.rows[0]?.avg_practice_score || 0),
      },
      personalization: {
        skills: ctx.skills,
        missing_skills: ctx.missingSkills,
        weak_topics: ctx.weakTopics,
        strong_areas: ctx.strongAreas,
        target_role_suggestion: ctx.targetJobTitle,
      },
      recent_sessions: sessionsRes.rows,
      roadmap,
    });
  } catch (error) {
    console.error('Interview getDashboard Error:', error.message);
    return errorResponse(res, 'Failed to load interview preparation dashboard.', 500);
  }
};

// GET /api/interviews/questions
exports.getQuestions = async (req, res) => {
  try {
    const studentId = req.user.studentProfileId;
    const { role, category, difficulty, prep_track, company, topic, search, personalized } = req.query;

    const conditions = [];
    const params = [];

    if (role && role !== 'All') {
      params.push(`%${role.trim()}%`);
      conditions.push(`(LOWER(role) LIKE LOWER($${params.length}) OR role = 'Software Engineer')`);
    }
    if (category && category !== 'All') {
      params.push(category.trim());
      conditions.push(`LOWER(category) = LOWER($${params.length})`);
    }
    if (difficulty && difficulty !== 'All') {
      params.push(difficulty.trim());
      conditions.push(`LOWER(difficulty) = LOWER($${params.length})`);
    }
    if (prep_track && prep_track !== 'All') {
      params.push(prep_track.trim());
      conditions.push(`LOWER(prep_track) = LOWER($${params.length})`);
    }
    if (company && company !== 'All') {
      params.push(`%${company.trim()}%`);
      conditions.push(`LOWER(COALESCE(company_tag, '')) LIKE LOWER($${params.length})`);
    }
    if (topic && topic.trim()) {
      params.push(`%${topic.trim()}%`);
      conditions.push(`(LOWER(topic) LIKE LOWER($${params.length}) OR LOWER(question_text) LIKE LOWER($${params.length}))`);
    }
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      conditions.push(`(LOWER(question_text) LIKE LOWER($${params.length}) OR LOWER(topic) LIKE LOWER($${params.length}))`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const qRes = await db.query(
      `SELECT id, role, prep_track, category, difficulty, company_tag, topic, question_text,
              expected_answer, key_points, explanation, follow_up_questions, is_ai_generated
       FROM interview_questions
       ${whereClause}
       ORDER BY id ASC`,
      params
    );

    let questions = qRes.rows;

    if (personalized === 'true' && studentId) {
      const ctx = await getStudentPersonalizationContext(studentId);
      const skillsLower = ctx.skills.map((s) => s.toLowerCase());
      const missingLower = ctx.missingSkills.map((s) => s.toLowerCase());
      const weakLower = ctx.weakTopics.map((w) => w.toLowerCase());

      questions = questions
        .map((q) => {
          const blob = `${q.topic} ${q.question_text} ${q.role}`.toLowerCase();
          let relevance = 0;
          const reasons = [];

          if (role && role !== 'All' && q.role.toLowerCase() === role.trim().toLowerCase()) {
            relevance += 3;
          }
          for (let i = 0; i < skillsLower.length; i++) {
            if (blob.includes(skillsLower[i])) {
              relevance += 4;
              reasons.push(`Matches your skill: ${ctx.skills[i]}`);
              break;
            }
          }
          for (let i = 0; i < missingLower.length; i++) {
            if (blob.includes(missingLower[i])) {
              relevance += 3;
              reasons.push(`Addresses job gap: ${ctx.missingSkills[i]}`);
              break;
            }
          }
          for (let i = 0; i < weakLower.length; i++) {
            if (weakLower[i] && blob.includes(weakLower[i])) {
              relevance += 5;
              reasons.push(`Recommended for weak area: ${ctx.weakTopics[i]}`);
              break;
            }
          }

          return {
            ...q,
            personalization_score: relevance,
            personalization_reason: reasons[0] || null,
          };
        })
        .sort((a, b) => b.personalization_score - a.personalization_score);
    }

    return successResponse(res, {
      count: questions.length,
      questions,
    });
  } catch (error) {
    console.error('Interview getQuestions Error:', error.message);
    return errorResponse(res, 'Failed to fetch interview questions.', 500);
  }
};

// POST /api/interviews/questions/:questionId/practice
exports.practiceQuestion = async (req, res) => {
  try {
    const studentId = req.user.studentProfileId;
    const { questionId } = req.params;
    const { answer_text, hindi_assistance_mode = 'English + Hindi Explanation' } = req.body || {};

    if (!answer_text || typeof answer_text !== 'string' || !answer_text.trim()) {
      return errorResponse(res, 'Please enter an answer to evaluate.', 400);
    }

    const qRes = await db.query('SELECT * FROM interview_questions WHERE id = $1', [questionId]);
    if (qRes.rows.length === 0) {
      return errorResponse(res, 'Interview question not found.', 404);
    }
    const q = qRes.rows[0];

    const skillsRes = await db.query(
      `SELECT s.name FROM student_skills ss JOIN skills s ON ss.skill_id = s.id WHERE ss.student_id = $1`,
      [studentId]
    );

    const evaluation = await aiService.evaluateInterviewAnswer({
      question_text: q.question_text,
      expected_answer: q.expected_answer,
      key_points: Array.isArray(q.key_points) ? q.key_points : [],
      category: q.category,
      topic: q.topic,
      difficulty: q.difficulty,
      target_role: q.role,
      answer_text: answer_text.trim(),
      candidate_skills: skillsRes.rows.map((r) => r.name),
      ask_follow_up_allowed: false,
      available_follow_ups: Array.isArray(q.follow_up_questions) ? q.follow_up_questions : [],
      hindi_assistance_mode,
    });

    await db.query(
      `INSERT INTO practice_progress (student_id, question_id, answer_text, score, evaluation_data)
       VALUES ($1, $2, $3, $4, $5)`,
      [studentId, questionId, answer_text.trim(), evaluation.score, JSON.stringify(evaluation)]
    );

    return successResponse(res, { evaluation }, 'Practice answer evaluated.');
  } catch (error) {
    console.error('Interview practiceQuestion Error:', error.message);
    return errorResponse(
      res,
      error.isAIServiceUnavailable
        ? error.message
        : 'Failed to evaluate practice answer.',
      error.isAIServiceUnavailable ? 503 : 500
    );
  }
};

// POST /api/interviews/start
exports.startInterview = async (req, res) => {
  let client;
  try {
    const studentId = req.user.studentProfileId;
    if (!studentId) {
      return errorResponse(res, 'Student profile not found.', 404);
    }

    const {
      target_role = 'Full Stack Developer',
      interview_type = 'Technical',
      difficulty = 'Intermediate',
      duration_minutes = 20,
      company_name = null,
      mode = 'text',
      interview_language = 'English',
      hindi_assistance_mode = 'English + Hindi Explanation',
      interview_style = 'Friendly Interviewer',
      company_scenario = 'General Fresher Interview',
      voice_preference = 'Device Default',
    } = req.body || {};

    if (!VALID_INTERVIEW_TYPES.has(interview_type)) {
      return errorResponse(res, 'Invalid interview type selected.', 400);
    }
    if (!VALID_DIFFICULTIES.has(difficulty)) {
      return errorResponse(res, 'Invalid difficulty. Must be Beginner, Intermediate, or Advanced.', 400);
    }
    const parsedDuration = parseInt(duration_minutes, 10);
    if (!VALID_DURATIONS.has(parsedDuration)) {
      return errorResponse(res, 'Duration must be 10, 20, or 30 minutes.', 400);
    }
    if (!VALID_MODES.has(mode)) {
      return errorResponse(res, 'Mode must be text, voice, or hybrid.', 400);
    }

    const ctx = await getStudentPersonalizationContext(studentId);
    const trimmedRole = String(target_role).trim() || 'Full Stack Developer';
    const trimmedCompany = company_name ? String(company_name).trim() : null;

    let plan;
    let fallbackNotice = null;
    try {
      plan = await aiService.generateInterviewPlan({
        target_role: trimmedRole,
        interview_type,
        difficulty,
        duration_minutes: parsedDuration,
        company_name: trimmedCompany,
        interview_language,
        hindi_assistance_mode,
        interview_style,
        company_scenario,
        candidate_skills: ctx.skills,
        missing_skills: ctx.missingSkills,
        weak_topics: ctx.weakTopics,
        projects: ctx.projects,
      });
    } catch (aiErr) {
      if (!aiErr.isAIServiceUnavailable) throw aiErr;
      // Use clearly identified fallback question bank from PostgreSQL if Python AI service is offline
      const durationCount = parsedDuration === 10 ? 5 : parsedDuration === 20 ? 8 : 12;
      const bankRes = await db.query(
        `SELECT * FROM interview_questions
         WHERE LOWER(role) = LOWER($1) OR role = 'Software Engineer'
         ORDER BY CASE WHEN LOWER(role) = LOWER($1) THEN 0 ELSE 1 END, id ASC
         LIMIT $2`,
        [trimmedRole, durationCount]
      );
      fallbackNotice = aiErr.message;
      plan = {
        ai_provider_mode: 'fallback_question_bank',
        provider_notice: `AI service offline — loaded clearly identified PostgreSQL Fallback Question Bank. (${aiErr.message})`,
        target_question_count: bankRes.rows.length,
        focus_topics: Array.from(new Set(bankRes.rows.map((r) => r.topic))),
        interviewer_greeting: `Welcome to your ${company_scenario} practice simulation for ${trimmedRole}. Let us begin.`,
        questions: bankRes.rows,
      };
    }

    if (!plan.questions || plan.questions.length === 0) {
      return errorResponse(res, 'No interview questions could be prepared for the selected criteria.', 400);
    }

    client = await db.getClient();
    await client.query('BEGIN');

    const sessionRes = await client.query(
      `INSERT INTO interview_sessions
        (student_id, target_role, company_name, interview_type, difficulty, duration_minutes, mode,
         interview_language, hindi_assistance_mode, interview_style, company_scenario, voice_preference,
         status, ai_provider_mode, total_questions, answered_questions, current_question_index, personalization_context)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'in_progress', $13, $14, 0, 0, $15)
       RETURNING *`,
      [
        studentId,
        trimmedRole,
        trimmedCompany,
        interview_type,
        difficulty,
        parsedDuration,
        mode,
        interview_language,
        hindi_assistance_mode,
        interview_style,
        company_scenario,
        voice_preference,
        plan.ai_provider_mode,
        plan.questions.length,
        JSON.stringify({
          candidate_skills: ctx.skills,
          missing_skills: ctx.missingSkills,
          weak_topics: ctx.weakTopics,
          focus_topics: plan.focus_topics,
          interviewer_greeting: plan.interviewer_greeting || '',
          planned_queue: plan.questions.slice(1),
          provider_notice: plan.provider_notice,
        }),
      ]
    );

    const session = sessionRes.rows[0];
    const firstQ = plan.questions[0];

    const firstTurnRes = await client.query(
      `INSERT INTO interview_session_questions
        (session_id, question_id, turn_order, is_follow_up, question_text, category, topic, difficulty, expected_answer, key_points)
       VALUES ($1, $2, 1, FALSE, $3, $4, $5, $6, $7, $8)
       RETURNING id, session_id, turn_order, is_follow_up, question_text, category, topic, difficulty, asked_at`,
      [
        session.id,
        firstQ.id || null,
        firstQ.question_text,
        firstQ.category || 'Technical',
        firstQ.topic || 'General',
        firstQ.difficulty || difficulty,
        firstQ.expected_answer || '',
        JSON.stringify(firstQ.key_points || []),
      ]
    );

    // Store first question's follow_up_questions inside personalization_context for adaptive follow-up checks
    await client.query(
      `UPDATE interview_sessions
       SET personalization_context = personalization_context || $1::jsonb
       WHERE id = $2`,
      [
        JSON.stringify({
          current_follow_ups: firstQ.follow_up_questions || [],
          current_personalization_reason: firstQ.personalization_reason || null,
        }),
        session.id,
      ]
    );

    await client.query('COMMIT');

    return successResponse(
      res,
      {
        session: {
          id: session.id,
          target_role: session.target_role,
          company_name: session.company_name,
          interview_type: session.interview_type,
          difficulty: session.difficulty,
          duration_minutes: session.duration_minutes,
          mode: session.mode,
          interview_language: session.interview_language,
          hindi_assistance_mode: session.hindi_assistance_mode,
          interview_style: session.interview_style,
          company_scenario: session.company_scenario,
          voice_preference: session.voice_preference,
          status: session.status,
          ai_provider_mode: session.ai_provider_mode,
          total_questions: session.total_questions,
          answered_questions: session.answered_questions,
          started_at: session.started_at,
        },
        provider_notice: plan.provider_notice,
        interviewer_greeting: plan.interviewer_greeting || '',
        fallback_warning: fallbackNotice,
        focus_topics: plan.focus_topics,
        current_question: {
          ...firstTurnRes.rows[0],
          personalization_reason: firstQ.personalization_reason || null,
        },
      },
      'Mock interview session started.',
      201
    );
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Interview startInterview Error:', error.message);
    return errorResponse(res, 'Failed to start mock interview session.', 500);
  } finally {
    if (client) client.release();
  }
};

// GET /api/interviews/sessions/:id
exports.getSessionState = async (req, res) => {
  try {
    const studentId = req.user.studentProfileId;
    const { id } = req.params;

    const sRes = await db.query('SELECT * FROM interview_sessions WHERE id = $1', [id]);
    if (sRes.rows.length === 0) {
      return errorResponse(res, 'Interview session not found.', 404);
    }
    const session = sRes.rows[0];
    if (session.student_id !== studentId) {
      return errorResponse(res, 'Access denied to this interview session.', 403);
    }

    const turnsRes = await db.query(
      `SELECT sq.id, sq.turn_order, sq.is_follow_up, sq.question_text, sq.category, sq.topic, sq.difficulty, sq.asked_at,
              ia.id as answer_id, ia.answer_text, ia.input_mode, ia.score, ia.technical_correctness,
              ia.relevance_score, ia.completeness_score, ia.clarity_score, ia.problem_solving_score,
              ia.communication_score, ia.evaluation_data, ia.submitted_at
       FROM interview_session_questions sq
       LEFT JOIN interview_answers ia ON ia.session_question_id = sq.id
       WHERE sq.session_id = $1
       ORDER BY sq.turn_order ASC`,
      [id]
    );

    const unanswered = turnsRes.rows.find((t) => !t.answer_id);
    const completedTurns = turnsRes.rows.filter((t) => t.answer_id);

    return successResponse(res, {
      session: {
        id: session.id,
        target_role: session.target_role,
        company_name: session.company_name,
        interview_type: session.interview_type,
        difficulty: session.difficulty,
        duration_minutes: session.duration_minutes,
        mode: session.mode,
        interview_language: session.interview_language || 'English',
        hindi_assistance_mode: session.hindi_assistance_mode || 'English + Hindi Explanation',
        interview_style: session.interview_style || 'Friendly Interviewer',
        company_scenario: session.company_scenario || 'General Fresher Interview',
        voice_preference: session.voice_preference || 'Device Default',
        status: session.status,
        ai_provider_mode: session.ai_provider_mode,
        total_questions: session.total_questions,
        answered_questions: session.answered_questions,
        started_at: session.started_at,
        ended_at: session.ended_at,
      },
      provider_notice: session.personalization_context?.provider_notice || '',
      interviewer_greeting: session.personalization_context?.interviewer_greeting || '',
      completed_turns: completedTurns,
      current_question: unanswered || null,
    });
  } catch (error) {
    console.error('Interview getSessionState Error:', error.message);
    return errorResponse(res, 'Failed to fetch interview session.', 500);
  }
};

// POST /api/interviews/:id/answer
exports.submitAnswer = async (req, res) => {
  let client;
  try {
    const studentId = req.user.studentProfileId;
    const { id } = req.params;
    const { session_question_id, answer_text, input_mode = 'text', response_time_seconds = 0 } = req.body || {};

    if (!answer_text || typeof answer_text !== 'string' || !answer_text.trim()) {
      return errorResponse(res, 'Answer text is required.', 400);
    }

    const sRes = await db.query('SELECT * FROM interview_sessions WHERE id = $1', [id]);
    if (sRes.rows.length === 0) {
      return errorResponse(res, 'Interview session not found.', 404);
    }
    const session = sRes.rows[0];
    if (session.student_id !== studentId) {
      return errorResponse(res, 'Access denied to this interview session.', 403);
    }
    if (session.status === 'completed') {
      return errorResponse(res, 'This interview session has already been completed.', 400);
    }

    // Find target question (either specified session_question_id or latest unanswered turn)
    let targetQuestion;
    if (session_question_id) {
      const qRes = await db.query(
        'SELECT * FROM interview_session_questions WHERE id = $1 AND session_id = $2',
        [session_question_id, id]
      );
      targetQuestion = qRes.rows[0];
    } else {
      const qRes = await db.query(
        `SELECT sq.* FROM interview_session_questions sq
         LEFT JOIN interview_answers ia ON ia.session_question_id = sq.id
         WHERE sq.session_id = $1 AND ia.id IS NULL
         ORDER BY sq.turn_order ASC LIMIT 1`,
        [id]
      );
      targetQuestion = qRes.rows[0];
    }

    if (!targetQuestion) {
      return errorResponse(res, 'No active unanswered question found for this session.', 400);
    }

    const existingAns = await db.query(
      'SELECT id FROM interview_answers WHERE session_question_id = $1',
      [targetQuestion.id]
    );
    if (existingAns.rows.length > 0) {
      return errorResponse(res, 'This question has already been answered.', 409);
    }

    const ctxData = session.personalization_context || {};
    const plannedQueue = Array.isArray(ctxData.planned_queue) ? [...ctxData.planned_queue] : [];
    const currentFollowUps = Array.isArray(ctxData.current_follow_ups) ? ctxData.current_follow_ups : [];

    // Evaluate with Python AI Service (strictly no fake evaluation if AI service is unavailable!)
    const evaluation = await aiService.evaluateInterviewAnswer({
      question_text: targetQuestion.question_text,
      expected_answer: targetQuestion.expected_answer || '',
      key_points: Array.isArray(targetQuestion.key_points) ? targetQuestion.key_points : [],
      category: targetQuestion.category || 'Technical',
      topic: targetQuestion.topic || 'General',
      difficulty: targetQuestion.difficulty || session.difficulty,
      target_role: session.target_role,
      answer_text: answer_text.trim(),
      candidate_skills: ctxData.candidate_skills || [],
      ask_follow_up_allowed: !targetQuestion.is_follow_up && plannedQueue.length >= 0,
      available_follow_ups: currentFollowUps,
      interview_style: session.interview_style || 'Friendly Interviewer',
      hindi_assistance_mode: session.hindi_assistance_mode || 'English + Hindi Explanation',
    });

    client = await db.getClient();
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO interview_answers
        (session_id, session_question_id, student_id, answer_text, input_mode, response_time_seconds,
         score, technical_correctness, relevance_score, completeness_score, clarity_score,
         problem_solving_score, communication_score, evaluation_data)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        session.id,
        targetQuestion.id,
        studentId,
        answer_text.trim(),
        input_mode === 'voice' ? 'voice' : 'text',
        parseInt(response_time_seconds, 10) || 0,
        evaluation.score,
        evaluation.technical_correctness,
        evaluation.relevance_score,
        evaluation.completeness_score,
        evaluation.clarity_score,
        evaluation.problem_solving_score,
        evaluation.communication_score,
        JSON.stringify({
          positive_points: evaluation.positive_points,
          missing_concepts: evaluation.missing_concepts,
          mistakes: evaluation.mistakes,
          suggested_improved_answer: evaluation.suggested_improved_answer,
          tips: evaluation.tips,
          hindi_feedback: evaluation.hindi_feedback || null,
          evaluation_mode: evaluation.evaluation_mode,
          provider_notice: evaluation.provider_notice,
          observable_metrics: evaluation.observable_metrics,
        }),
      ]
    );

    // Determine next question: adaptive follow-up OR next planned question
    let nextQuestion = null;
    let nextFollowUps = [];
    let updatedTotal = session.total_questions;

    if (evaluation.should_ask_follow_up && evaluation.follow_up_question && !targetQuestion.is_follow_up) {
      const nextTurnOrder = targetQuestion.turn_order + 1;
      const followTurnRes = await client.query(
        `INSERT INTO interview_session_questions
          (session_id, question_id, turn_order, is_follow_up, parent_turn_id, question_text, category, topic, difficulty, expected_answer, key_points)
         VALUES ($1, NULL, $2, TRUE, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, session_id, turn_order, is_follow_up, question_text, category, topic, difficulty, asked_at`,
        [
          session.id,
          nextTurnOrder,
          targetQuestion.id,
          evaluation.follow_up_question,
          targetQuestion.category,
          targetQuestion.topic,
          targetQuestion.difficulty,
          evaluation.follow_up_question,
          JSON.stringify([]),
        ]
      );
      nextQuestion = {
        ...followTurnRes.rows[0],
        personalization_reason: 'Adaptive follow-up based on your previous response',
      };
      updatedTotal = session.total_questions + 1;
    } else if (plannedQueue.length > 0) {
      const upcoming = plannedQueue.shift();
      const nextTurnOrder = targetQuestion.turn_order + 1;
      const nextTurnRes = await client.query(
        `INSERT INTO interview_session_questions
          (session_id, question_id, turn_order, is_follow_up, question_text, category, topic, difficulty, expected_answer, key_points)
         VALUES ($1, $2, $3, FALSE, $4, $5, $6, $7, $8, $9)
         RETURNING id, session_id, turn_order, is_follow_up, question_text, category, topic, difficulty, asked_at`,
        [
          session.id,
          upcoming.id || null,
          nextTurnOrder,
          upcoming.question_text,
          upcoming.category || 'Technical',
          upcoming.topic || 'General',
          upcoming.difficulty || session.difficulty,
          upcoming.expected_answer || '',
          JSON.stringify(upcoming.key_points || []),
        ]
      );
      nextQuestion = {
        ...nextTurnRes.rows[0],
        personalization_reason: upcoming.personalization_reason || null,
      };
      nextFollowUps = upcoming.follow_up_questions || [];
    }

    const updatedContext = {
      ...ctxData,
      planned_queue: plannedQueue,
      current_follow_ups: nextFollowUps,
    };

    const newAnsweredCount = (session.answered_questions || 0) + 1;
    await client.query(
      `UPDATE interview_sessions
       SET answered_questions = $1,
           total_questions = $2,
           current_question_index = $3,
           ai_provider_mode = $4,
           personalization_context = $5
       WHERE id = $6`,
      [
        newAnsweredCount,
        updatedTotal,
        newAnsweredCount,
        evaluation.evaluation_mode,
        JSON.stringify(updatedContext),
        session.id,
      ]
    );

    await client.query('COMMIT');

    return successResponse(res, {
      evaluation,
      answered_questions: newAnsweredCount,
      total_questions: updatedTotal,
      has_next_question: Boolean(nextQuestion),
      next_question: nextQuestion,
    }, 'Answer evaluated and recorded.');
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Interview submitAnswer Error:', error.message);
    return errorResponse(
      res,
      error.isAIServiceUnavailable
        ? error.message
        : 'Failed to submit and evaluate interview answer.',
      error.isAIServiceUnavailable ? 503 : 500
    );
  } finally {
    if (client) client.release();
  }
};

// POST /api/interviews/:id/evaluate
exports.evaluateTurn = async (req, res) => {
  try {
    const studentId = req.user.studentProfileId;
    const { id } = req.params;
    const { session_question_id, answer_text } = req.body || {};

    const sRes = await db.query('SELECT * FROM interview_sessions WHERE id = $1', [id]);
    if (sRes.rows.length === 0) {
      return errorResponse(res, 'Interview session not found.', 404);
    }
    const session = sRes.rows[0];
    if (session.student_id !== studentId) {
      return errorResponse(res, 'Access denied to this interview session.', 403);
    }

    if (!answer_text || typeof answer_text !== 'string' || !answer_text.trim()) {
      return errorResponse(res, 'Answer text is required for evaluation.', 400);
    }

    const qRes = await db.query(
      'SELECT * FROM interview_session_questions WHERE id = $1 AND session_id = $2',
      [session_question_id, id]
    );
    if (qRes.rows.length === 0) {
      return errorResponse(res, 'Session question not found.', 404);
    }
    const q = qRes.rows[0];

    const evaluation = await aiService.evaluateInterviewAnswer({
      question_text: q.question_text,
      expected_answer: q.expected_answer || '',
      key_points: Array.isArray(q.key_points) ? q.key_points : [],
      category: q.category || 'Technical',
      topic: q.topic || 'General',
      difficulty: q.difficulty || session.difficulty,
      target_role: session.target_role,
      answer_text: answer_text.trim(),
      candidate_skills: session.personalization_context?.candidate_skills || [],
      ask_follow_up_allowed: false,
      available_follow_ups: [],
    });

    return successResponse(res, { evaluation }, 'Answer evaluated.');
  } catch (error) {
    console.error('Interview evaluateTurn Error:', error.message);
    return errorResponse(
      res,
      error.isAIServiceUnavailable ? error.message : 'Failed to evaluate answer.',
      error.isAIServiceUnavailable ? 503 : 500
    );
  }
};

// POST /api/interviews/:id/complete
exports.completeInterview = async (req, res) => {
  let client;
  try {
    const studentId = req.user.studentProfileId;
    const { id } = req.params;

    const sRes = await db.query('SELECT * FROM interview_sessions WHERE id = $1', [id]);
    if (sRes.rows.length === 0) {
      return errorResponse(res, 'Interview session not found.', 404);
    }
    const session = sRes.rows[0];
    if (session.student_id !== studentId) {
      return errorResponse(res, 'Access denied to this interview session.', 403);
    }

    // If already completed and report exists, return existing report
    if (session.status === 'completed') {
      const existingRep = await db.query('SELECT * FROM interview_reports WHERE session_id = $1', [id]);
      if (existingRep.rows.length > 0) {
        return successResponse(res, { report: existingRep.rows[0], session }, 'Interview report retrieved.');
      }
    }

    const turnsRes = await db.query(
      `SELECT sq.turn_order, sq.question_text, sq.category, sq.topic, sq.difficulty, sq.is_follow_up,
              ia.answer_text, ia.score, ia.technical_correctness, ia.relevance_score, ia.completeness_score,
              ia.communication_score, ia.problem_solving_score, ia.evaluation_data
       FROM interview_session_questions sq
       JOIN interview_answers ia ON ia.session_question_id = sq.id
       WHERE sq.session_id = $1
       ORDER BY sq.turn_order ASC`,
      [id]
    );

    const turnsPayload = turnsRes.rows.map((r) => ({
      turn_order: r.turn_order,
      question_text: r.question_text,
      category: r.category || 'Technical',
      topic: r.topic || 'General',
      difficulty: r.difficulty || session.difficulty,
      is_follow_up: Boolean(r.is_follow_up),
      answer_text: r.answer_text,
      score: parseFloat(r.score || 0),
      technical_correctness: parseFloat(r.technical_correctness || 0),
      relevance_score: parseFloat(r.relevance_score || 0),
      completeness_score: parseFloat(r.completeness_score || 0),
      communication_score: parseFloat(r.communication_score || 0),
      problem_solving_score: parseFloat(r.problem_solving_score || 0),
      positive_points: r.evaluation_data?.positive_points || [],
      missing_concepts: r.evaluation_data?.missing_concepts || [],
      mistakes: r.evaluation_data?.mistakes || [],
      suggested_improved_answer: r.evaluation_data?.suggested_improved_answer || '',
    }));

    const reportData = await aiService.generateInterviewReport({
      target_role: session.target_role,
      interview_type: session.interview_type,
      difficulty: session.difficulty,
      turns: turnsPayload,
      missing_job_skills: session.personalization_context?.missing_skills || [],
      hindi_assistance_mode: session.hindi_assistance_mode || 'English + Hindi Explanation',
    });

    client = await db.getClient();
    await client.query('BEGIN');

    const savedRepRes = await client.query(
      `INSERT INTO interview_reports
        (session_id, student_id, overall_score, technical_knowledge_score, answer_relevance_score,
         answer_completeness_score, communication_clarity_score, problem_solving_score,
         strong_areas, weak_areas, incorrect_questions, recommended_topics,
         preparation_suggestions, question_wise_evaluation, feedback_hindi, ai_provider_mode)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       ON CONFLICT (session_id) DO UPDATE SET
         overall_score = EXCLUDED.overall_score,
         technical_knowledge_score = EXCLUDED.technical_knowledge_score,
         answer_relevance_score = EXCLUDED.answer_relevance_score,
         answer_completeness_score = EXCLUDED.answer_completeness_score,
         communication_clarity_score = EXCLUDED.communication_clarity_score,
         problem_solving_score = EXCLUDED.problem_solving_score,
         strong_areas = EXCLUDED.strong_areas,
         weak_areas = EXCLUDED.weak_areas,
         incorrect_questions = EXCLUDED.incorrect_questions,
         recommended_topics = EXCLUDED.recommended_topics,
         preparation_suggestions = EXCLUDED.preparation_suggestions,
         question_wise_evaluation = EXCLUDED.question_wise_evaluation,
         feedback_hindi = EXCLUDED.feedback_hindi,
         ai_provider_mode = EXCLUDED.ai_provider_mode
       RETURNING *`,
      [
        session.id,
        studentId,
        reportData.overall_score,
        reportData.technical_knowledge_score,
        reportData.answer_relevance_score,
        reportData.answer_completeness_score,
        reportData.communication_clarity_score,
        reportData.problem_solving_score,
        JSON.stringify(reportData.strong_areas || []),
        JSON.stringify(reportData.weak_areas || []),
        JSON.stringify(reportData.incorrect_questions || []),
        JSON.stringify(reportData.recommended_topics || []),
        JSON.stringify(reportData.preparation_suggestions || []),
        JSON.stringify(reportData.question_wise_evaluation || []),
        reportData.feedback_hindi || null,
        reportData.ai_provider_mode || session.ai_provider_mode,
      ]
    );

    const updatedSessionRes = await client.query(
      `UPDATE interview_sessions
       SET status = 'completed', ended_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING id, target_role, company_name, interview_type, difficulty, duration_minutes, mode,
                 interview_language, hindi_assistance_mode, interview_style, company_scenario, voice_preference,
                 status, started_at, ended_at`,
      [session.id]
    );

    await client.query('COMMIT');

    return successResponse(res, {
      report: savedRepRes.rows[0],
      session: updatedSessionRes.rows[0],
    }, 'Interview completed and performance report generated.');
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Interview completeInterview Error:', error.message);
    return errorResponse(
      res,
      error.isAIServiceUnavailable ? error.message : 'Failed to complete interview and generate report.',
      error.isAIServiceUnavailable ? 503 : 500
    );
  } finally {
    if (client) client.release();
  }
};

// GET /api/interviews/history
exports.getHistory = async (req, res) => {
  try {
    const studentId = req.user.studentProfileId;
    const histRes = await db.query(
      `SELECT s.id, s.target_role, s.company_name, s.interview_type, s.difficulty,
              s.duration_minutes, s.mode, s.interview_style, s.company_scenario, s.interview_language,
              s.status, s.ai_provider_mode, s.total_questions, s.answered_questions, s.started_at, s.ended_at,
              r.overall_score, r.technical_knowledge_score, r.communication_clarity_score, r.problem_solving_score
       FROM interview_sessions s
       LEFT JOIN interview_reports r ON r.session_id = s.id
       WHERE s.student_id = $1
       ORDER BY s.started_at DESC`,
      [studentId]
    );

    return successResponse(res, { history: histRes.rows });
  } catch (error) {
    console.error('Interview getHistory Error:', error.message);
    return errorResponse(res, 'Failed to fetch interview history.', 500);
  }
};

// GET /api/interviews/:id/report
exports.getReport = async (req, res) => {
  try {
    const studentId = req.user.studentProfileId;
    const { id } = req.params;

    const sRes = await db.query(
      `SELECT id, student_id, target_role, company_name, interview_type, difficulty,
              duration_minutes, mode, interview_language, hindi_assistance_mode,
              interview_style, company_scenario, voice_preference, status, ai_provider_mode,
              total_questions, answered_questions, started_at, ended_at
       FROM interview_sessions
       WHERE id = $1`,
      [id]
    );

    if (sRes.rows.length === 0) {
      return errorResponse(res, 'Interview session not found.', 404);
    }
    const session = sRes.rows[0];
    if (session.student_id !== studentId) {
      return errorResponse(res, 'Access denied to this interview report.', 403);
    }

    const rRes = await db.query('SELECT * FROM interview_reports WHERE session_id = $1', [id]);
    if (rRes.rows.length === 0) {
      return errorResponse(res, 'Report not yet generated. Please complete the interview first.', 404);
    }

    const answersRes = await db.query(
      `SELECT sq.turn_order, sq.question_text, sq.category, sq.topic, sq.difficulty, sq.is_follow_up,
              ia.answer_text, ia.input_mode, ia.score, ia.technical_correctness, ia.relevance_score,
              ia.completeness_score, ia.clarity_score, ia.problem_solving_score, ia.communication_score,
              ia.evaluation_data
       FROM interview_session_questions sq
       JOIN interview_answers ia ON ia.session_question_id = sq.id
       WHERE sq.session_id = $1
       ORDER BY sq.turn_order ASC`,
      [id]
    );

    return successResponse(res, {
      session,
      report: rRes.rows[0],
      answers: answersRes.rows,
    });
  } catch (error) {
    console.error('Interview getReport Error:', error.message);
    return errorResponse(res, 'Failed to fetch interview report.', 500);
  }
};

// POST /api/interviews/explain-word
exports.explainWord = async (req, res) => {
  try {
    const { word, question_context = '', topic = 'Software Engineering', assistance_mode = 'English + Hindi Explanation' } = req.body || {};

    if (!word || typeof word !== 'string' || !word.trim()) {
      return errorResponse(res, 'Please provide a word or phrase to explain.', 400);
    }

    const explanation = await aiService.explainInterviewWord({
      word: word.trim(),
      question_context: String(question_context || ''),
      topic: String(topic || 'Software Engineering'),
      assistance_mode: String(assistance_mode || 'English + Hindi Explanation'),
    });

    return successResponse(res, { explanation }, 'Word explanation generated.');
  } catch (error) {
    console.error('Interview explainWord Error:', error.message);
    return errorResponse(
      res,
      error.isAIServiceUnavailable ? error.message : 'Failed to explain word.',
      error.isAIServiceUnavailable ? 503 : 500
    );
  }
};

// POST /api/interviews/:id/hint
exports.requestHint = async (req, res) => {
  try {
    const studentId = req.user.studentProfileId;
    const { id } = req.params;
    const { session_question_id } = req.body || {};

    const sRes = await db.query('SELECT * FROM interview_sessions WHERE id = $1', [id]);
    if (sRes.rows.length === 0) {
      return errorResponse(res, 'Interview session not found.', 404);
    }
    const session = sRes.rows[0];
    if (session.student_id !== studentId) {
      return errorResponse(res, 'Access denied to this interview session.', 403);
    }

    const qRes = session_question_id
      ? await db.query('SELECT * FROM interview_session_questions WHERE id = $1 AND session_id = $2', [session_question_id, id])
      : await db.query(
          `SELECT sq.* FROM interview_session_questions sq
           LEFT JOIN interview_answers ia ON ia.session_question_id = sq.id
           WHERE sq.session_id = $1 AND ia.id IS NULL
           ORDER BY sq.turn_order ASC LIMIT 1`,
          [id]
        );

    if (qRes.rows.length === 0) {
      return errorResponse(res, 'Active interview question not found.', 404);
    }
    const q = qRes.rows[0];

    const hint = await aiService.getInterviewHint({
      question_text: q.question_text,
      topic: q.topic || 'General',
      category: q.category || 'Technical',
      key_points: Array.isArray(q.key_points) ? q.key_points : [],
      hindi_assistance_mode: session.hindi_assistance_mode || 'English + Hindi Explanation',
    });

    return successResponse(res, { hint }, 'Hint generated.');
  } catch (error) {
    console.error('Interview requestHint Error:', error.message);
    return errorResponse(
      res,
      error.isAIServiceUnavailable ? error.message : 'Failed to generate hint.',
      error.isAIServiceUnavailable ? 503 : 500
    );
  }
};
