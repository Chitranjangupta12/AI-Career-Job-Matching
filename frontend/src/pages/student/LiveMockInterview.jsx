import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { interviewAPI } from '../../services/api';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Pause,
  Play,
  RotateCcw,
  Send,
  Clock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Flag,
  MessageSquare,
  Lightbulb,
  Languages,
} from 'lucide-react';
import LoadingSpinner from '../../components/LoadingSpinner';
import WordAssistModal from '../../components/WordAssistModal';
import {
  SPEECH_SPEEDS,
  getAvailableVoices,
  selectEnglishVoice,
  selectHindiVoice,
  speakUtterance,
  pauseSpeech,
  resumeSpeech,
  stopSpeech,
} from '../../utils/voiceEngine';

const QUESTION_STOP_WORDS = new Set([
  'about', 'after', 'before', 'between', 'could', 'describe', 'during', 'explain',
  'following', 'given', 'having', 'how', 'improve', 'inside', 'interview', 'please',
  'project', 'question', 'regarding', 'should', 'situation', 'some', 'tell', 'their',
  'there', 'these', 'they', 'think', 'this', 'those', 'through', 'under', 'using',
  'what', 'when', 'where', 'which', 'while', 'with', 'would', 'write', 'your', 'you',
]);

const getQuestionTerms = (text) => {
  if (!text) return [];
  const matches = text.match(/[A-Za-z][A-Za-z0-9+/.-]{2,}/g) || [];
  const seen = new Set();
  const terms = [];
  for (const raw of matches) {
    const clean = raw.replace(/[.,?!:;()]+$/g, '');
    const lower = clean.toLowerCase();
    if (clean.length < 3 || QUESTION_STOP_WORDS.has(lower) || seen.has(lower)) continue;
    if (clean.length >= 6 || /[A-Z]{2,}/.test(clean) || /[A-Z][a-z]+[A-Z]/.test(clean) || clean.includes('/')) {
      seen.add(lower);
      terms.push(clean);
    }
    if (terms.length >= 5) break;
  }
  return terms;
};

const readStoredAudioPrefs = () => {
  try {
    const raw = localStorage.getItem('career_interview_audio_prefs');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const LiveMockInterview = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const initialAudioPrefs = useRef(readStoredAudioPrefs());

  const [session, setSession] = useState(null);
  const [providerNotice, setProviderNotice] = useState('');
  const [interviewerGreeting, setInterviewerGreeting] = useState('');
  const [completedTurns, setCompletedTurns] = useState([]);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [latestEvaluation, setLatestEvaluation] = useState(null);

  const [answerText, setAnswerText] = useState('');
  const [inputMode, setInputMode] = useState('text');
  const [submitting, setSubmitting] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Bilingual assistance & progressive hint state
  const [assistanceMode, setAssistanceMode] = useState('English + Hindi Explanation');
  const [hintData, setHintData] = useState(null);
  const [loadingHint, setLoadingHint] = useState(false);
  const [wordModalOpen, setWordModalOpen] = useState(false);
  const [wordToExplain, setWordToExplain] = useState('');

  // Timer state
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const questionStartRef = useRef(Date.now());

  // Indian Voice, TTS & SpeechRecognition state
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [voices, setVoices] = useState([]);
  const [speechSpeed, setSpeechSpeed] = useState(initialAudioPrefs.current.speechSpeed || 'normal');
  const [selectedVoiceURI, setSelectedVoiceURI] = useState(initialAudioPrefs.current.voiceURI || '');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const [speechSupported, setSpeechSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micStatus, setMicStatus] = useState('Microphone Ready');
  const recognitionRef = useRef(null);

  // Discover browser voices dynamically (prefers en-IN)
  useEffect(() => {
    const syncVoices = () => {
      const loaded = getAvailableVoices();
      const sorted = [...loaded].sort((a, b) => {
        const aIn = a.lang?.toLowerCase().startsWith('en-in') ? 0 : a.lang?.toLowerCase().startsWith('hi-in') ? 1 : 2;
        const bIn = b.lang?.toLowerCase().startsWith('en-in') ? 0 : b.lang?.toLowerCase().startsWith('hi-in') ? 1 : 2;
        if (aIn !== bIn) return aIn - bIn;
        return (a.name || '').localeCompare(b.name || '');
      });
      setVoices(sorted);
    };

    syncVoices();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.addEventListener('voiceschanged', syncVoices);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', syncVoices);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    setSpeechSupported(Boolean(SpeechRecognition));

    const fetchSession = async () => {
      try {
        const res = await interviewAPI.getSession(id);
        const data = res.data.data;
        setSession(data.session);
        setProviderNotice(data.provider_notice || '');
        setInterviewerGreeting(data.interviewer_greeting || '');
        setCompletedTurns(data.completed_turns || []);
        setCurrentQuestion(data.current_question);
        setTtsEnabled(data.session.mode === 'voice');
        if (data.session.hindi_assistance_mode) {
          setAssistanceMode(data.session.hindi_assistance_mode);
        }

        if (data.session.status === 'completed') {
          navigate(`/student/interview-prep/report/${id}`, { replace: true });
          return;
        }

        const totalSec = (data.session.duration_minutes || 20) * 60;
        const elapsed = Math.floor((Date.now() - new Date(data.session.started_at).getTime()) / 1000);
        setRemainingSeconds(Math.max(0, totalSec - elapsed));
        questionStartRef.current = Date.now();
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load interview session.');
      } finally {
        setLoading(false);
      }
    };

    fetchSession();

    return () => {
      stopSpeech();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [id, navigate]);

  // Countdown timer
  useEffect(() => {
    if (!session || session.status === 'completed') return;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [session]);

  const voiceInfo = selectEnglishVoice(
    voices,
    session?.voice_preference || initialAudioPrefs.current.voicePreference || 'Indian Female Voice',
    selectedVoiceURI
  );

  const persistAudioPrefs = (nextSpeed, nextURI) => {
    try {
      const existing = readStoredAudioPrefs();
      localStorage.setItem(
        'career_interview_audio_prefs',
        JSON.stringify({
          ...existing,
          speechSpeed: nextSpeed,
          voiceURI: nextURI,
        })
      );
    } catch {
      // ignore storage errors
    }
  };

  const handleSpeedChange = (spd) => {
    setSpeechSpeed(spd);
    persistAudioPrefs(spd, selectedVoiceURI);
  };

  const handleVoiceChange = (uri) => {
    setSelectedVoiceURI(uri);
    persistAudioPrefs(speechSpeed, uri);
  };

  const speakText = (textToSpeak) => {
    if (!textToSpeak || typeof window === 'undefined' || !window.speechSynthesis) return;
    stopSpeech();
    speakUtterance(textToSpeak, {
      voice: voiceInfo.voice,
      lang: voiceInfo.voice?.lang || 'en-IN',
      rate: SPEECH_SPEEDS[speechSpeed] || SPEECH_SPEEDS.normal,
      onStart: () => {
        setIsSpeaking(true);
        setIsPaused(false);
      },
      onEnd: () => {
        setIsSpeaking(false);
        setIsPaused(false);
      },
      onError: () => {
        setIsSpeaking(false);
        setIsPaused(false);
      },
    });
  };

  const speakHindiFeedback = (hindiText) => {
    if (!hindiText || typeof window === 'undefined' || !window.speechSynthesis) return;
    const hindiChoice = selectHindiVoice(voices);
    stopSpeech();
    speakUtterance(hindiText, {
      voice: hindiChoice.voice,
      lang: hindiChoice.voice?.lang || 'hi-IN',
      rate: SPEECH_SPEEDS[speechSpeed] || SPEECH_SPEEDS.normal,
      onStart: () => {
        setIsSpeaking(true);
        setIsPaused(false);
      },
      onEnd: () => {
        setIsSpeaking(false);
        setIsPaused(false);
      },
      onError: () => {
        setIsSpeaking(false);
        setIsPaused(false);
      },
    });
  };

  const speakQuestion = () => {
    if (currentQuestion?.question_text) {
      speakText(currentQuestion.question_text);
    }
  };

  // Auto-read current question aloud when Voice TTS is enabled
  useEffect(() => {
    if (ttsEnabled && currentQuestion?.question_text) {
      speakText(currentQuestion.question_text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestion?.id, ttsEnabled]);

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const openWordAssist = (term = '') => {
    const selected = typeof window !== 'undefined' ? window.getSelection()?.toString()?.trim() : '';
    const chosen = term || (selected && selected.length <= 45 ? selected : '');
    setWordToExplain(chosen);
    setWordModalOpen(true);
  };

  const handleRequestHint = async () => {
    if (!currentQuestion) return;
    setLoadingHint(true);
    setError('');
    try {
      const res = await interviewAPI.requestHint(id, {
        session_question_id: currentQuestion.id,
      });
      setHintData(res.data.data.hint);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to generate hint right now.');
    } finally {
      setLoadingHint(false);
    }
  };

  const startVoiceRecording = async () => {
    setError('');
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechSupported(false);
      setMicStatus('Speech recognition unavailable in this browser — using text input.');
      return;
    }

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // Release raw audio tracks immediately; SpeechRecognition handles live dictation without storing audio
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch {
      setMicStatus('Microphone permission denied — text input fallback active.');
      setError('Microphone permission was denied. You can continue typing your answer below.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = session?.interview_language === 'Hindi' ? 'hi-IN' : 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setIsListening(true);
      setInputMode('voice');
      setMicStatus(`Listening (${recognition.lang}) — live transcript only, zero audio stored...`);
    };

    recognition.onresult = (event) => {
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript + ' ';
        }
      }
      if (finalTranscript) {
        setAnswerText((prev) => (prev ? `${prev.trim()} ${finalTranscript}` : finalTranscript));
      }
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      setMicStatus(`Voice input stopped (${event.error}). Text fallback ready.`);
    };

    recognition.onend = () => {
      setIsListening(false);
      setMicStatus('Microphone Ready (Transcript captured)');
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopVoiceRecording = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    setMicStatus('Microphone Stopped');
  };

  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    if (!currentQuestion) return;
    if (!answerText.trim()) {
      setError('Please enter or dictate your answer before submitting.');
      return;
    }

    if (isListening) stopVoiceRecording();
    stopSpeech();

    setSubmitting(true);
    setError('');
    const elapsedSeconds = Math.max(1, Math.floor((Date.now() - questionStartRef.current) / 1000));

    try {
      const res = await interviewAPI.submitAnswer(id, {
        session_question_id: currentQuestion.id,
        answer_text: answerText.trim(),
        input_mode: inputMode,
        response_time_seconds: elapsedSeconds,
      });

      const data = res.data.data;
      setLatestEvaluation(data.evaluation);

      setCompletedTurns((prev) => [
        ...prev,
        {
          ...currentQuestion,
          answer_text: answerText.trim(),
          input_mode: inputMode,
          score: data.evaluation.score,
          evaluation_data: data.evaluation,
        },
      ]);

      setSession((prev) => ({
        ...prev,
        answered_questions: data.answered_questions,
        total_questions: data.total_questions,
      }));

      setCurrentQuestion(data.next_question || null);
      setHintData(null);
      setAnswerText('');
      setInputMode('text');
      questionStartRef.current = Date.now();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to evaluate answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteInterview = async () => {
    if (isListening) stopVoiceRecording();
    stopSpeech();

    setCompleting(true);
    setError('');
    try {
      await interviewAPI.completeSession(id);
      navigate(`/student/interview-prep/report/${id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to complete interview and generate report.');
    } finally {
      setCompleting(false);
    }
  };

  if (loading) return <LoadingSpinner fullPage text="Connecting to AI Interview Room..." />;
  if (!session) {
    return (
      <div className="page-wrapper">
        <div className="card">
          <h3>Interview session not found</h3>
          <Link to="/student/interview-prep" className="btn btn-primary btn-sm" style={{ marginTop: '1rem' }}>
            Return to Interview Prep
          </Link>
        </div>
      </div>
    );
  }

  const progressPct = session.total_questions > 0
    ? Math.min(100, Math.round((session.answered_questions / session.total_questions) * 100))
    : 0;

  const clickableTerms = getQuestionTerms(currentQuestion?.question_text || '');

  return (
    <div className="page-wrapper">
      {/* Top Control Header */}
      <div
        className="card"
        style={{
          marginBottom: '1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          background: '#0f172a',
          color: 'white',
          border: 'none',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span className="badge badge-primary">{session.target_role}</span>
            <span className="badge badge-secondary">{session.interview_type}</span>
            <span className="badge badge-secondary">{session.difficulty}</span>
            {session.interview_language && (
              <span className="badge badge-secondary">{session.interview_language}</span>
            )}
            {session.interview_style && (
              <span className="badge badge-secondary">{session.interview_style}</span>
            )}
            {session.company_scenario && session.company_scenario !== 'General' && (
              <span className="badge badge-warning">{session.company_scenario} (Practice)</span>
            )}
          </div>
          <div style={{ fontSize: '0.85rem', color: '#cbd5e1', marginTop: '0.45rem' }}>
            Progress: <strong>{session.answered_questions}</strong> of <strong>{session.total_questions}</strong> questions answered ({progressPct}%)
          </div>
          <div style={{ width: '240px', height: '6px', background: '#334155', borderRadius: '999px', marginTop: '0.4rem', overflow: 'hidden' }}>
            <div style={{ width: `${progressPct}%`, height: '100%', background: '#4f46e5', transition: 'width 0.3s ease' }} />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.85rem',
              borderRadius: '8px',
              background: remainingSeconds <= 60 ? '#991b1b' : '#1e293b',
              fontWeight: 700,
              fontSize: '0.95rem',
            }}
          >
            <Clock size={16} />
            <span>{formatTime(remainingSeconds)}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !ttsEnabled;
              setTtsEnabled(next);
              if (!next) {
                stopSpeech();
                setIsSpeaking(false);
                setIsPaused(false);
              }
            }}
            className="btn btn-secondary btn-sm"
            style={{ background: '#1e293b', color: 'white', borderColor: '#334155' }}
            title="Mute or Unmute AI Interviewer Voice"
          >
            {ttsEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{ttsEnabled ? 'Voice On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={handleCompleteInterview}
            className="btn btn-danger btn-sm"
            disabled={completing}
          >
            <Flag size={15} />
            <span>{completing ? 'Generating Report...' : 'End & Get Report'}</span>
          </button>
        </div>
      </div>

      {/* Indian Voice & Bilingual Assistance Toolbar */}
      <div
        className="card"
        style={{
          marginBottom: '1rem',
          padding: '0.85rem 1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          background: '#f8fafc',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>Speed:</span>
          {['slow', 'normal', 'fast'].map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => handleSpeedChange(spd)}
              className={`btn btn-sm ${speechSpeed === spd ? 'btn-primary' : 'btn-outline'}`}
              style={{ textTransform: 'capitalize', padding: '0.22rem 0.6rem', fontSize: '0.76rem' }}
            >
              {spd}
            </button>
          ))}

          {voices.length > 0 && (
            <select
              className="form-select"
              style={{ width: 'auto', minWidth: '185px', padding: '0.3rem 0.55rem', fontSize: '0.78rem' }}
              value={selectedVoiceURI || voiceInfo.voice?.voiceURI || ''}
              onChange={(e) => handleVoiceChange(e.target.value)}
              title="Select Interviewer Voice"
            >
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Languages size={15} color="#c2410c" />
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>Hindi Help:</span>
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: '210px', padding: '0.3rem 0.55rem', fontSize: '0.78rem' }}
            value={assistanceMode}
            onChange={(e) => setAssistanceMode(e.target.value)}
          >
            <option value="English Only">English Only</option>
            <option value="English + Hindi Explanation">English + Hindi Explanation</option>
            <option value="Hindi Explanation with English Technical Terms">Hindi + English Tech Terms</option>
          </select>
        </div>
      </div>

      {/* Honest Browser Voice & Provider Notices */}
      {typeof window !== 'undefined' && window.speechSynthesis && voices.length > 0 && !voiceInfo.indianVoiceAvailable && voiceInfo.notice && (
        <div style={{ padding: '0.65rem 1rem', borderRadius: '8px', background: '#fffbeb', color: '#92400e', border: '1px solid #fde68a', fontSize: '0.82rem', marginBottom: '0.9rem' }}>
          {voiceInfo.notice}
        </div>
      )}

      {providerNotice && (
        <div style={{ padding: '0.7rem 1rem', borderRadius: '8px', background: '#eff6ff', color: '#1e40af', border: '1px solid #bfdbfe', fontSize: '0.84rem', marginBottom: '0.9rem' }}>
          {providerNotice}
        </div>
      )}

      {interviewerGreeting && (
        <div style={{ padding: '0.8rem 1rem', borderRadius: '8px', background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', fontSize: '0.86rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <span><strong>Interviewer:</strong> {interviewerGreeting}</span>
          {typeof window !== 'undefined' && window.speechSynthesis && (
            <button
              type="button"
              onClick={() => speakText(interviewerGreeting)}
              className="btn btn-outline btn-sm"
              style={{ padding: '0.2rem 0.55rem', fontSize: '0.75rem' }}
            >
              <Volume2 size={13} />
              <span>Play Greeting</span>
            </button>
          )}
        </div>
      )}

      {error && (
        <div style={{ padding: '0.85rem 1rem', borderRadius: '8px', background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', fontSize: '0.88rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Left Column: Active Question & Answer Input */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {currentQuestion ? (
            <div className="card" style={{ border: '2px solid #818cf8' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span className="badge badge-primary">Question #{currentQuestion.turn_order}</span>
                  <span className="badge badge-secondary">{currentQuestion.category}</span>
                  <span className="badge badge-secondary">{currentQuestion.topic}</span>
                  {currentQuestion.is_follow_up && (
                    <span className="badge badge-warning">
                      <Sparkles size={12} /> Adaptive Follow-Up
                    </span>
                  )}
                </div>

                {typeof window !== 'undefined' && window.speechSynthesis && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <button type="button" onClick={() => speakQuestion()} className="btn btn-secondary btn-sm" title="Repeat Question">
                      <RotateCcw size={13} />
                      <span>Repeat</span>
                    </button>
                    {isSpeaking && !isPaused && (
                      <button
                        type="button"
                        onClick={() => {
                          pauseSpeech();
                          setIsPaused(true);
                        }}
                        className="btn btn-outline btn-sm"
                      >
                        <Pause size={13} />
                        <span>Pause</span>
                      </button>
                    )}
                    {isPaused && (
                      <button
                        type="button"
                        onClick={() => {
                          resumeSpeech();
                          setIsPaused(false);
                        }}
                        className="btn btn-outline btn-sm"
                      >
                        <Play size={13} />
                        <span>Resume</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {currentQuestion.personalization_reason && (
                <div style={{ fontSize: '0.8rem', color: '#4f46e5', fontWeight: 600, marginBottom: '0.5rem' }}>
                  Why this question: {currentQuestion.personalization_reason}
                </div>
              )}

              <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.5, marginBottom: '0.9rem' }}>
                {currentQuestion.question_text}
              </h2>

              {/* Bilingual Word Help & Gentle Hint Controls */}
              <div style={{ padding: '0.75rem', background: '#fff7ed', borderRadius: '8px', border: '1px solid #fed7aa', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: clickableTerms.length > 0 ? '0.5rem' : 0 }}>
                  <button
                    type="button"
                    onClick={() => openWordAssist('')}
                    className="btn btn-sm"
                    style={{ background: '#ea580c', color: 'white', border: 'none' }}
                  >
                    <Languages size={14} />
                    <span>Understand in Hindi / Explain Word</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRequestHint}
                    className="btn btn-outline btn-sm"
                    disabled={loadingHint}
                    style={{ borderColor: '#f59e0b', color: '#92400e', background: 'white' }}
                  >
                    <Lightbulb size={14} />
                    <span>{loadingHint ? 'Loading Hint...' : 'Ask for Hint'}</span>
                  </button>
                </div>

                {clickableTerms.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.75rem', color: '#9a3412', fontWeight: 600 }}>Tap a word to understand:</span>
                    {clickableTerms.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => openWordAssist(term)}
                        style={{
                          fontSize: '0.75rem',
                          padding: '0.18rem 0.5rem',
                          borderRadius: '999px',
                          border: '1px solid #fdba74',
                          background: 'white',
                          color: '#9a3412',
                          cursor: 'pointer',
                          fontWeight: 600,
                        }}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                )}

                {hintData && (
                  <div style={{ marginTop: '0.65rem', padding: '0.65rem 0.75rem', background: 'white', borderRadius: '6px', border: '1px solid #fde68a', fontSize: '0.84rem' }}>
                    <div style={{ fontWeight: 700, color: '#92400e', marginBottom: '0.2rem' }}>Gentle Hint (Think step-by-step):</div>
                    <p style={{ color: '#334155', marginBottom: assistanceMode !== 'English Only' && hintData.hint_hindi ? '0.35rem' : 0 }}>
                      {hintData.hint_english}
                    </p>
                    {assistanceMode !== 'English Only' && hintData.hint_hindi && (
                      <p style={{ color: '#9a3412', fontSize: '0.82rem' }}>
                        <strong>Hindi:</strong> {hintData.hint_hindi}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Voice Control Strip */}
              <div style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <div style={{ fontSize: '0.82rem', color: isListening ? '#dc2626' : '#475569', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Mic size={15} color={isListening ? '#dc2626' : '#64748b'} />
                    <span>{speechSupported ? micStatus : 'Voice input unsupported in browser — Text fallback active'}</span>
                  </div>
                  <div style={{ fontSize: '0.73rem', color: '#64748b', marginTop: '0.15rem' }}>
                    Mic uses live browser speech-to-text ({session.interview_language === 'Hindi' ? 'hi-IN' : 'en-IN'}). Zero audio is recorded or saved.
                  </div>
                </div>

                {speechSupported && (
                  isListening ? (
                    <button type="button" onClick={stopVoiceRecording} className="btn btn-danger btn-sm">
                      <MicOff size={14} />
                      <span>Stop Voice</span>
                    </button>
                  ) : (
                    <button type="button" onClick={startVoiceRecording} className="btn btn-outline btn-sm">
                      <Mic size={14} />
                      <span>Speak Answer</span>
                    </button>
                  )
                )}
              </div>

              <form onSubmit={handleSubmitAnswer}>
                <div className="form-group">
                  <label className="form-label">Your Answer (Text or Voice Transcript)</label>
                  <textarea
                    className="form-textarea"
                    style={{ minHeight: '150px' }}
                    placeholder="Type your response here or use Speak Answer to dictate..."
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
                  <Send size={16} />
                  <span>{submitting ? 'AI Evaluating Your Answer...' : 'Submit Answer'}</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="card" style={{ textAlign: 'center', padding: '2.5rem' }}>
              <CheckCircle2 size={44} color="#10b981" style={{ margin: '0 auto 0.75rem' }} />
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>All Planned Questions Completed!</h2>
              <p style={{ color: '#64748b', marginTop: '0.35rem', marginBottom: '1.25rem' }}>
                Click below to generate your comprehensive multi-dimensional Interview Performance Report.
              </p>
              <button type="button" onClick={handleCompleteInterview} className="btn btn-primary btn-lg" disabled={completing}>
                <Flag size={18} />
                <span>{completing ? 'Generating Final Report...' : 'Complete & View Performance Report'}</span>
              </button>
            </div>
          )}

          {/* Conversation History */}
          {completedTurns.length > 0 && (
            <div className="card">
              <h3 className="card-title" style={{ marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <MessageSquare size={18} color="#4f46e5" />
                <span>Interview Transcript ({completedTurns.length} Answered)</span>
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '360px', overflowY: 'auto' }}>
                {completedTurns.map((t, idx) => (
                  <div key={idx} style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4f46e5' }}>
                        Q{t.turn_order} ({t.topic})
                      </span>
                      <span className={`badge ${parseFloat(t.score) >= 7 ? 'badge-success' : parseFloat(t.score) >= 5 ? 'badge-warning' : 'badge-danger'}`}>
                        {t.score}/10
                      </span>
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a', marginBottom: '0.35rem' }}>
                      {t.question_text}
                    </div>
                    <div style={{ fontSize: '0.84rem', color: '#475569' }}>
                      <strong>Your Answer:</strong> {t.answer_text}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Latest Answer AI Evaluation */}
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Sparkles size={18} color="#4f46e5" />
            <span>Live AI Answer Evaluation</span>
          </h2>

          {!latestEvaluation ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#64748b' }}>
              <p style={{ fontWeight: 600, color: '#334155' }}>Submit your first answer to see real-time AI feedback</p>
              <p style={{ fontSize: '0.85rem', marginTop: '0.35rem' }}>
                You will receive a score out of 10, 6 rubric sub-scores, missing concepts, mistakes, and a suggested improved answer.
              </p>
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', background: '#eef2ff', borderRadius: '10px', marginBottom: '1rem' }}>
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#4f46e5', textTransform: 'uppercase' }}>Answer Score</div>
                  <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#1e1b4b' }}>{latestEvaluation.score} / 10</div>
                </div>
                <span className="badge badge-secondary">{latestEvaluation.evaluation_mode}</span>
              </div>

              {/* 6 Dimension Bars */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginBottom: '1.25rem' }}>
                {[
                  ['Technical Correctness', latestEvaluation.technical_correctness],
                  ['Relevance', latestEvaluation.relevance_score],
                  ['Completeness', latestEvaluation.completeness_score],
                  ['Explanation Clarity', latestEvaluation.clarity_score],
                  ['Problem-Solving Approach', latestEvaluation.problem_solving_score],
                  ['Written/Transcript Communication', latestEvaluation.communication_score],
                ].map(([label, val]) => (
                  <div key={label}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                      <span>{label}</span>
                      <span>{val}/10</span>
                    </div>
                    <div style={{ height: '6px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, (val || 0) * 10)}%`, height: '100%', background: val >= 7 ? '#10b981' : val >= 5 ? '#f59e0b' : '#ef4444' }} />
                    </div>
                  </div>
                ))}
              </div>

              {latestEvaluation.positive_points?.length > 0 && (
                <div style={{ marginBottom: '0.85rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#065f46', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Positive Points</div>
                  <ul style={{ paddingLeft: '1.15rem', fontSize: '0.86rem', color: '#065f46' }}>
                    {latestEvaluation.positive_points.map((p, i) => <li key={i}>{p}</li>)}
                  </ul>
                </div>
              )}

              {latestEvaluation.missing_concepts?.length > 0 && (
                <div style={{ marginBottom: '0.85rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#b45309', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Missing Concepts</div>
                  <div style={{ fontSize: '0.86rem', color: '#92400e' }}>{latestEvaluation.missing_concepts.join(', ')}</div>
                </div>
              )}

              {latestEvaluation.mistakes?.length > 0 && (
                <div style={{ marginBottom: '0.85rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#991b1b', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Mistakes / Gaps</div>
                  <ul style={{ paddingLeft: '1.15rem', fontSize: '0.86rem', color: '#991b1b' }}>
                    {latestEvaluation.mistakes.map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              )}

              <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '0.85rem' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase', marginBottom: '0.3rem' }}>Suggested Improved Answer</div>
                <p style={{ fontSize: '0.85rem', color: '#1e293b', lineHeight: 1.5 }}>{latestEvaluation.suggested_improved_answer}</p>
              </div>

              {latestEvaluation.tips?.length > 0 && (
                <div style={{ marginBottom: '0.85rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#4f46e5', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Tips to Answer Better</div>
                  <ul style={{ paddingLeft: '1.15rem', fontSize: '0.85rem', color: '#334155' }}>
                    {latestEvaluation.tips.map((t, i) => <li key={i}>{t}</li>)}
                  </ul>
                </div>
              )}

              {assistanceMode !== 'English Only' && latestEvaluation.hindi_feedback && (
                <div style={{ padding: '0.9rem', background: '#fff7ed', borderRadius: '8px', border: '1px solid #fed7aa' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#9a3412', textTransform: 'uppercase' }}>
                      Hindi Feedback &amp; Guidance
                    </div>
                    {typeof window !== 'undefined' && window.speechSynthesis && (
                      <button
                        type="button"
                        onClick={() => speakHindiFeedback(latestEvaluation.hindi_feedback)}
                        className="btn btn-outline btn-sm"
                        style={{ padding: '0.2rem 0.55rem', fontSize: '0.76rem', borderColor: '#fb923c', color: '#9a3412' }}
                      >
                        <Volume2 size={13} />
                        <span>Listen in Hindi</span>
                      </button>
                    )}
                  </div>
                  <p style={{ fontSize: '0.86rem', color: '#7c2d12', lineHeight: 1.55 }}>{latestEvaluation.hindi_feedback}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <WordAssistModal
        isOpen={wordModalOpen}
        onClose={() => setWordModalOpen(false)}
        initialWord={wordToExplain}
        questionContext={currentQuestion?.question_text || ''}
        topic={currentQuestion?.topic || ''}
        assistanceMode={assistanceMode}
      />
    </div>
  );
};

export default LiveMockInterview;

