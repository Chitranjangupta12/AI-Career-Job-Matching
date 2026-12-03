import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { interviewAPI } from '../../services/api';
import {
  ChevronLeft,
  Award,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  BookOpen,
  Play,
  TrendingUp,
  Volume2,
  Languages,
  ShieldCheck,
} from 'lucide-react';
import SkillBadge from '../../components/SkillBadge';
import LoadingSpinner from '../../components/LoadingSpinner';
import { getAvailableVoices, selectHindiVoice, speakUtterance, stopSpeech } from '../../utils/voiceEngine';

const ScoreRing = ({ label, value, color }) => {
  const pct = Math.min(100, Math.max(0, parseFloat(value || 0)));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  return (
    <div className="card" style={{ textAlign: 'center', padding: '1.15rem' }}>
      <svg width="92" height="92" viewBox="0 0 96 96" style={{ margin: '0 auto' }}>
        <circle cx="48" cy="48" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="8" />
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          transform="rotate(-90 48 48)"
        />
        <text x="48" y="53" textAnchor="middle" fontSize="16" fontWeight="800" fill="#0f172a">
          {pct}/100
        </text>
      </svg>
      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#334155', marginTop: '0.45rem' }}>{label}</div>
    </div>
  );
};

const InterviewReport = () => {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [voices, setVoices] = useState([]);

  useEffect(() => {
    const syncVoices = () => setVoices(getAvailableVoices());
    syncVoices();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.addEventListener('voiceschanged', syncVoices);
    }

    const fetchReport = async () => {
      try {
        const res = await interviewAPI.getReport(id);
        setData(res.data.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load interview performance report.');
      } finally {
        setLoading(false);
      }
    };
    fetchReport();

    return () => {
      stopSpeech();
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.removeEventListener('voiceschanged', syncVoices);
      }
    };
  }, [id]);

  if (loading) return <LoadingSpinner fullPage text="Loading your AI Interview Performance Report..." />;

  if (error || !data) {
    return (
      <div className="page-wrapper">
        <div className="card">
          <h3>{error || 'Report unavailable'}</h3>
          <Link to="/student/interview-prep/history" className="btn btn-primary btn-sm" style={{ marginTop: '1rem' }}>
            Back to Interview History
          </Link>
        </div>
      </div>
    );
  }

  const { session, report, answers } = data;
  const strongAreas = report.strong_areas || [];
  const weakAreas = report.weak_areas || [];
  const incorrectQuestions = report.incorrect_questions || [];
  const recommendedTopics = report.recommended_topics || [];
  const suggestions = report.preparation_suggestions || [];
  const questionWise = report.question_wise_evaluation?.length ? report.question_wise_evaluation : answers || [];

  const handleListenHindiReport = () => {
    if (!report.feedback_hindi) return;
    const hindiVoice = selectHindiVoice(voices);
    stopSpeech();
    speakUtterance(report.feedback_hindi, {
      voice: hindiVoice.voice,
      lang: hindiVoice.voice?.lang || 'hi-IN',
      rate: 0.96,
    });
  };

  return (
    <div className="page-wrapper">
      <div style={{ marginBottom: '1.5rem' }}>
        <Link to="/student/interview-prep/history" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#4f46e5', fontWeight: 600, fontSize: '0.88rem', marginBottom: '0.5rem' }}>
          <ChevronLeft size={16} />
          <span>Back to Interview History</span>
        </Link>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#0f172a' }}>
              Interview Performance Report
            </h1>
            <p style={{ color: '#64748b', marginTop: '0.25rem' }}>
              {session.target_role} • {session.interview_type} • {session.difficulty}
              {session.interview_language ? ` • ${session.interview_language}` : ''}
              {session.interview_style ? ` • ${session.interview_style}` : ''}
              {session.company_scenario && session.company_scenario !== 'General' ? ` • ${session.company_scenario} (Simulated Practice)` : ''}
              {' '}• {new Date(session.started_at).toLocaleDateString()}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="badge badge-secondary">Engine: {report.ai_provider_mode}</span>
            <Link to="/student/interview-prep/mock-setup" className="btn btn-primary btn-sm">
              <Play size={14} />
              <span>Retake Mock Interview</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Transparent Evaluation Basis Note */}
      <div style={{ padding: '0.75rem 1rem', borderRadius: '8px', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#334155', fontSize: '0.83rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <ShieldCheck size={16} color="#4f46e5" style={{ flexShrink: 0 }} />
        <span>
          Scores measure observable answer quality (concept accuracy, direct relevance, completeness, logical structure, and written/transcript clarity). No unverified personality or emotion inference is used.
        </span>
      </div>

      {/* 6 Visual Score Gauges (/100) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '1rem', marginBottom: '1.75rem' }}>
        <ScoreRing label="Overall Score" value={report.overall_score} color="#4f46e5" />
        <ScoreRing label="Technical Knowledge" value={report.technical_knowledge_score} color="#0ea5e9" />
        <ScoreRing label="Answer Relevance" value={report.answer_relevance_score ?? report.technical_knowledge_score} color="#f59e0b" />
        <ScoreRing label="Answer Completeness" value={report.answer_completeness_score ?? report.overall_score} color="#ec4899" />
        <ScoreRing label="Communication Clarity" value={report.communication_clarity_score} color="#10b981" />
        <ScoreRing label="Problem-Solving Ability" value={report.problem_solving_score} color="#8b5cf6" />
      </div>

      {/* Bilingual Hindi Feedback Summary Card */}
      {report.feedback_hindi && (
        <div className="card" style={{ marginBottom: '1.75rem', background: '#fff7ed', border: '1px solid #fed7aa' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#9a3412', margin: 0 }}>
              <Languages size={18} color="#ea580c" />
              <span>Hindi Summary &amp; Improvement Guidance</span>
            </h2>
            {typeof window !== 'undefined' && window.speechSynthesis && (
              <button
                type="button"
                onClick={handleListenHindiReport}
                className="btn btn-outline btn-sm"
                style={{ borderColor: '#fb923c', color: '#9a3412', background: 'white' }}
              >
                <Volume2 size={14} />
                <span>Listen in Hindi</span>
              </button>
            )}
          </div>
          <p style={{ fontSize: '0.94rem', color: '#7c2d12', lineHeight: 1.65 }}>
            {report.feedback_hindi}
          </p>
        </div>
      )}

      {/* Strong vs Weak Areas & Recommendations */}
      <div className="grid-2" style={{ marginBottom: '2rem' }}>
        <div className="card">
          <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '1rem' }}>
            <CheckCircle2 size={18} color="#10b981" />
            <span>Strong Areas & Weak Areas</span>
          </h2>

          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#065f46', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
              Strong Areas
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {strongAreas.length > 0 ? strongAreas.map((a, idx) => (
                <SkillBadge key={idx} name={a} type="strong" />
              )) : (
                <span style={{ fontSize: '0.86rem', color: '#64748b' }}>No topics scored 70%+ yet — keep practicing!</span>
              )}
            </div>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#991b1b', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
              Weak Areas Needing Focus
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {weakAreas.length > 0 ? weakAreas.map((a, idx) => (
                <SkillBadge key={idx} name={a} type="missing" />
              )) : (
                <span style={{ fontSize: '0.86rem', color: '#065f46' }}>No critical weak areas flagged in this session!</span>
              )}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#4f46e5', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
              Recommended Topics to Practice Next
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {recommendedTopics.map((topic, idx) => (
                <Link key={idx} to={`/student/interview-prep/practice?topic=${encodeURIComponent(topic)}`}>
                  <SkillBadge name={`${topic} -> Practice`} type="moderate" />
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '1rem' }}>
            <Sparkles size={18} color="#4f46e5" />
            <span>Personalized Preparation Suggestions</span>
          </h2>
          <ul style={{ paddingLeft: '1.25rem', color: '#334155', fontSize: '0.92rem', lineHeight: 1.65 }}>
            {suggestions.map((s, idx) => (
              <li key={idx} style={{ marginBottom: '0.5rem' }}>{s}</li>
            ))}
          </ul>

          {incorrectQuestions.length > 0 && (
            <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#b91c1c', textTransform: 'uppercase', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AlertTriangle size={14} />
                <span>Questions Answered Incorrectly / Low Score ({incorrectQuestions.length})</span>
              </div>
              {incorrectQuestions.map((iq, idx) => (
                <div key={idx} style={{ padding: '0.75rem', background: '#fef2f2', borderRadius: '8px', border: '1px solid #fecaca', marginBottom: '0.5rem', fontSize: '0.84rem' }}>
                  <div style={{ fontWeight: 700, color: '#7f1d1d' }}>Q{iq.turn_order}: {iq.question_text} ({iq.score}/10)</div>
                  {iq.missing_concepts?.length > 0 && (
                    <div style={{ color: '#991b1b', marginTop: '0.25rem' }}>
                      Missing: {iq.missing_concepts.join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Question-Wise Detailed Evaluation */}
      <div className="card">
        <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '1.25rem' }}>
          <BookOpen size={18} color="#0ea5e9" />
          <span>Question-by-Question Evaluation ({questionWise.length} Turns)</span>
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {questionWise.map((q, idx) => {
            const evalInfo = q.evaluation_data || q;
            return (
              <div key={idx} style={{ padding: '1.15rem', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span className="badge badge-primary">Q{q.turn_order}</span>
                    <span className="badge badge-secondary">{q.category}</span>
                    <span className="badge badge-secondary">{q.topic}</span>
                    {q.is_follow_up && <span className="badge badge-warning">Follow-Up</span>}
                  </div>
                  <span className={`match-pill ${parseFloat(q.score) >= 7 ? 'match-high' : parseFloat(q.score) >= 5 ? 'match-mid' : 'match-low'}`}>
                    {q.score} / 10
                  </span>
                </div>

                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem' }}>{q.question_text}</h3>
                <div style={{ fontSize: '0.88rem', color: '#334155', marginBottom: '0.65rem', background: 'white', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  <strong>Your Answer:</strong> {q.answer_text}
                </div>

                {evalInfo.positive_points?.length > 0 && (
                  <div style={{ fontSize: '0.85rem', color: '#065f46', marginBottom: '0.35rem' }}>
                    <strong>Strengths:</strong> {evalInfo.positive_points.join(' ')}
                  </div>
                )}
                {evalInfo.missing_concepts?.length > 0 && (
                  <div style={{ fontSize: '0.85rem', color: '#b45309', marginBottom: '0.35rem' }}>
                    <strong>Missing Concepts:</strong> {evalInfo.missing_concepts.join(', ')}
                  </div>
                )}
                {evalInfo.suggested_improved_answer && (
                  <div style={{ fontSize: '0.85rem', color: '#1e1b4b', marginTop: '0.4rem', background: '#eef2ff', padding: '0.65rem 0.85rem', borderRadius: '6px' }}>
                    <strong>Suggested Improved Answer:</strong> {evalInfo.suggested_improved_answer}
                  </div>
                )}
                {evalInfo.hindi_feedback && (
                  <div style={{ fontSize: '0.84rem', color: '#7c2d12', marginTop: '0.4rem', background: '#fff7ed', padding: '0.65rem 0.85rem', borderRadius: '6px', border: '1px solid #fed7aa' }}>
                    <strong>Hindi Feedback:</strong> {evalInfo.hindi_feedback}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default InterviewReport;
