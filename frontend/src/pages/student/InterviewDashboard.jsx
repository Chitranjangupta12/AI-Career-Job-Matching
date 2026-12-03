import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { interviewAPI } from '../../services/api';
import {
  Mic,
  Code,
  Users,
  Brain,
  Building,
  FileBarChart,
  Compass,
  Sparkles,
  Play,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Clock,
  Award,
  TrendingUp,
} from 'lucide-react';
import SkillBadge from '../../components/SkillBadge';
import LoadingSpinner from '../../components/LoadingSpinner';

const InterviewDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const res = await interviewAPI.getDashboard();
        setData(res.data.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load interview preparation dashboard.');
      } finally {
        setLoading(false);
      }
    };

    fetchDashboard();
  }, []);

  if (loading) return <LoadingSpinner fullPage text="Loading your AI Interview Preparation Hub..." />;

  const stats = data?.stats || {};
  const aiStatus = data?.ai_status || {};
  const personalization = data?.personalization || {};
  const recentSessions = data?.recent_sessions || [];
  const roadmap = data?.roadmap || {};

  const prepTracks = [
    {
      title: 'Technical Interview Prep',
      desc: 'Role-specific system design, REST APIs, backend/frontend internals, and database architecture.',
      icon: <Brain size={22} />,
      color: '#4f46e5',
      bg: '#eef2ff',
      link: '/student/interview-prep/practice?track=Technical',
    },
    {
      title: 'HR & Behavioral Prep',
      desc: 'Master STAR framework answers for teamwork, conflict resolution, ownership, and leadership.',
      icon: <Users size={22} />,
      color: '#0ea5e9',
      bg: '#eff6ff',
      link: '/student/interview-prep/practice?track=HR',
    },
    {
      title: 'Aptitude Interview Prep',
      desc: 'Quantitative reasoning, probability, system throughput estimation, and logical puzzles.',
      icon: <TrendingUp size={22} />,
      color: '#10b981',
      bg: '#ecfdf5',
      link: '/student/interview-prep/practice?track=Aptitude',
    },
    {
      title: 'Coding & DSA Prep',
      desc: 'Data structures, algorithms, JavaScript/Python/Java implementation & complexity analysis.',
      icon: <Code size={22} />,
      color: '#8b5cf6',
      bg: '#f5f3ff',
      link: '/student/interview-prep/practice?track=Coding',
    },
    {
      title: 'Company-Specific Prep',
      desc: 'Targeted preparation styled for Google, Amazon, Microsoft, TCS/Infosys, and product teams.',
      icon: <Building size={22} />,
      color: '#d97706',
      bg: '#fffbeb',
      link: '/student/interview-prep/practice?track=Company-Specific',
    },
    {
      title: 'AI Mock Interview',
      desc: 'Interactive text & voice interviewer with adaptive follow-up questions and live timer.',
      icon: <Mic size={22} />,
      color: '#db2777',
      bg: '#fdf2f8',
      link: '/student/interview-prep/mock-setup',
    },
  ];

  return (
    <div className="page-wrapper">
      {/* Hero Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
          borderRadius: '16px',
          color: 'white',
          padding: '2.25rem',
          marginBottom: '1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1.5rem',
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: 'rgba(255,255,255,0.12)',
              padding: '0.3rem 0.85rem',
              borderRadius: '9999px',
              fontSize: '0.8rem',
              color: '#c7d2fe',
              marginBottom: '0.75rem',
            }}
          >
            <Sparkles size={14} />
            <span>AI Interview Coach & Mock Interviewer</span>
          </div>
          <h1 style={{ fontSize: '1.9rem', fontWeight: 800 }}>Interview Preparation Center</h1>
          <p style={{ color: '#cbd5e1', fontSize: '0.95rem', marginTop: '0.35rem', maxWidth: '640px' }}>
            Practice role-based questions, run realistic text or voice AI mock interviews, and track your performance across skills and job requirements.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link to="/student/interview-prep/mock-setup" className="btn btn-primary" style={{ background: '#4f46e5' }}>
            <Play size={16} />
            <span>Start AI Mock Interview</span>
          </Link>
          <Link
            to="/student/interview-prep/history"
            className="btn btn-secondary"
            style={{ background: 'rgba(255,255,255,0.14)', color: 'white', borderColor: 'transparent' }}
          >
            <FileBarChart size={16} />
            <span>Reports & History</span>
          </Link>
        </div>
      </div>

      {/* Honest AI Provider Status Banner */}
      <div
        style={{
          padding: '0.85rem 1.25rem',
          borderRadius: '10px',
          marginBottom: '1.5rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.65rem',
          fontSize: '0.88rem',
          background:
            aiStatus.mode === 'ai_service_unavailable'
              ? '#fef2f2'
              : aiStatus.llm_configured
              ? '#ecfdf5'
              : '#eff6ff',
          color:
            aiStatus.mode === 'ai_service_unavailable'
              ? '#991b1b'
              : aiStatus.llm_configured
              ? '#065f46'
              : '#1e40af',
          border: `1px solid ${
            aiStatus.mode === 'ai_service_unavailable'
              ? '#fecaca'
              : aiStatus.llm_configured
              ? '#a7f3d0'
              : '#bfdbfe'
          }`,
        }}
      >
        {aiStatus.mode === 'ai_service_unavailable' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
        <span>
          <strong>AI Engine Status:</strong> {aiStatus.notice || 'Python AI evaluation engine ready.'}
        </span>
      </div>

      {error && (
        <div
          style={{
            padding: '1rem',
            borderRadius: '8px',
            marginBottom: '1.5rem',
            background: '#fef2f2',
            color: '#991b1b',
            border: '1px solid #fecaca',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid-4" style={{ marginBottom: '2rem' }}>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}>
            <Mic size={22} />
          </div>
          <div>
            <div className="stat-val">{stats.completed_interviews || 0}</div>
            <div className="stat-label">Mock Interviews Completed</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#ecfdf5', color: '#10b981' }}>
            <Award size={22} />
          </div>
          <div>
            <div className="stat-val">{stats.average_score !== null && stats.average_score !== undefined ? `${stats.average_score}%` : '--'}</div>
            <div className="stat-label">Average Interview Score</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#eff6ff', color: '#0ea5e9' }}>
            <TrendingUp size={22} />
          </div>
          <div>
            <div className="stat-val">{stats.best_score !== null && stats.best_score !== undefined ? `${stats.best_score}%` : '--'}</div>
            <div className="stat-label">Personal Best Score</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#f5f3ff', color: '#8b5cf6' }}>
            <Code size={22} />
          </div>
          <div>
            <div className="stat-val">{stats.questions_practiced || 0}</div>
            <div className="stat-label">Practice Answers Evaluated</div>
          </div>
        </div>
      </div>

      {/* 6 Prep Tracks Grid */}
      <div style={{ marginBottom: '2rem' }}>
        <div className="card-header" style={{ marginBottom: '1rem' }}>
          <div>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#0f172a' }}>Preparation Tracks & Mock Simulator</h2>
            <p style={{ color: '#64748b', fontSize: '0.9rem' }}>
              Select a specialized track to practice curated questions or launch an interactive mock interview.
            </p>
          </div>
        </div>

        <div className="grid-3">
          {prepTracks.map((track) => (
            <Link key={track.title} to={track.link} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '10px',
                    background: track.bg,
                    color: track.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '1rem',
                  }}
                >
                  {track.icon}
                </div>
                <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.4rem' }}>
                  {track.title}
                </h3>
                <p style={{ fontSize: '0.88rem', color: '#64748b', lineHeight: 1.5 }}>{track.desc}</p>
              </div>
              <div style={{ marginTop: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.35rem', color: track.color, fontWeight: 600, fontSize: '0.88rem' }}>
                <span>Open Module</span>
                <ArrowRight size={15} />
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Bottom 2-Column Section: Personalized Roadmap + Recent Performance Reports */}
      <div className="grid-2">
        {/* Personalized Interview Roadmap */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Personalized Interview Roadmap</h2>
              <p style={{ fontSize: '0.82rem', color: '#64748b' }}>
                Tailored from your resume skills, job gaps, and interview history
              </p>
            </div>
            <span className="badge badge-primary">{roadmap.target_role || personalization.target_role_suggestion}</span>
          </div>

          <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1rem', fontSize: '0.86rem' }}>
            <div><strong>Readiness:</strong> {roadmap.readiness_level || 'Assessment Pending'}</div>
            {personalization.weak_topics?.length > 0 && (
              <div style={{ marginTop: '0.4rem', color: '#b91c1c' }}>
                <strong>Weak Topics Detected:</strong> {personalization.weak_topics.join(', ')}
              </div>
            )}
            {personalization.missing_skills?.length > 0 && (
              <div style={{ marginTop: '0.4rem', color: '#b45309' }}>
                <strong>Job Skill Gaps:</strong> {personalization.missing_skills.slice(0, 5).join(', ')}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {(roadmap.phases || []).map((phase, idx) => (
              <div key={idx} style={{ padding: '0.85rem', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a', marginBottom: '0.35rem' }}>
                  {phase.phase}
                </div>
                <p style={{ fontSize: '0.84rem', color: '#475569', marginBottom: '0.5rem' }}>{phase.action}</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {(phase.focus || []).map((f, i) => (
                    <SkillBadge key={i} name={f} type="default" />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '1rem' }}>
            <Link to="/student/interview-prep/practice?personalized=true" className="btn btn-outline btn-sm" style={{ width: '100%' }}>
              <Compass size={15} />
              <span>Practice Personalized Skill & Weak-Topic Questions</span>
            </Link>
          </div>
        </div>

        {/* Interview Performance Reports & History Preview */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Mock Interviews & Reports</h2>
              <p style={{ fontSize: '0.82rem', color: '#64748b' }}>Track improvement across attempts</p>
            </div>
            <Link to="/student/interview-prep/history" style={{ color: '#4f46e5', fontWeight: 600, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <span>View All</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          {recentSessions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748b' }}>
              <Mic size={36} color="#cbd5e1" style={{ margin: '0 auto 0.75rem' }} />
              <p style={{ fontWeight: 600, color: '#334155' }}>No mock interviews completed yet</p>
              <p style={{ fontSize: '0.85rem', marginTop: '0.25rem', marginBottom: '1rem' }}>
                Start your first timed mock interview to get question-by-question AI evaluation and a detailed score report.
              </p>
              <Link to="/student/interview-prep/mock-setup" className="btn btn-primary btn-sm">
                Launch Mock Interview
              </Link>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {recentSessions.map((s) => (
                <div
                  key={s.id}
                  style={{
                    padding: '0.9rem',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.75rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.95rem' }}>{s.target_role}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
                      <span>{s.interview_type}</span>
                      <span>•</span>
                      <span>{s.difficulty}</span>
                      <span>•</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        <Clock size={12} /> {s.duration_minutes}m
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    {s.status === 'completed' && s.overall_score !== null ? (
                      <>
                        <span className={`match-pill ${parseFloat(s.overall_score) >= 70 ? 'match-high' : parseFloat(s.overall_score) >= 50 ? 'match-mid' : 'match-low'}`}>
                          {s.overall_score}%
                        </span>
                        <Link to={`/student/interview-prep/report/${s.id}`} className="btn btn-secondary btn-sm">
                          Report
                        </Link>
                      </>
                    ) : (
                      <Link to={`/student/interview-prep/session/${s.id}`} className="btn btn-primary btn-sm">
                        Resume
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default InterviewDashboard;
