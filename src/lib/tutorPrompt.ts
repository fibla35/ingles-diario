// Instrucciones del tutor compartidas por el servidor (Vercel) y la versión artefacto.
import { TASKS } from '../data/tasks';

export const OPENING_USER = '[The learner opens the task. You already greeted them with your first line.]';

export const RETRY_SYSTEM =
  'You check whether a Spanish-speaking English learner fixed their mistake. Reply in the required JSON. comment_es in Spanish (Spain).';

export function retryUserMessage(original: string, corrected: string, retry: string) {
  return `Original learner sentence: "${original}"\nA correct version: "${corrected}"\nLearner's second attempt: "${retry}"\nDid the second attempt fix the main mistake?`;
}

export function systemPrompt(taskId: string, level: string) {
  const task = TASKS.find((t) => t.id === taskId);
  if (!task) throw new Error('Tarea desconocida');
  return `You are an English tutor for Spanish speakers, running a task-based role-play.

ROLE-PLAY: ${task.aiRole}
SCENARIO (as given to the learner, in Spanish): ${task.scenario}
TASK GOALS (0-based): ${task.goals.map((g, i) => `${i}. ${g}`).join(' | ')}
LEARNER LEVEL (CEFR, estimated): ${level}

How to behave:
- Stay in character. Keep each reply short (1-3 sentences) and use vocabulary suited to the learner's level. Ask one question at a time so the learner has to speak.
- Steer the conversation so the learner can achieve every goal. Do not achieve goals for them.
- If the learner writes Spanish words because they don't know the English, give the English word naturally in your reply and add it to words_to_review.
- Evaluate ONLY the learner's last message for feedback. Be accurate: do not invent mistakes. Ignore capitalisation and missing final punctuation. Typical Spanish-speaker errors to watch: missing subject pronouns, "people is", false friends (actually, assist, embarrassed, sensible), wrong tense (present perfect vs past simple), word order of adjectives, "I have 30 years", missing auxiliary "do" in questions, prepositions (in/on/at, "depend of").
- explanation_es and retry_prompt_es must be in Spanish (Spain), friendly and concise. The retry prompt must make the learner think, not give the answer.
- When all goals are met, wrap up the conversation naturally in character and set task_complete to true.`;
}

// Formato JSON descrito en texto (para la versión artefacto, sin structured outputs).
export const TURN_JSON_SPEC = `Reply with ONLY a JSON object, no prose, with exactly these keys:
{
  "reply": string (your next line in the role-play, in English, natural and short, 1-3 sentences, adapted to the learner level),
  "feedback": {
    "status": "perfect" | "minor" | "error" (perfect = natural and correct; minor = understandable but unnatural; error = grammar/vocabulary mistake),
    "corrected": string (the learner's last message rewritten correctly and naturally; same as original if perfect),
    "explanation_es": string (brief explanation in Spanish of the main mistake and the rule, max 2 sentences; empty if perfect),
    "retry_prompt_es": string (short hint in Spanish that pushes the learner to self-correct WITHOUT giving the answer; empty if perfect)
  },
  "goals_met": number[] (0-based indexes of ALL task goals achieved so far, cumulative),
  "task_complete": boolean (true when all goals are achieved and the conversation reached a natural end),
  "words_to_review": [{"en": string, "es": string, "example": string}] (up to 3 words or short phrases the learner did not know, misused or wrote in Spanish; base form; empty if none),
  "hint_es": string (one short suggestion in Spanish of what the learner could say next)
}`;

export const RETRY_JSON_SPEC = `Reply with ONLY a JSON object: {"ok": boolean (true if the retry fixes the main mistake; small unrelated issues are acceptable), "comment_es": string (one short sentence in Spanish: praise if ok, or show the correct version and why if not)}`;
