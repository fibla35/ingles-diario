import { getSettings } from './db';
import { IS_ARTIFACT, IS_NATIVE, claudeUse, type SampleFn } from './platform';
import { OPENING_USER, RETRY_JSON_SPEC, RETRY_SYSTEM, TURN_JSON_SPEC, retryUserMessage, systemPrompt } from './tutorPrompt';

export interface TurnResult {
  reply: string;
  feedback: { status: 'perfect' | 'minor' | 'error'; corrected: string; explanation_es: string; retry_prompt_es: string };
  goals_met: number[];
  task_complete: boolean;
  words_to_review: { en: string; es: string; example: string }[];
  hint_es: string;
}

export interface RetryResult {
  ok: boolean;
  comment_es: string;
}

async function post<T>(body: unknown): Promise<T> {
  const s = await getSettings();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Estás sin conexión. Las palabras, el repaso y la lectura funcionan igual; la conversación con IA necesita internet.');
  }
  let url = '/api/chat';
  if (IS_NATIVE) {
    const base = s.apiBase.trim().replace(/\/+$/, '');
    if (!base) throw new Error('Para conversar con la IA, indica la dirección del servidor en Ajustes.');
    url = base + '/api/chat';
  }
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-access-code': s.accessCode },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Sin conexión. La conversación con IA necesita internet.');
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
  return json as T;
}

type Msg = { role: 'user' | 'assistant'; content: string };

// --- Versión artefacto: la IA se pide a Claude con la cuenta de quien usa la página ---
async function sampleJson<T>(input: Msg[]): Promise<T> {
  const sample = await claudeUse<SampleFn>('sample');
  if (!sample) throw new Error('La conversación con IA no está disponible en esta vista. Abre el artefacto en claude.ai.');
  try {
    return (await sample.json(input, { cache: false, modelTier: 'default' })) as T;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'not_granted') throw new Error('No se dio permiso para usar Claude. Recarga la página y acepta el aviso para conversar con la IA.');
    if (code === 'rate_limited') throw new Error('Has hecho muchas peticiones seguidas. Espera un minuto y vuelve a intentarlo.');
    if (code === 'invalid_json') throw new Error('La IA respondió en un formato inesperado. Vuelve a enviar el mensaje.');
    throw new Error('Error al hablar con la IA: ' + ((e as Error).message ?? 'desconocido'));
  }
}

function artifactTurn(taskId: string, level: string, messages: Msg[]): Promise<TurnResult> {
  const msgs = messages.slice(-24).map((m) => ({ ...m }));
  const intro = `${systemPrompt(taskId, level)}\n\n${TURN_JSON_SPEC}\n\nThe conversation follows. After each learner message, answer with the JSON object only.`;
  if (msgs[0]?.role === 'assistant') msgs.unshift({ role: 'user', content: OPENING_USER });
  // Las instrucciones van en el primer turno de usuario (no hay rol de sistema).
  msgs[0] = { role: 'user', content: `${intro}\n\n${msgs[0].content}` };
  return sampleJson<TurnResult>(msgs).then(normalizeTurn);
}

function normalizeTurn(r: Partial<TurnResult>): TurnResult {
  const fb: Partial<TurnResult['feedback']> = r.feedback ?? {};
  return {
    reply: String(r.reply ?? ''),
    feedback: {
      status: fb.status === 'error' || fb.status === 'minor' ? fb.status : 'perfect',
      corrected: String(fb.corrected ?? ''),
      explanation_es: String(fb.explanation_es ?? ''),
      retry_prompt_es: String(fb.retry_prompt_es ?? ''),
    },
    goals_met: Array.isArray(r.goals_met) ? r.goals_met.filter((n) => Number.isInteger(n)) : [],
    task_complete: !!r.task_complete,
    words_to_review: Array.isArray(r.words_to_review)
      ? r.words_to_review.filter((w) => w && typeof w.en === 'string').slice(0, 3).map((w) => ({ en: w.en, es: String(w.es ?? ''), example: String(w.example ?? '') }))
      : [],
    hint_es: String(r.hint_es ?? ''),
  };
}

export function chatTurn(taskId: string, level: string, messages: Msg[]) {
  if (IS_ARTIFACT) return artifactTurn(taskId, level, messages);
  return post<TurnResult>({ mode: 'turn', taskId, level, messages });
}

export function checkRetry(taskId: string, original: string, corrected: string, retry: string) {
  if (IS_ARTIFACT) {
    return sampleJson<RetryResult>([
      { role: 'user', content: `${RETRY_SYSTEM}\n${RETRY_JSON_SPEC}\n\n${retryUserMessage(original, corrected, retry)}` },
    ]).then((r) => ({ ok: !!r.ok, comment_es: String(r.comment_es ?? '') }));
  }
  return post<RetryResult>({ mode: 'retry', taskId, level: '', messages: [], original, corrected, retry });
}
