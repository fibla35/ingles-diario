// Planificación del bucle diario y estadísticas.
import { db, todayKey, type DayLogRow } from './db';
import { WORDS } from './vocab';
import { TEXTS, type GradedText } from '../data/texts';
import { TASKS, type ChatTask } from '../data/tasks';
import { coverageOf, knownSet } from './coverage';
import { cefrFromWords } from './vocab';

/** Siguientes palabras por frecuencia que el usuario aún no tiene. */
export async function nextNewWords(n: number): Promise<string[]> {
  const have = new Set((await db.words.toCollection().primaryKeys()) as string[]);
  const out: string[] = [];
  for (const w of WORDS) {
    if (!have.has(w.id)) out.push(w.id);
    if (out.length >= n) break;
  }
  return out;
}

export async function learnedToday(): Promise<number> {
  const d = await db.days.get(todayKey());
  return d?.newWords ?? 0;
}

export interface TextChoice {
  text: GradedText;
  coverage: number;
  newWords: number;
  read: number;
}

/** Textos ordenados por idoneidad: cobertura 95-98% ideal, no leídos primero. */
export async function rankTexts(): Promise<TextChoice[]> {
  const known = await knownSet();
  const progress = new Map((await db.texts.toArray()).map((p) => [p.textId, p.timesRead]));
  const items = TEXTS.map((t) => {
    const c = coverageOf(t.sentences.map((s) => s[0]), known, t.glossary);
    return { text: t, coverage: c.coverage, newWords: c.unknownLemmas.length + c.unknownOther.length, read: progress.get(t.id) ?? 0 };
  });
  const score = (x: TextChoice) => {
    const target = 0.965;
    let s = -Math.abs(x.coverage - target) * 10;
    if (x.coverage < 0.9) s -= 3;
    s -= x.read * 2;
    return s;
  };
  return items.sort((a, b) => score(b) - score(a));
}

export async function knownCounts() {
  const known = await db.words.where('status').equals('known').count();
  const learning = await db.words.where('status').equals('learning').count();
  return { known, learning, total: known + learning };
}

export async function estimatedLevel(): Promise<string> {
  const { total } = await knownCounts();
  return cefrFromWords(total);
}

const LEVEL_ORDER = ['A1', 'A2', 'B1', 'B2'] as const;

export async function recommendedTask(): Promise<ChatTask> {
  const { total } = await knownCounts();
  const lvl = total < 750 ? 'A1' : total < 1300 ? 'A2' : total < 2000 ? 'B1' : 'B2';
  const done = new Set((await db.chats.filter((c) => c.completed).toArray()).map((c) => c.taskId));
  const idx = LEVEL_ORDER.indexOf(lvl);
  const candidates = TASKS.filter((t) => LEVEL_ORDER.indexOf(t.level) <= idx && !done.has(t.id));
  const sameLevel = candidates.filter((t) => t.level === lvl);
  return sameLevel[0] ?? candidates[candidates.length - 1] ?? TASKS.filter((t) => t.level === lvl)[0] ?? TASKS[0];
}

/** Racha: días consecutivos (hasta hoy o ayer) con al menos 1 repaso o actividad. */
export async function streak(): Promise<number> {
  const days = await db.days.toArray();
  const active = new Set(days.filter((d) => d.reviews > 0 || d.newWords > 0 || d.textsRead > 0 || d.chatTurns > 0).map((d) => d.date));
  let n = 0;
  const d = new Date();
  if (!active.has(todayKey(d))) d.setDate(d.getDate() - 1);
  while (active.has(todayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export async function lastNDays(n: number): Promise<DayLogRow[]> {
  const out: DayLogRow[] = [];
  const d = new Date();
  d.setDate(d.getDate() - (n - 1));
  for (let i = 0; i < n; i++) {
    const key = todayKey(d);
    out.push((await db.days.get(key)) ?? { date: key, seconds: 0, reviews: 0, newWords: 0, textsRead: 0, chatTurns: 0, steps: {} });
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/** Proporción de un texto típico en inglés que el usuario entiende (por frecuencia de palabras). */
export async function generalCoverage(): Promise<number> {
  const known = await knownSet();
  let sum = 0;
  for (const w of WORDS) if (known.has(w.id)) sum += w.freq;
  return Math.min(sum, 0.99);
}
