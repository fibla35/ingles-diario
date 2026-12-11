// Voz: síntesis (TTS) y reconocimiento (STT).
// - Web/PWA: APIs del navegador (speechSynthesis / SpeechRecognition).
// - Artefacto de claude.ai: capacidades "tts" y "dictation" (el navegador las bloquea dentro del marco).
// - App Android: plugins nativos de Capacitor (el WebView no trae voz).
import { liveQuery } from 'dexie';
import { DEFAULT_SETTINGS, getSettings, type Settings } from './db';
import { IS_ARTIFACT, IS_NATIVE, claudeUse, type Dictation, type Tts } from './platform';

// Ajustes en caché para poder hablar de forma síncrona dentro del clic (iOS y algunos Android lo exigen).
let cachedSettings: Settings = DEFAULT_SETTINGS;
let settingsSub: { unsubscribe: () => void } | null = null;
let artifactTts: Tts | null = null;

/** Prepara la voz al arrancar la app. */
export function initSpeech() {
  if (!settingsSub) {
    settingsSub = liveQuery(() => getSettings()).subscribe({
      next: (s) => {
        cachedSettings = s;
      },
      error: () => {},
    });
  }
  if (IS_ARTIFACT) void claudeUse<Tts>('tts').then((t) => (artifactTts = t));
  void loadVoices();
}

let cachedVoices: SpeechSynthesisVoice[] = [];

function webTts() {
  try {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  } catch {
    return false;
  }
}

export function ttsSupported() {
  return IS_NATIVE || !!artifactTts || webTts();
}

/** Qué motor de voz se usa (para mostrarlo en Ajustes). */
export function ttsEngine(): 'native' | 'claude' | 'browser' | 'none' {
  if (IS_NATIVE) return 'native';
  if (artifactTts) return 'claude';
  return webTts() ? 'browser' : 'none';
}

export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (!webTts() || IS_NATIVE) return resolve([]);
    const get = () => speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('en'));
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
    setTimeout(() => {
      cachedVoices = get();
      resolve(cachedVoices);
    }, 1500);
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

function pickVoice(s: Settings): SpeechSynthesisVoice | undefined {
  const voices = cachedVoices.length ? cachedVoices : webTts() ? speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en')) : [];
  if (s.voiceURI) {
    const v = voices.find((x) => x.voiceURI === s.voiceURI);
    if (v) return v;
  }
  return [...voices].sort((a, b) => scoreVoice(b, s.accent) - scoreVoice(a, s.accent))[0];
}

export type SpeakResult = { ok: true } | { ok: false; error: string };
type SpeakOpts = { rate?: number; voice?: SpeechSynthesisVoice; onEnd?: () => void };

// Chrome descarta un enunciado si nadie guarda una referencia (lo recoge el GC antes de sonar).
let currentUtterance: SpeechSynthesisUtterance | null = null;
let speakSeq = 0;

/**
 * Lee un texto en inglés. Llamar directamente desde el clic: en el navegador la voz
 * empieza sin esperas para no perder el permiso del gesto del usuario.
 */
export function speak(text: string, opts: SpeakOpts = {}): Promise<SpeakResult> {
  const s = cachedSettings;
  const rate = opts.rate ?? s.speechRate;
  const seq = ++speakSeq;
  let ended = false;
  const finish = (r: SpeakResult) => {
    if (ended) return r;
    ended = true;
    if (seq === speakSeq) opts.onEnd?.();
    return r;
  };

  if (IS_NATIVE) {
    return import('@capacitor-community/text-to-speech')
      .then(({ TextToSpeech }) => TextToSpeech.speak({ text, lang: s.accent, rate, queueStrategy: 0 }))
      .then(() => finish({ ok: true }))
      .catch((e: unknown) => finish({ ok: false, error: (e as Error)?.message ?? 'tts' }));
  }

  if (artifactTts) {
    return artifactTts
      .speak(text, { rate: Math.min(1.5, Math.max(0.7, rate)), language: 'en' })
      .then(() => finish({ ok: true }))
      .catch((e: { code?: string }) => {
        // Si la voz de Claude no está disponible, probamos con la del navegador.
        if (e?.code === 'not_granted') artifactTts = null;
        if (e?.code === 'viewer_stopped' || e?.code === 'stopped') return finish({ ok: true });
        if (webTts() && seq === speakSeq) return speakWeb(text, s, rate, opts.voice).then(finish);
        return finish({ ok: false, error: e?.code ?? 'tts' });
      });
  }

  if (!webTts()) return Promise.resolve(finish({ ok: false, error: 'unsupported' }));
  return speakWeb(text, s, rate, opts.voice).then(finish);
}

function speakWeb(text: string, s: Settings, rate: number, voice?: SpeechSynthesisVoice): Promise<SpeakResult> {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    const v = voice ?? pickVoice(s);
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    } else u.lang = s.accent;
    u.rate = rate;
    u.volume = 1;
    currentUtterance = u;
    let done = false;
    // Algunos Android nunca disparan "end": damos por terminado tras una estimación generosa.
    const guard = setTimeout(() => end({ ok: true }), 2500 + text.length * 120 / Math.max(rate, 0.5));
    function end(r: SpeakResult) {
      if (done) return;
      done = true;
      clearTimeout(guard);
      if (currentUtterance === u) currentUtterance = null;
      resolve(r);
    }
    u.onend = () => end({ ok: true });
    u.onerror = (e) => end(e.error === 'interrupted' || e.error === 'canceled' ? { ok: true } : { ok: false, error: e.error });
    const busy = synth.speaking || synth.pending;
    if (busy) synth.cancel();
    if (synth.paused) synth.resume();
    // En Chrome Android, hablar justo después de cancel() a veces no suena: esperamos un instante.
    if (busy) setTimeout(() => synth.speak(u), 60);
    else synth.speak(u);
  });
}

export function stopSpeaking() {
  speakSeq++;
  if (IS_NATIVE) {
    void import('@capacitor-community/text-to-speech').then(({ TextToSpeech }) => TextToSpeech.stop()).catch(() => {});
    return;
  }
  if (artifactTts) {
    try {
      void Promise.resolve(artifactTts.stop()).catch(() => {});
    } catch {
      /* nada */
    }
  }
  if (webTts()) speechSynthesis.cancel();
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

let nativeStt = false;

export function initDictation(): Promise<boolean> {
  if (IS_NATIVE) {
    if (!dictationReady) {
      dictationReady = import('@capacitor-community/speech-recognition')
        .then(({ SpeechRecognition }) => SpeechRecognition.available())
        .then((r) => (nativeStt = r.available))
        .catch(() => false);
    }
    return dictationReady;
  }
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
  if (IS_NATIVE) return nativeStt;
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
  if (IS_NATIVE) return listenNative(onText, onEnd);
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

async function listenNative(onText: (text: string, final: boolean) => void, onEnd: (err?: string) => void): Promise<Listener | null> {
  const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
  try {
    const perm = await SpeechRecognition.requestPermissions();
    if (perm.speechRecognition !== 'granted') {
      onEnd('permiso denegado');
      return null;
    }
    await SpeechRecognition.removeAllListeners();
    let last = '';
    let ended = false;
    const end = (err?: string) => {
      if (ended) return;
      ended = true;
      void SpeechRecognition.removeAllListeners();
      onEnd(err);
    };
    await SpeechRecognition.addListener('partialResults', (d) => {
      last = d.matches?.[0] ?? last;
      onText(last, false);
    });
    await SpeechRecognition.addListener('listeningState', (d) => {
      if (d.status === 'stopped') {
        if (last) onText(last, true);
        end();
      }
    });
    SpeechRecognition.start({ language: cachedSettings.accent, partialResults: true, popup: false, maxResults: 1 }).catch((e: Error) => end(e.message));
    return {
      stop: () => {
        void SpeechRecognition.stop().catch(() => {});
      },
    };
  } catch (e) {
    onEnd((e as Error).message);
    return null;
  }
}
