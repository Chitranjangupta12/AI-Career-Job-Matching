import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { interviewAPI } from '../../services/api';
import {
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Search,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Send,
  Lightbulb,
  BookOpen,
  Languages,
} from 'lucide-react';
import SkillBadge from '../../components/SkillBadge';
import LoadingSpinner from '../../components/LoadingSpinner';
import WordAssistModal from '../../components/WordAssistModal';

const ROLES = [
  'All',
  'Full Stack Developer',
  'Frontend Developer',
  'Backend Developer',
  'Java Developer',
  'Python Developer',
  'Data Analyst',
  'Machine Learning Engineer',
  'Software Engineer',
];

const PREP_TRACKS = ['All', 'Technical', 'HR', 'Aptitude', 'Coding', 'Company-Specific'];

const CATEGORIES = [
  'All',
  'Technical',
  'Programming & Coding',
  'Database & SQL',
  'Data Structures & Algorithms',
  'HR & Behavioral',
  'Project-Based',
  'Scenario-Based',
  'Aptitude & Reasoning',
];

const DIFFICULTIES = ['All', 'Beginner', 'Intermediate', 'Advanced'];

const InterviewPractice = () => {
  const [searchParams] = useSearchParams();
  const [role, setRole] = useState(searchParams.get('role') || 'All');
  const [prepTrack, setPrepTrack] = useState(searchParams.get('track') || 'All');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [difficulty, setDifficulty] = useState('All');
  const [search, setSearch] = useState(searchParams.get('topic') || '');
  const [personalized, setPersonalized] = useState(searchParams.get('personalized') === 'true');

  const [assistanceMode, setAssistanceMode] = useState('English + Hindi Explanation');
  const [wordModalOpen, setWordModalOpen] = useState(false);
  const [wordModalState, setWordModalState] = useState({ word: '', context: '', topic: '' });

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [expandedId, setExpandedId] = useState(null);
  const [showSolutionId, setShowSolutionId] = useState(null);
  const [practiceAnswers, setPracticeAnswers] = useState({});
  const [practiceResults, setPracticeResults] = useState({});
  const [evaluatingId, setEvaluatingId] = useState(null);
  const [evalError, setEvalError] = useState({});

  const fetchQuestions = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await interviewAPI.getQuestions({
        role,
        prep_track: prepTrack,
        category,
        difficulty,
        search: search.trim() || undefined,
        personalized: personalized ? 'true' : 'false',
      });
      setQuestions(res.data.data.questions || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load interview questions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuestions();
  }, [role, prepTrack, category, difficulty, personalized]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchQuestions();
  };

  const openWordAssistForQuestion = (question) => {
    const selected = typeof window !== 'undefined' ? window.getSelection()?.toString()?.trim() : '';
    setWordModalState({
      word: selected && selected.length <= 45 ? selected : '',
      context: question?.question_text || '',
      topic: question?.topic || '',
    });
    setWordModalOpen(true);
  };

  const handleEvaluatePractice = async (questionId) => {
    const answerText = (practiceAnswers[questionId] || '').trim();
    if (!answerText) {
      setEvalError((prev) => ({ ...prev, [questionId]: 'Please write your answer before submitting for evaluation.' }));
      return;
    }

    setEvaluatingId(questionId);
    setEvalError((prev) => ({ ...prev, [questionId]: '' }));
    try {
      const res = await interviewAPI.practiceQuestion(questionId, {
        answer_text: answerText,
        hindi_assistance_mode: assistanceMode,
      });
      setPracticeResults((prev) => ({ ...prev, [questionId]: res.data.data.evaluation }));
    } catch (err) {
      setEvalError((prev) => ({
        ...prev,
        [questionId]: err.response?.data?.message || 'Failed to evaluate answer.',
      }));
    } finally {
      setEvaluatingId(null);
    }
  };

  return (
    <div className="page-wrapper">
      <div style={{ marginBottom: '1.5rem' }}>
        <Link to="/student/interview-prep" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#4f46e5', fontWeight: 600, fontSize: '0.88rem', marginBottom: '0.5rem' }}>
          <ChevronLeft size={16} />
          <span>Back to Interview Preparation Center</span>
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#0f172a' }}>Role-Based Question Practice</h1>
            <p style={{ color: '#64748b' }}>
              Practice categorized interview questions individually with instant AI evaluation, key concepts, and Hindi word explanations.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#fff7ed', padding: '0.35rem 0.65rem', borderRadius: '8px', border: '1px solid #fed7aa' }}>
              <Languages size={15} color="#ea580c" />
              <select
                className="form-select"
                style={{ width: 'auto', border: 'none', background: 'transparent', padding: '0.15rem 0.25rem', fontSize: '0.82rem', fontWeight: 600, color: '#9a3412' }}
                value={assistanceMode}
                onChange={(e) => setAssistanceMode(e.target.value)}
                title="Hindi Assistance Mode"
              >
                <option value="English Only">English Only</option>
                <option value="English + Hindi Explanation">English + Hindi Help</option>
                <option value="Hindi Explanation with English Technical Terms">Hindi + English Tech Terms</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setPersonalized(!personalized)}
              className={`btn ${personalized ? 'btn-primary' : 'btn-outline'}`}
            >
              <Sparkles size={16} />
              <span>{personalized ? 'Personalized Mode: ON' : 'Personalize by My Skills'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Prep Track Pills */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        {PREP_TRACKS.map((track) => (
          <button
            key={track}
            type="button"
            onClick={() => setPrepTrack(track)}
            className={`btn btn-sm ${prepTrack === track ? 'btn-primary' : 'btn-secondary'}`}
          >
            {track}
          </button>
        ))}
      </div>

      {/* Filters Card */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <form onSubmit={handleSearchSubmit} className="grid-4" style={{ alignItems: 'end' }}>
          <div>
            <label className="form-label">Job Role</label>
            <select className="form-select" value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Question Category</label>
            <select className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Difficulty</label>
            <select className="form-select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Topic / Keyword</label>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. SQL, React, JWT"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm" title="Search">
                <Search size={16} />
              </button>
            </div>
          </div>
        </form>
      </div>

      {error && (
        <div style={{ padding: '1rem', borderRadius: '8px', background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', marginBottom: '1.5rem' }}>
          {error}
        </div>
      )}

      {loading ? (
        <LoadingSpinner text="Loading interview questions..." />
      ) : questions.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
          <h3>No matching questions found</h3>
          <p style={{ fontSize: '0.9rem', marginTop: '0.4rem' }}>Try clearing one of your filters or switching to All Tracks.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ fontSize: '0.88rem', color: '#64748b', fontWeight: 600 }}>
            Showing {questions.length} questions
          </div>

          {questions.map((q) => {
            const isExpanded = expandedId === q.id;
            const showSolution = showSolutionId === q.id;
            const evalRes = practiceResults[q.id];

            return (
              <div key={q.id} className="card">
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', cursor: 'pointer' }}
                  onClick={() => setExpandedId(isExpanded ? null : q.id)}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.6rem' }}>
                      <span className="badge badge-primary">{q.role}</span>
                      <span className="badge badge-secondary">{q.category}</span>
                      <span className={`badge ${q.difficulty === 'Beginner' ? 'badge-success' : q.difficulty === 'Intermediate' ? 'badge-warning' : 'badge-danger'}`}>
                        {q.difficulty}
                      </span>
                      <span className="badge badge-secondary">{q.topic}</span>
                      {q.company_tag && <span className="badge badge-primary">{q.company_tag}</span>}
                      {q.personalization_reason && (
                        <span className="badge badge-success">
                          <Sparkles size={12} /> {q.personalization_reason}
                        </span>
                      )}
                    </div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.45 }}>
                      {q.question_text}
                    </h3>
                  </div>

                  <button type="button" className="btn btn-secondary btn-sm">
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                </div>

                {isExpanded && (
                  <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid #e2e8f0' }}>
                    {/* Practice Answer Form */}
                    <div className="form-group">
                      <label className="form-label">Write Your Practice Answer</label>
                      <textarea
                        className="form-textarea"
                        style={{ minHeight: '110px' }}
                        placeholder="Type your response here to get instant AI evaluation and feedback..."
                        value={practiceAnswers[q.id] || ''}
                        onChange={(e) => setPracticeAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      />
                    </div>

                    {evalError[q.id] && (
                      <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#fef2f2', color: '#991b1b', fontSize: '0.86rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <AlertCircle size={16} />
                        <span>{evalError[q.id]}</span>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                      <button
                        type="button"
                        onClick={() => handleEvaluatePractice(q.id)}
                        className="btn btn-primary btn-sm"
                        disabled={evaluatingId === q.id}
                      >
                        <Send size={14} />
                        <span>{evaluatingId === q.id ? 'Evaluating Answer...' : 'Evaluate My Answer'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowSolutionId(showSolution ? null : q.id)}
                        className="btn btn-outline btn-sm"
                      >
                        <BookOpen size={14} />
                        <span>{showSolution ? 'Hide Expected Answer & Guide' : 'Show Expected Answer & Key Points'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openWordAssistForQuestion(q)}
                        className="btn btn-sm"
                        style={{ background: '#ea580c', color: 'white', border: 'none' }}
                      >
                        <Languages size={14} />
                        <span>Understand in Hindi / Explain Word</span>
                      </button>
                    </div>

                    {/* Evaluation Feedback Box */}
                    {evalRes && (
                      <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '1.15rem', marginBottom: '1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                          <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a' }}>
                            Evaluation Score: {evalRes.score} / 10
                          </div>
                          <span className="badge badge-secondary" style={{ fontSize: '0.75rem' }}>
                            Mode: {evalRes.evaluation_mode}
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.5rem', marginBottom: '0.85rem', fontSize: '0.82rem' }}>
                          <div>Correctness: <strong>{evalRes.technical_correctness}/10</strong></div>
                          <div>Relevance: <strong>{evalRes.relevance_score}/10</strong></div>
                          <div>Completeness: <strong>{evalRes.completeness_score}/10</strong></div>
                          <div>Clarity: <strong>{evalRes.clarity_score}/10</strong></div>
                          <div>Problem Solving: <strong>{evalRes.problem_solving_score}/10</strong></div>
                          <div>Communication: <strong>{evalRes.communication_score}/10</strong></div>
                        </div>

                        {evalRes.positive_points?.length > 0 && (
                          <div style={{ marginBottom: '0.6rem', fontSize: '0.86rem', color: '#065f46' }}>
                            <strong>Strengths:</strong> {evalRes.positive_points.join(' ')}
                          </div>
                        )}
                        {evalRes.missing_concepts?.length > 0 && (
                          <div style={{ marginBottom: '0.6rem', fontSize: '0.86rem', color: '#b45309' }}>
                            <strong>Missing Concepts:</strong> {evalRes.missing_concepts.join(', ')}
                          </div>
                        )}
                        {evalRes.mistakes?.length > 0 && (
                          <div style={{ marginBottom: '0.6rem', fontSize: '0.86rem', color: '#991b1b' }}>
                            <strong>Areas to Fix:</strong> {evalRes.mistakes.join(' ')}
                          </div>
                        )}
                        {evalRes.tips?.length > 0 && (
                          <div style={{ fontSize: '0.85rem', color: '#334155', marginBottom: assistanceMode !== 'English Only' && evalRes.hindi_feedback ? '0.6rem' : 0 }}>
                            <strong>Tips:</strong> {evalRes.tips.join(' ')}
                          </div>
                        )}
                        {assistanceMode !== 'English Only' && evalRes.hindi_feedback && (
                          <div style={{ padding: '0.7rem', borderRadius: '8px', background: '#fff7ed', border: '1px solid #fed7aa', fontSize: '0.85rem', color: '#7c2d12' }}>
                            <strong>Hindi Feedback:</strong> {evalRes.hindi_feedback}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Reference Answer & Key Points */}
                    {showSolution && (
                      <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '10px', padding: '1.15rem' }}>
                        <div style={{ fontWeight: 700, color: '#3730a3', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Lightbulb size={16} />
                          <span>Expected Answer</span>
                        </div>
                        <p style={{ fontSize: '0.9rem', color: '#1e1b4b', lineHeight: 1.6, marginBottom: '0.85rem' }}>
                          {q.expected_answer}
                        </p>

                        {q.key_points?.length > 0 && (
                          <div style={{ marginBottom: '0.85rem' }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#3730a3', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                              Key Points Expected
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                              {q.key_points.map((kp, idx) => (
                                <SkillBadge key={idx} name={kp} type="strong" />
                              ))}
                            </div>
                          </div>
                        )}

                        {q.explanation && (
                          <div style={{ fontSize: '0.85rem', color: '#334155', marginBottom: '0.75rem' }}>
                            <strong>Why Interviewers Ask This:</strong> {q.explanation}
                          </div>
                        )}

                        {q.follow_up_questions?.length > 0 && (
                          <div>
                            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#3730a3', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
                              Suggested Follow-Up Questions
                            </div>
                            <ul style={{ paddingLeft: '1.25rem', fontSize: '0.86rem', color: '#1e293b' }}>
                              {q.follow_up_questions.map((fq, idx) => (
                                <li key={idx} style={{ marginBottom: '0.2rem' }}>{fq}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <WordAssistModal
        isOpen={wordModalOpen}
        onClose={() => setWordModalOpen(false)}
        initialWord={wordModalState.word}
        questionContext={wordModalState.context}
        topic={wordModalState.topic}
        assistanceMode={assistanceMode}
      />
    </div>
  );
};

export default InterviewPractice;

