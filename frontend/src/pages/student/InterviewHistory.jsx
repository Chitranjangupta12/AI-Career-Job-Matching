import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { interviewAPI } from '../../services/api';
import { ChevronLeft, Play, FileBarChart, Clock, TrendingUp, Mic } from 'lucide-react';
import LoadingSpinner from '../../components/LoadingSpinner';

const InterviewHistory = () => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await interviewAPI.getHistory();
        setHistory(res.data.data.history || []);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load interview history.');
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  if (loading) return <LoadingSpinner fullPage text="Loading your mock interview history..." />;

  const completedRuns = history
    .filter((h) => h.status === 'completed' && h.overall_score !== null)
    .slice()
    .reverse();

  return (
    <div className="page-wrapper">
      <div style={{ marginBottom: '1.5rem' }}>
        <Link to="/student/interview-prep" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#4f46e5', fontWeight: 600, fontSize: '0.88rem', marginBottom: '0.5rem' }}>
          <ChevronLeft size={16} />
          <span>Back to Interview Preparation Center</span>
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#0f172a' }}>Interview History & Progress</h1>
            <p style={{ color: '#64748b' }}>Review all past mock interviews, score trends, and full diagnostic reports.</p>
          </div>
          <Link to="/student/interview-prep/mock-setup" className="btn btn-primary">
            <Play size={16} />
            <span>New Mock Interview</span>
          </Link>
        </div>
      </div>

      {error && (
        <div style={{ padding: '1rem', borderRadius: '8px', background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', marginBottom: '1.5rem' }}>
          {error}
        </div>
      )}

      {/* Score Trend Visualization */}
      {completedRuns.length > 0 && (
        <div className="card" style={{ marginBottom: '2rem' }}>
          <div className="card-header">
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <TrendingUp size={18} color="#4f46e5" />
              <span>Performance Progression Across Completed Sessions</span>
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '1rem', height: '160px', padding: '1rem 0.5rem 0', overflowX: 'auto' }}>
            {completedRuns.map((run, idx) => {
              const score = Math.min(100, Math.max(5, parseFloat(run.overall_score || 0)));
              return (
                <div key={run.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: '72px', flex: 1 }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.35rem' }}>
                    {run.overall_score}%
                  </div>
                  <div
                    style={{
                      width: '36px',
                      height: `${Math.round((score / 100) * 105)}px`,
                      background: score >= 70 ? '#10b981' : score >= 50 ? '#4f46e5' : '#f59e0b',
                      borderRadius: '6px 6px 0 0',
                      transition: 'height 0.3s ease',
                    }}
                  />
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.35rem', textAlign: 'center' }}>
                    #{idx + 1} ({run.interview_type})
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sessions Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {history.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3.5rem', color: '#64748b' }}>
            <Mic size={40} color="#cbd5e1" style={{ margin: '0 auto 0.75rem' }} />
            <h3>No interview sessions recorded yet</h3>
            <p style={{ fontSize: '0.9rem', marginTop: '0.35rem', marginBottom: '1rem' }}>
              Start your first AI Mock Interview to benchmark your skills and track improvement over time.
            </p>
            <Link to="/student/interview-prep/mock-setup" className="btn btn-primary btn-sm">
              Start Mock Interview
            </Link>
          </div>
        ) : (
          <table className="custom-table">
            <thead>
              <tr>
                <th>Target Role & Type</th>
                <th>Difficulty & Mode</th>
                <th>Progress</th>
                <th>Overall Score</th>
                <th>Status</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {history.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{item.target_role}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      {item.interview_type}
                      {item.company_scenario && item.company_scenario !== 'General'
                        ? ` • ${item.company_scenario}`
                        : item.company_name
                          ? ` (${item.company_name})`
                          : ''}
                    </div>
                  </td>
                  <td>
                    <div>{item.difficulty}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'capitalize' }}>
                      {item.mode} • {item.duration_minutes}m
                      {item.interview_language ? ` • ${item.interview_language}` : ''}
                    </div>
                    {item.interview_style && (
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{item.interview_style}</div>
                    )}
                  </td>
                  <td>{item.answered_questions} / {item.total_questions} Qs</td>
                  <td>
                    {item.overall_score !== null ? (
                      <span className={`match-pill ${parseFloat(item.overall_score) >= 70 ? 'match-high' : parseFloat(item.overall_score) >= 50 ? 'match-mid' : 'match-low'}`}>
                        {item.overall_score}%
                      </span>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>--</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${item.status === 'completed' ? 'badge-success' : 'badge-warning'}`}>
                      {item.status === 'completed' ? 'Completed' : 'In Progress'}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.84rem', color: '#64748b' }}>
                    {new Date(item.started_at).toLocaleDateString()}
                  </td>
                  <td>
                    {item.status === 'completed' ? (
                      <Link to={`/student/interview-prep/report/${item.id}`} className="btn btn-secondary btn-sm">
                        <FileBarChart size={14} />
                        <span>View Report</span>
                      </Link>
                    ) : (
                      <Link to={`/student/interview-prep/session/${item.id}`} className="btn btn-primary btn-sm">
                        <Clock size={14} />
                        <span>Resume</span>
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default InterviewHistory;
