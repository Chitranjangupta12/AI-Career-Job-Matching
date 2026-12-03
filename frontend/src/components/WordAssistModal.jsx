import React, { useState, useEffect } from 'react';
import { interviewAPI } from '../services/api';
import { X, Volume2, Languages, BookOpen, Sparkles, AlertCircle, Search } from 'lucide-react';
import { getAvailableVoices, selectHindiVoice, speakUtterance, stopSpeech } from '../utils/voiceEngine';

const WordAssistModal = ({
  isOpen,
  onClose,
  initialWord = '',
  questionContext = '',
  topic = 'Software Engineering',
  assistanceMode = 'English + Hindi Explanation',
}) => {
  const [wordInput, setWordInput] = useState(initialWord);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hindiVoiceNotice, setHindiVoiceNotice] = useState('');

  const fetchExplanation = async (targetWord) => {
    const clean = (targetWord || '').trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    setHindiVoiceNotice('');
    try {
      const res = await interviewAPI.explainWord({
        word: clean,
        question_context: questionContext,
        topic,
        assistance_mode: assistanceMode,
      });
      setResult(res.data.data.explanation);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to generate word explanation.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setWordInput(initialWord);
      if (initialWord) {
        fetchExplanation(initialWord);
      } else {
        setResult(null);
      }
    } else {
      stopSpeech();
    }
  }, [isOpen, initialWord]);

  if (!isOpen) return null;

  const handleSearch = (e) => {
    e.preventDefault();
    fetchExplanation(wordInput);
  };

  const handleListenHindi = () => {
    if (!result) return;
    const voices = getAvailableVoices();
    const hi = selectHindiVoice(voices);
    const spokenContent = `${result.hindi_meaning} ${result.hindi_explanation}`;
    if (!hi.available) {
      setHindiVoiceNotice('No dedicated Hindi (hi-IN) voice detected on this device; using default browser voice fallback.');
    } else {
      setHindiVoiceNotice(`Speaking with Hindi voice: ${hi.voice.name}`);
    }
    speakUtterance(spokenContent, {
      voice: hi.voice,
      lang: 'hi-IN',
      rate: 0.94,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '680px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ padding: '0.45rem', borderRadius: '8px', background: '#eef2ff', color: '#4f46e5' }}>
              <Languages size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
                Understand in Hindi / Explain This Word
              </h2>
              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Contextual software & interview meaning ({topic})
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
            <X size={16} />
          </button>
        </div>

        {/* Search / Custom Word Input */}
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
          <input
            type="text"
            className="form-input"
            value={wordInput}
            onChange={(e) => setWordInput(e.target.value)}
            placeholder="Enter or select any difficult word (e.g. Scalability, Asynchronous, Middleware)"
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
            <Search size={15} />
            <span>{loading ? 'Explaining...' : 'Explain'}</span>
          </button>
        </form>

        {/* Quick Technical Terms Detected in Context */}
        {result?.matched_terms_in_context?.length > 0 && (
          <div style={{ marginBottom: '1rem' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
              Technical / Key Terms Found in Question:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {result.matched_terms_in_context.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setWordInput(term);
                    fetchExplanation(term);
                  }}
                  className="badge badge-primary"
                  style={{ border: 'none', cursor: 'pointer' }}
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#fef2f2', color: '#991b1b', fontSize: '0.86rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {loading && (
          <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
            Loading contextual explanation...
          </div>
        )}

        {!loading && result && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                  Word / Phrase
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#4f46e5' }}>{result.word}</div>
                <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '0.15rem' }}>
                  <strong>Pronunciation:</strong> {result.pronunciation}
                </div>
              </div>

              <button type="button" onClick={handleListenHindi} className="btn btn-primary btn-sm">
                <Volume2 size={15} />
                <span>Listen to Hindi Explanation</span>
              </button>
            </div>

            {hindiVoiceNotice && (
              <div style={{ fontSize: '0.8rem', color: '#1e40af', background: '#eff6ff', padding: '0.55rem 0.85rem', borderRadius: '6px' }}>
                {hindiVoiceNotice}
              </div>
            )}

            <div style={{ padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                Simple English Meaning
              </div>
              <div style={{ fontSize: '0.92rem', color: '#0f172a', lineHeight: 1.5 }}>
                {result.simple_english_meaning}
              </div>
            </div>

            {assistanceMode !== 'English Only' && (
              <>
                <div style={{ padding: '0.85rem', borderRadius: '8px', background: '#fffbeb', border: '1px solid #fde68a' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#92400e', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                    Hindi Meaning (सरल हिंदी अर्थ)
                  </div>
                  <div style={{ fontSize: '0.95rem', color: '#78350f', fontWeight: 600, lineHeight: 1.55 }}>
                    {result.hindi_meaning}
                  </div>
                </div>

                <div style={{ padding: '0.85rem', borderRadius: '8px', background: '#eef2ff', border: '1px solid #c7d2fe' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#3730a3', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                    Explanation in Simple Hindi (सरल भाषा में समझें)
                  </div>
                  <div style={{ fontSize: '0.92rem', color: '#1e1b4b', lineHeight: 1.6 }}>
                    {result.hindi_explanation}
                  </div>
                </div>
              </>
            )}

            <div style={{ padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#065f46', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                Practical Example
              </div>
              <div style={{ fontSize: '0.9rem', color: '#0f172a', lineHeight: 1.5 }}>
                {result.practical_example}
              </div>
            </div>

            <div style={{ padding: '0.85rem', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#4f46e5', textTransform: 'uppercase', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <BookOpen size={13} />
                <span>How It Is Used in an Interview</span>
              </div>
              <div style={{ fontSize: '0.9rem', color: '#1e293b', fontStyle: 'italic' }}>
                {result.interview_usage}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default WordAssistModal;
