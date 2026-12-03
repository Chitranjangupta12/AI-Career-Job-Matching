/**
 * Browser Speech Synthesis & Voice Discovery Utility
 * Prioritizes Indian English (en-IN) and Hindi (hi-IN) voices using actual device metadata.
 * Never hardcodes OS-specific voices; notifies transparently if en-IN or hi-IN is unavailable.
 */

const FEMALE_HINT_NAMES = [
  'neerja', 'heera', 'veena', 'sangeeta', 'lekha', 'aditi', 'raveena', 'kalpana',
  'swara', 'ananya', 'kavya', 'female', 'woman', 'priya',
];

const MALE_HINT_NAMES = [
  'prabhat', 'ravi', 'rishi', 'madhur', 'hemant', 'arjun', 'kabir', 'male', 'man',
];

export const SPEECH_SPEEDS = {
  slow: 0.8,
  normal: 0.98,
  fast: 1.18,
};

/**
 * Formats technical abbreviations and notation so TTS pronounces them clearly.
 */
export function normalizeTextForSpeech(text = '') {
  return String(text)
    .replace(/\bSQL\b/g, 'S Q L')
    .replace(/\bREST\b/g, 'rest')
    .replace(/\bAPI\b/g, 'A P I')
    .replace(/\bAPIs\b/g, 'A P Is')
    .replace(/\bJWT\b/g, 'J W T')
    .replace(/\bJWTs\b/g, 'J W Ts')
    .replace(/\bCRUD\b/g, 'crud')
    .replace(/\bOOP\b/g, 'object oriented programming')
    .replace(/\bHTTP\b/g, 'H T T P')
    .replace(/\bCSS\b/g, 'C S S')
    .replace(/\bDOM\b/g, 'dom')
    .replace(/\bUI\/UX\b/gi, 'U I and U X')
    .replace(/\bCI\/CD\b/gi, 'C I C D')
    .replace(/\bO\(1\)/g, 'Big O of 1')
    .replace(/\bO\(n\)/gi, 'Big O of n')
    .replace(/\bO\(log\s*n\)/gi, 'Big O of log n')
    .replace(/\bO\(n\^2\)/gi, 'Big O of n squared')
    .replace(/\bO\(V\+E\)/g, 'Big O of V plus E')
    .replace(/\basync\/await\b/gi, 'async await');
}

export function getAvailableVoices() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices() || [];
}

function classifyGender(voiceName = '') {
  const lower = voiceName.toLowerCase();
  if (FEMALE_HINT_NAMES.some((k) => lower.includes(k))) return 'female';
  if (MALE_HINT_NAMES.some((k) => lower.includes(k))) return 'male';
  return 'neutral';
}

/**
 * Selects the best matching English voice, strictly preferring Indian English (en-IN)
 * over US/UK English whenever any en-IN voice exists on the user's device.
 */
export function selectEnglishVoice(voices, preference = 'Device Default', explicitVoiceURI = '') {
  if (!voices || voices.length === 0) {
    return {
      voice: null,
      indianVoiceAvailable: false,
      notice: 'Speech synthesis voices are unavailable in this browser.',
    };
  }

  if (explicitVoiceURI) {
    const exact = voices.find((v) => v.voiceURI === explicitVoiceURI);
    if (exact) {
      const isEnIn = exact.lang.toLowerCase().replace('_', '-').startsWith('en-in');
      return {
        voice: exact,
        indianVoiceAvailable: isEnIn,
        notice: isEnIn
          ? `Using Indian English voice: ${exact.name} (${exact.lang})`
          : `Selected voice "${exact.name}" (${exact.lang}) is not an Indian English (en-IN) voice.`,
      };
    }
  }

  const enInVoices = voices.filter((v) => {
    const lang = (v.lang || '').toLowerCase().replace('_', '-');
    const name = (v.name || '').toLowerCase();
    return lang === 'en-in' || lang.startsWith('en-in-') || (lang.startsWith('en') && name.includes('india'));
  });

  if (enInVoices.length > 0) {
    // Prefer Google / Microsoft natural Indian voices
    const ranked = [...enInVoices].sort((a, b) => {
      const scoreVoice = (v) => {
        let s = 0;
        const n = v.name.toLowerCase();
        if (n.includes('natural') || n.includes('google') || n.includes('microsoft')) s += 3;
        if (preference === 'Indian Female Voice' && classifyGender(v.name) === 'female') s += 5;
        if (preference === 'Indian Male Voice' && classifyGender(v.name) === 'male') s += 5;
        return s;
      };
      return scoreVoice(b) - scoreVoice(a);
    });

    const chosen = ranked[0];
    return {
      voice: chosen,
      indianVoiceAvailable: true,
      notice: `Indian English (en-IN) voice active: ${chosen.name}`,
    };
  }

  // Fallback only if no en-IN voice is installed on the device
  const fallbackEnglish =
    voices.find((v) => (v.lang || '').toLowerCase().startsWith('en')) || voices[0];

  return {
    voice: fallbackEnglish || null,
    indianVoiceAvailable: false,
    notice: fallbackEnglish
      ? `No Indian English (en-IN) voice was detected on your device/browser. Falling back to ${fallbackEnglish.name} (${fallbackEnglish.lang}). To hear Indian English, enable an English (India) voice in your OS/browser settings.`
      : 'No English speech synthesis voice detected on your device.',
  };
}

export function selectHindiVoice(voices) {
  if (!voices || voices.length === 0) {
    return { voice: null, available: false };
  }
  const hiVoices = voices.filter((v) => {
    const lang = (v.lang || '').toLowerCase().replace('_', '-');
    const name = (v.name || '').toLowerCase();
    return lang.startsWith('hi') || name.includes('hindi');
  });

  if (hiVoices.length > 0) {
    return { voice: hiVoices[0], available: true };
  }
  return { voice: null, available: false };
}

export function speakUtterance(text, { voice = null, lang = 'en-IN', rate = SPEECH_SPEEDS.normal, onStart, onEnd, onError } = {}) {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) {
    if (onError) onError('Speech synthesis is not supported in this browser.');
    return null;
  }

  window.speechSynthesis.cancel();
  const preparedText = lang.startsWith('en') ? normalizeTextForSpeech(text) : text;
  const utterance = new SpeechSynthesisUtterance(preparedText);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang || lang;
  } else {
    utterance.lang = lang;
  }
  utterance.rate = rate;
  utterance.pitch = 1.0;

  if (onStart) utterance.onstart = onStart;
  if (onEnd) utterance.onend = onEnd;
  if (onError) utterance.onerror = onError;

  window.speechSynthesis.speak(utterance);
  return utterance;
}

export function pauseSpeech() {
  if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.speaking) {
    window.speechSynthesis.pause();
  }
}

export function resumeSpeech() {
  if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }
}

export function stopSpeech() {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}
