import { IS_ARTIFACT, claudeUse, type Dictation } from './platform';
// Voz: síntesis (TTS) y reconocimiento (STT) con las APIs del navegador. Sin coste.
import { getSettings } from './db';

let cachedVoices: SpeechSynthesisVoice[] = [];

export function ttsSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (!ttsSupported()) return resolve([]);
    const get = () => speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
    const v = get();
    if (v.length) {
      cachedVoices = v;
      return resolve(v);
    }
    const handler = () => {
      cachedVoices = get();
      resolve(cachedVoices);
    };
    speechSynthesis.addEventListener('voiceschanged', handler, { once: true });
    setTimeout(() => resolve(get()), 1500);
  });
}

export function englishVoices() {
  return cachedVoices;
}

function scoreVoice(v: SpeechSynthesisVoice, accent: string) {
  let s = 0;
  if (v.lang.replace('_', '-') === accent) s += 10;
  if (/natural|neural|premium|enhanced|google/i.test(v.name)) s += 5;
  if (v.localService) s += 1;
  return s;
}

async function pickVoice(): Promise<SpeechSynthesisVoice | undefined> {
  const s = await getSettings();
  const voices = cachedVoices.length ? cachedVoices : await loadVoices();
  if (s.voiceURI) {
    const v = voices.find((x) => x.voiceURI === s.voiceURI);
    if (v) return v;
  }
  return [...voices].sort((a, b) => scoreVoice(b, s.accent) - scoreVoice(a, s.accent))[0];
}

export async function speak(text: string, opts: { rate?: number; voice?: SpeechSynthesisVoice; onEnd?: () => void } = {}) {
  if (!ttsSupported()) return;
  speechSynthesis.cancel();
  const s = await getSettings();
  const u = new SpeechSynthesisUtterance(text);
  const v = opts.voice ?? (await pickVoice());
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  } else u.lang = s.accent;
  u.rate = opts.rate ?? s.speechRate;
  if (opts.onEnd) {
    u.onend = opts.onEnd;
    u.onerror = opts.onEnd;
  }
  speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (ttsSupported()) speechSynthesis.cancel();
}

// --- Reconocimiento de voz ---
type SR = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function getSR(): (new () => SR) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

// En el artefacto, el micrófono del navegador está bloqueado: se usa la capacidad "dictation".
let dictation: Dictation | null = null;
let dictationReady: Promise<boolean> | null = null;
let dictHandlers: { onText: (t: string, final: boolean) => void; onEnd: (err?: string) => void } | null = null;
let dictFinal = '';

export function initDictation(): Promise<boolean> {
  if (!IS_ARTIFACT) return Promise.resolve(sttSupported());
  if (!dictationReady) {
    dictationReady = claudeUse<Dictation>('dictation').then((d) => {
      dictation = d;
      if (!d) return false;
      d.onPartial(({ text }) => dictHandlers?.onText((dictFinal + ' ' + text).trim(), false));
      d.onFinal(({ text }) => {
        dictFinal = (dictFinal + ' ' + text).trim();
        dictHandlers?.onText(dictFinal, true);
      });
      d.onState(({ state, reason }) => {
        if (state === 'idle') {
          const h = dictHandlers;
          dictHandlers = null;
          h?.onEnd(reason && !['stopped', 'viewer_stopped', 'hidden'].includes(reason) ? reason : undefined);
        }
      });
      return true;
    });
  }
  return dictationReady;
}

export function sttSupported() {
  if (IS_ARTIFACT) return !!dictation;
  return typeof window !== 'undefined' && !!getSR();
}

export interface Listener {
  stop: () => void;
}

export async function listen(onText: (text: string, final: boolean) => void, onEnd: (err?: string) => void): Promise<Listener | null> {
  if (IS_ARTIFACT) {
    const d = dictation;
    if (!d) return null;
    // start() debe llamarse directamente desde el clic, sin nada esperado antes.
    dictFinal = '';
    dictHandlers = { onText, onEnd };
    const started = d.start();
    try {
      await started;
    } catch (e) {
      dictHandlers = null;
      const code = (e as { code?: string }).code;
      onEnd(code === 'not_granted' ? 'permiso denegado' : code === 'dismissed' ? 'aborted' : (e as Error).message);
      return null;
    }
    return { stop: () => void d.stop() };
  }
  const Ctor = getSR();
  if (!Ctor) return null;
  const s = await getSettings();
  const rec = new Ctor();
  rec.lang = s.accent;
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  rec.onresult = (e) => {
    let text = '';
    let final = false;
    for (let i = 0; i < e.results.length; i++) {
      text += e.results[i][0].transcript;
      if (e.results[i].isFinal) final = true;
    }
    onText(text, final);
  };
  rec.onerror = (e) => onEnd(e.error);
  rec.onend = () => onEnd();
  rec.start();
  return { stop: () => rec.stop() };
}
