import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { interviewAPI } from '../../services/api';
import {
  ChevronLeft,
  Mic,
  MessageSquare,
  Play,
  Sparkles,
  Clock,
  ShieldCheck,
  AlertCircle,
  Volume2,
  Sliders,
  Languages,
} from 'lucide-react';
import SkillBadge from '../../components/SkillBadge';
import LoadingSpinner from '../../components/LoadingSpinner';
import {
  getAvailableVoices,
  selectEnglishVoice,
  speakUtterance,
  stopSpeech,
  SPEECH_SPEEDS,
} from '../../utils/voiceEngine';

const PRESET_ROLES = [
  'Full Stack Developer',
  'Frontend Developer',
  'Backend Developer',
  'Java Developer',
  'Python Developer',
  'Data Analyst',
  'Software Engineer',
  'Machine Learning Engineer',
  'Custom Job Role',
];

const INTERVIEW_TYPES = [
  { value: 'Technical', label: 'Technical Interview', desc: 'System architecture, SQL, and core technology depth.' },
  { value: 'HR', label: 'HR Interview', desc: 'Career goals, communication, teamwork, and culture fit.' },
  { value: 'Behavioural', label: 'Behavioural Interview', desc: 'STAR method scenarios: ownership, conflicts, deadlines.' },
  { value: 'Coding', label: 'Coding Interview', desc: 'Programming patterns, DSA, and time/space complexity.' },
  { value: 'Aptitude', label: 'Aptitude Interview', desc: 'Quantitative estimation, logic, and reliability puzzles.' },
  { value: 'Project-Based', label: 'Project-Based Interview', desc: 'Deep-dive into your resume projects and trade-offs.' },
  { value: 'Mixed', label: 'Mixed Interview', desc: 'Balanced technical, coding, project, and HR round.' },
];

const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'];
const DURATIONS = [10, 20, 30];
const INTERVIEW_LANGUAGES = ['English', 'English + Hindi Assistance', 'Hindi'];
const HINDI_ASSISTANCE_MODES = [
  'English Only',
  'English + Hindi Explanation',
  'Hindi Explanation with English Technical Terms',
];
const INTERVIEW_STYLES = [
  'Friendly Interviewer',
  'Professional Corporate Interviewer',
  'Strict Technical Interviewer',
  'HR Round',
  'Realistic Campus Placement Interview',
];
const COMPANY_SCENARIOS = [
  'General Fresher Interview',
  'Campus Placement Interview',
  'Service-Based Company Interview',
  'Product-Based Company Interview',
  'Startup Interview',
];
const VOICE_PREFERENCES = [
  'Indian Female Voice',
  'Indian Male Voice',
  'Device Default',
  'Text-Only Interview',
];

const MockInterviewSetup = () => {
  const navigate = useNavigate();
  const [selectedPresetRole, setSelectedPresetRole] = useState('Full Stack Developer');
  const [customRole, setCustomRole] = useState('');
  const [interviewType, setInterviewType] = useState('Mixed');
  const [difficulty, setDifficulty] = useState('Beginner');
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [interviewLanguage, setInterviewLanguage] = useState('English + Hindi Assistance');
  const [hindiAssistanceMode, setHindiAssistanceMode] = useState('English + Hindi Explanation');
  const [interviewStyle, setInterviewStyle] = useState('Realistic Campus Placement Interview');
  const [companyScenario, setCompanyScenario] = useState('Campus Placement Interview');
  const [voicePreference, setVoicePreference] = useState('Indian Female Voice');
  const [speechSpeed, setSpeechSpeed] = useState('normal');
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [voiceConsent, setVoiceConsent] = useState(false);

  // Voice discovery state
  const [voices, setVoices] = useState([]);
  const [voiceInfo, setVoiceInfo] = useState({ voice: null, indianVoiceAvailable: false, notice: '' });

  const [personalization, setPersonalization] = useState(null);
  const [aiStatus, setAiStatus] = useState(null);
  const [loadingContext, setLoadingContext] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadVoices = () => {
      const list = getAvailableVoices();
      setVoices(list);
    };
    loadVoices();
    if (window.speechSynthesis && typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
      return () => {
        window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
        stopSpeech();
      };
    }
    return () => stopSpeech();
  }, []);

  useEffect(() => {
    const info = selectEnglishVoice(voices, voicePreference, selectedVoiceURI);
    setVoiceInfo(info);
  }, [voices, voicePreference, selectedVoiceURI]);

  useEffect(() => {
    const loadContext = async () => {
      try {
        const res = await interviewAPI.getDashboard();
        const d = res.data.data;
        setPersonalization(d.personalization);
        setAiStatus(d.ai_status);
        if (d.personalization?.target_role_suggestion) {
          const matchedRole = PRESET_ROLES.find((r) =>
            r !== 'Custom Job Role' && d.personalization.target_role_suggestion.toLowerCase().includes(r.toLowerCase())
          );
          if (matchedRole) setSelectedPresetRole(matchedRole);
        }
      } catch (err) {
        console.error('Failed to load interview personalization context:', err);
      } finally {
        setLoadingContext(false);
      }
    };
    loadContext();
  }, []);

  const handlePreviewVoice = () => {
    const sample =
      'Hello! Welcome to your Indian campus placement technical interview. Today we will discuss asynchronous APIs, PostgreSQL scalability, and middleware design.';
    speakUtterance(sample, {
      voice: voiceInfo.voice,
      lang: voiceInfo.voice?.lang || 'en-IN',
      rate: SPEECH_SPEEDS[speechSpeed] || SPEECH_SPEEDS.normal,
    });
  };

  const handleStart = async (e) => {
    e.preventDefault();
    setError('');

    const finalRole = selectedPresetRole === 'Custom Job Role' ? customRole.trim() : selectedPresetRole;
    if (!finalRole || finalRole.length < 2) {
      setError('Please enter your Custom Job Role.');
      return;
    }

    const isVoiceInterview = voicePreference !== 'Text-Only Interview';
    if (isVoiceInterview && !voiceConsent) {
      setError('Please acknowledge the microphone & speech transcription notice or choose Text-Only Interview.');
      return;
    }

    // Persist local audio preferences (speed & device voice URI) for LiveMockInterview
    localStorage.setItem(
      'career_interview_audio_prefs',
      JSON.stringify({
        voicePreference,
        voiceURI: voiceInfo.voice?.voiceURI || selectedVoiceURI || '',
        speechSpeed,
      })
    );

    setStarting(true);
    try {
      const res = await interviewAPI.startSession({
        target_role: finalRole,
        interview_type: interviewType,
        difficulty,
        duration_minutes: durationMinutes,
        mode: isVoiceInterview ? 'voice' : 'text',
        interview_language: interviewLanguage,
        hindi_assistance_mode: hindiAssistanceMode,
        interview_style: interviewStyle,
        company_scenario: companyScenario,
        voice_preference: voicePreference,
      });

      const sessionId = res.data.data.session.id;
      navigate(`/student/interview-prep/session/${sessionId}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to start mock interview session.');
    } finally {
      setStarting(false);
    }
  };

  if (loadingContext) return <LoadingSpinner fullPage text="Preparing Indian Campus & Corporate Interview Setup..." />;

  const isTextOnly = voicePreference === 'Text-Only Interview';
  const enInVoices = voices.filter((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith('en-in') || (v.name || '').toLowerCase().includes('india'));
  const otherVoices = voices.filter((v) => !enInVoices.includes(v));

  return (
    <div className="page-wrapper">
      <div style={{ marginBottom: '1.5rem' }}>
        <Link to="/student/interview-prep" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#4f46e5', fontWeight: 600, fontSize: '0.88rem', marginBottom: '0.5rem' }}>
          <ChevronLeft size={16} />
          <span>Back to Interview Preparation Center</span>
        </Link>
        <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#0f172a' }}>Interview Scenario & Voice Preferences</h1>
        <p style={{ color: '#64748b' }}>
          Configure your role, Indian interviewer style, Hindi assistance mode, and Indian English (`en-IN`) voice before launching.
        </p>
      </div>

      {error && (
        <div style={{ padding: '0.9rem 1.1rem', borderRadius: '8px', background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <form onSubmit={handleStart} className="card">
          {/* Target Role + Custom Job Role */}
          <div className="form-group">
            <label className="form-label">1. Target Job Role</label>
            <select className="form-select" value={selectedPresetRole} onChange={(e) => setSelectedPresetRole(e.target.value)}>
              {PRESET_ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            {selectedPresetRole === 'Custom Job Role' && (
              <input
                type="text"
                className="form-input"
                style={{ marginTop: '0.5rem' }}
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value)}
                placeholder="Enter custom role (e.g. Cloud DevOps Engineer, QA Automation)"
                required
              />
            )}
          </div>

          {/* Interview Type (All 7 Types) */}
          <div className="form-group">
            <label className="form-label">2. Interview Type</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
              {INTERVIEW_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setInterviewType(t.value)}
                  style={{
                    textAlign: 'left',
                    padding: '0.65rem',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    border: interviewType === t.value ? '2px solid #4f46e5' : '1px solid #e2e8f0',
                    background: interviewType === t.value ? '#eef2ff' : '#ffffff',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0f172a' }}>{t.label}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.15rem' }}>{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Interview Style & Company Scenario */}
          <div className="grid-2" style={{ gap: '0.85rem' }}>
            <div className="form-group">
              <label className="form-label">3. Interview Style</label>
              <select className="form-select" value={interviewStyle} onChange={(e) => setInterviewStyle(e.target.value)}>
                {INTERVIEW_STYLES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">4. Company Interview Scenario</label>
              <select className="form-select" value={companyScenario} onChange={(e) => setCompanyScenario(e.target.value)}>
                {COMPANY_SCENARIOS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ fontSize: '0.77rem', color: '#64748b', marginTop: '-0.75rem', marginBottom: '1rem' }}>
            Note: Company scenarios are structured practice simulations and do not claim to reproduce any specific company's exact hiring process.
          </div>

          {/* Language & Hindi Learning Assistance */}
          <div className="grid-2" style={{ gap: '0.85rem' }}>
            <div className="form-group">
              <label className="form-label">5. Interview Language</label>
              <select className="form-select" value={interviewLanguage} onChange={(e) => setInterviewLanguage(e.target.value)}>
                {INTERVIEW_LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">6. Hindi Assistance Mode</label>
              <select className="form-select" value={hindiAssistanceMode} onChange={(e) => setHindiAssistanceMode(e.target.value)}>
                {HINDI_ASSISTANCE_MODES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Difficulty & Duration */}
          <div className="grid-2" style={{ gap: '0.85rem' }}>
            <div className="form-group">
              <label className="form-label">7. Difficulty Level</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.35rem' }}>
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className={`btn btn-sm ${difficulty === d ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ padding: '0.45rem 0.25rem', fontSize: '0.78rem' }}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">8. Duration</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.35rem' }}>
                {DURATIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDurationMinutes(mins)}
                    className={`btn btn-sm ${durationMinutes === mins ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ padding: '0.45rem 0.25rem', fontSize: '0.78rem' }}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interviewer Voice Preferences */}
          <div style={{ padding: '1rem', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '1.25rem' }}>
            <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Volume2 size={16} color="#4f46e5" />
              <span>9. Interviewer Voice Preferences (English - India en-IN)</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem', marginBottom: '0.85rem' }}>
              {VOICE_PREFERENCES.map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => {
                    setVoicePreference(vp);
                    setSelectedVoiceURI('');
                  }}
                  className={`btn btn-sm ${voicePreference === vp ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {vp === 'Text-Only Interview' ? <MessageSquare size={14} /> : <Mic size={14} />}
                  <span>{vp}</span>
                </button>
              ))}
            </div>

            {!isTextOnly && (
              <>
                <div className="grid-2" style={{ gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Device Voice (en-IN Prioritized)</label>
                    <select
                      className="form-select"
                      style={{ fontSize: '0.84rem', padding: '0.45rem 0.65rem' }}
                      value={selectedVoiceURI}
                      onChange={(e) => setSelectedVoiceURI(e.target.value)}
                    >
                      <option value="">Auto-Select Best Indian English Voice</option>
                      {enInVoices.length > 0 && (
                        <optgroup label="Indian English (en-IN)">
                          {enInVoices.map((v) => (
                            <option key={v.voiceURI} value={v.voiceURI}>
                              {v.name} ({v.lang})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {otherVoices.length > 0 && (
                        <optgroup label="Other Device Voices">
                          {otherVoices.slice(0, 15).map((v) => (
                            <option key={v.voiceURI} value={v.voiceURI}>
                              {v.name} ({v.lang})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Speech Speed</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.35rem' }}>
                      {['slow', 'normal', 'fast'].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setSpeechSpeed(spd)}
                          className={`btn btn-sm ${speechSpeed === spd ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ textTransform: 'capitalize', fontSize: '0.78rem' }}
                        >
                          {spd}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Voice availability & Preview */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
                  <div
                    style={{
                      fontSize: '0.8rem',
                      color: voiceInfo.indianVoiceAvailable ? '#065f46' : '#92400e',
                      background: voiceInfo.indianVoiceAvailable ? '#ecfdf5' : '#fffbeb',
                      padding: '0.4rem 0.65rem',
                      borderRadius: '6px',
                      flex: 1,
                    }}
                  >
                    {voiceInfo.notice || 'Discovering browser voices...'}
                  </div>
                  <button type="button" onClick={handlePreviewVoice} className="btn btn-outline btn-sm">
                    <Volume2 size={14} />
                    <span>Preview Voice</span>
                  </button>
                </div>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem', cursor: 'pointer', fontSize: '0.82rem', color: '#1e3a8a' }}>
                  <input
                    type="checkbox"
                    checked={voiceConsent}
                    onChange={(e) => setVoiceConsent(e.target.checked)}
                    style={{ marginTop: '3px' }}
                  />
                  <span>
                    <strong>Microphone & Audio Consent:</strong> Voice mode requests browser microphone permission solely for live speech-to-text transcription. No audio recordings are saved, and you can switch to text input anytime.
                  </span>
                </label>
              </>
            )}
          </div>

          <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }} disabled={starting}>
            <Play size={18} />
            <span>{starting ? 'Preparing Interview Room...' : 'Start AI Mock Interview'}</span>
          </button>
        </form>

        {/* Right Column: Personalization & Scenario Preview */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#4f46e5', fontWeight: 700, marginBottom: '0.85rem' }}>
              <Sliders size={18} />
              <h2 className="card-title">Scenario Summary</h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.88rem', color: '#334155' }}>
              <div><strong>Role:</strong> {selectedPresetRole === 'Custom Job Role' ? (customRole || 'Custom Role') : selectedPresetRole}</div>
              <div><strong>Type & Style:</strong> {interviewType} • {interviewStyle}</div>
              <div><strong>Practice Scenario:</strong> {companyScenario}</div>
              <div><strong>Language:</strong> {interviewLanguage}</div>
              <div><strong>Hindi Support:</strong> {hindiAssistanceMode}</div>
              <div><strong>Voice Setup:</strong> {voicePreference}{!isTextOnly ? ` (${speechSpeed} speed)` : ''}</div>
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#4f46e5', fontWeight: 700, marginBottom: '0.85rem' }}>
              <Sparkles size={18} />
              <h2 className="card-title">Personalized Skills & Gaps</h2>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                Resume Skills ({personalization?.skills?.length || 0})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {(personalization?.skills || []).slice(0, 12).map((s, idx) => (
                  <SkillBadge key={idx} name={s} type="strong" />
                ))}
                {(!personalization?.skills || personalization.skills.length === 0) && (
                  <span style={{ fontSize: '0.84rem', color: '#94a3b8' }}>No resume skills saved yet — standard role questions will be used.</span>
                )}
              </div>
            </div>

            {personalization?.missing_skills?.length > 0 && (
              <div style={{ marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#b45309', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                  Job Skill Gaps Targeted
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  {personalization.missing_skills.slice(0, 8).map((s, idx) => (
                    <SkillBadge key={idx} name={s} type="missing" />
                  ))}
                </div>
              </div>
            )}

            <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.82rem', color: '#334155', display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
              <ShieldCheck size={18} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong>Objective Evaluation Guarantee:</strong> {aiStatus?.notice || 'Answers are evaluated strictly on observable correctness, relevance, completeness, clarity, and problem-solving—never guessing emotions or facial traits.'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MockInterviewSetup;
