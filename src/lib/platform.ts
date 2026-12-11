// Detección de la versión "artefacto" (página publicada en claude.ai) y acceso a sus capacidades.
export const IS_ARTIFACT = import.meta.env.VITE_TARGET === 'artifact';
/** App Android (Capacitor): voz y micrófono nativos. */
export const IS_NATIVE = import.meta.env.VITE_TARGET === 'apk';

/** true cuando IndexedDB no está disponible y los datos solo viven en memoria. */
export const storage = { memoryOnly: false };

/** IndexedDB sustituto (en memoria) cuando el navegador no deja usar el real. */
export const idbOverride: { indexedDB?: IDBFactory; IDBKeyRange?: typeof IDBKeyRange } = {};

type ClaudeGlobal = { use: (name: string) => Promise<unknown> };

export async function claudeUse<T>(name: string): Promise<T | null> {
  const c = (window as unknown as { claude?: ClaudeGlobal }).claude;
  if (!c?.use) return null;
  try {
    return ((await c.use(name)) as T) ?? null;
  } catch {
    return null;
  }
}

export interface SampleFn {
  (input: string | { role: 'user' | 'assistant'; content: string }[], opts?: Record<string, unknown>): Promise<{ text: string }>;
  json: (input: string | { role: 'user' | 'assistant'; content: string }[], opts?: Record<string, unknown>) => Promise<unknown>;
}

export interface Dictation {
  start: () => Promise<void>;
  stop: () => Promise<void>;
  onPartial: (cb: (e: { text: string }) => void) => unknown;
  onFinal: (cb: (e: { text: string }) => void) => unknown;
  onState: (cb: (e: { state: string; reason?: string }) => void) => unknown;
}

export interface Downloads {
  save: (f: { filename: string; data: string | Blob }) => Promise<unknown>;
}

export interface Tts {
  speak: (text: string, opts?: { rate?: number; language?: string; voice?: string }) => Promise<void>;
  stop: () => unknown;
}
