import { getSettings } from './db';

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
  let res: Response;
  try {
    res = await fetch('/api/chat', {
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

export function chatTurn(taskId: string, level: string, messages: { role: 'user' | 'assistant'; content: string }[]) {
  return post<TurnResult>({ mode: 'turn', taskId, level, messages });
}

export function checkRetry(taskId: string, original: string, corrected: string, retry: string) {
  return post<RetryResult>({ mode: 'retry', taskId, level: '', messages: [], original, corrected, retry });
}
