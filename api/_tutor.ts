// Lógica del tutor de conversación con IA (Claude). Se ejecuta solo en el servidor:
// la clave de API nunca llega al navegador.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { systemPrompt, RETRY_SYSTEM, retryUserMessage, OPENING_USER } from '../src/lib/tutorPrompt';

const MODEL = process.env.TUTOR_MODEL || 'claude-opus-5-5';

const TurnSchema = z.object({
  reply: z.string().describe('Your next line in the role-play, in English, natural and short (1-3 sentences), adapted to the learner level.'),
  feedback: z.object({
    status: z.enum(['perfect', 'minor', 'error']).describe('perfect = natural and correct; minor = understandable but unnatural wording; error = grammar/vocabulary mistake'),
    corrected: z.string().describe("The learner's last message rewritten correctly and naturally. Same as original if perfect."),
    explanation_es: z.string().describe('Brief explanation in Spanish of the main mistake(s) and the rule, max 2 sentences. Empty if perfect.'),
    retry_prompt_es: z.string().describe('A short hint in Spanish that pushes the learner to self-correct WITHOUT giving the full answer (e.g. "Revisa el tiempo verbal de went"). Empty if perfect.'),
  }),
  goals_met: z.array(z.number().int()).describe('Indexes (0-based) of ALL task goals the learner has achieved so far in the conversation, cumulative.'),
  task_complete: z.boolean().describe('True when all goals are achieved and the conversation reached a natural end.'),
  words_to_review: z
    .array(z.object({ en: z.string(), es: z.string(), example: z.string() }))
    .describe('Up to 3 English words or short phrases the learner did not know, misused or wrote in Spanish. Base form. Empty if none.'),
  hint_es: z.string().describe('One short suggestion in Spanish of what the learner could say next to advance the task.'),
});

export type TurnResult = z.infer<typeof TurnSchema>;

const RetrySchema = z.object({
  ok: z.boolean().describe('True if the retry fixes the main mistake (small unrelated issues are acceptable).'),
  comment_es: z.string().describe('One short sentence in Spanish: praise if ok, or show the correct version and why if not.'),
});

export type RetryResult = z.infer<typeof RetrySchema>;

export interface ChatRequest {
  mode: 'turn' | 'retry';
  taskId: string;
  level: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  original?: string;
  corrected?: string;
  retry?: string;
}

let client: Anthropic | null = null;
function getClient() {
  if (!client) client = new Anthropic();
  return client;
}

export async function runTurn(req: ChatRequest): Promise<TurnResult> {
  const msgs = req.messages.slice(-24).map((m) => ({ role: m.role, content: m.content }));
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') throw new Error('El último mensaje debe ser del usuario');
  // La API exige que el primer mensaje sea del usuario: anteponemos el arranque de la tarea.
  if (msgs[0].role === 'assistant') msgs.unshift({ role: 'user', content: OPENING_USER });
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaZodOutputFormat(TurnSchema) },
    system: systemPrompt(req.taskId, req.level),
    messages: msgs,
  });
  if (response.stop_reason === 'refusal' || !response.parsed_output) {
    throw new Error('El tutor no ha podido responder a ese mensaje. Prueba a reformularlo.');
  }
  return response.parsed_output;
}

export async function runRetry(req: ChatRequest): Promise<RetryResult> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 800,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaZodOutputFormat(RetrySchema) },
    system: RETRY_SYSTEM,
    messages: [
      {
        role: 'user',
        content: retryUserMessage(req.original ?? '', req.corrected ?? '', req.retry ?? ''),
      },
    ],
  });
  if (!response.parsed_output) throw new Error('No se pudo comprobar el intento.');
  return response.parsed_output;
}

export async function handleChat(body: unknown, accessCode: string | undefined): Promise<{ status: number; json: unknown }> {
  const required = process.env.APP_ACCESS_CODE;
  if (required && accessCode !== required) {
    return { status: 401, json: { error: 'Código de acceso incorrecto. Revísalo en Ajustes.' } };
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return { status: 503, json: { error: 'Falta configurar la clave de la IA (ANTHROPIC_API_KEY) en el servidor.' } };
  }
  const req = body as ChatRequest;
  try {
    if (req.mode === 'retry') return { status: 200, json: await runRetry(req) };
    return { status: 200, json: await runTurn(req) };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { status: 503, json: { error: 'La clave de la IA no es válida.' } };
    if (e instanceof Anthropic.RateLimitError) return { status: 429, json: { error: 'Demasiadas peticiones. Espera un momento.' } };
    if (e instanceof Anthropic.APIError) return { status: 502, json: { error: `Error del servicio de IA (${e.status}).` } };
    return { status: 500, json: { error: e instanceof Error ? e.message : 'Error desconocido' } };
  }
}
