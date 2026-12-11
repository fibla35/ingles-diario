// Base de datos local (IndexedDB vía Dexie). Toda la progresión del usuario vive aquí.
// Diseñada para poder sincronizarse en el futuro con un backend con cuentas.
import Dexie, { type Table } from 'dexie';
import { idbOverride } from './platform';
import type { Card } from 'ts-fsrs';

export type CardKind = 'recog' | 'prod';

export interface CardRow extends Card {
  id: string; // `${wordId}:${kind}`
  wordId: string;
  kind: CardKind;
  createdAt: Date;
  suspended?: 0 | 1;
}

export interface ReviewLogRow {
  id?: number;
  cardId: string;
  wordId: string;
  kind: CardKind;
  rating: number; // 1 Otra vez, 2 Difícil, 3 Bien, 4 Fácil
  stateBefore: number;
  reviewedAt: Date;
  ms: number; // tiempo de respuesta
}

export type WordStatus = 'learning' | 'known' | 'ignored';
export type WordSource = 'test' | 'learn' | 'reader' | 'chat' | 'manual' | 'review';

export interface WordStateRow {
  wordId: string;
  status: WordStatus;
  source: WordSource;
  updatedAt: Date;
}

export interface CustomWordRow {
  id: string; // en minúsculas
  word: string;
  es: string;
  example: string;
  exampleEs: string;
  source: WordSource;
  createdAt: Date;
}

export interface DayLogRow {
  date: string; // YYYY-MM-DD local
  seconds: number;
  reviews: number;
  newWords: number;
  textsRead: number;
  chatTurns: number;
  steps: { review?: boolean; learn?: boolean; read?: boolean; chat?: boolean };
}

export interface TextProgressRow {
  textId: string;
  timesRead: number;
  lastReadAt: Date;
  quizScore?: number;
}

export interface ChatLogRow {
  id?: number;
  taskId: string;
  startedAt: Date;
  messages: { role: 'user' | 'assistant'; content: string }[];
  goalsMet: number[];
  completed: boolean;
  corrections: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

class AppDB extends Dexie {
  cards!: Table<CardRow, string>;
  reviews!: Table<ReviewLogRow, number>;
  words!: Table<WordStateRow, string>;
  custom!: Table<CustomWordRow, string>;
  days!: Table<DayLogRow, string>;
  texts!: Table<TextProgressRow, string>;
  chats!: Table<ChatLogRow, number>;
  settings!: Table<SettingRow, string>;

  constructor() {
    super('ingles-diario', idbOverride.indexedDB ? { indexedDB: idbOverride.indexedDB, IDBKeyRange: idbOverride.IDBKeyRange } : undefined);
    this.version(1).stores({
      cards: 'id, wordId, due, state, suspended',
      reviews: '++id, cardId, wordId, reviewedAt',
      words: 'wordId, status, updatedAt',
      custom: 'id, createdAt',
      days: 'date',
      texts: 'textId',
      chats: '++id, taskId, startedAt',
      settings: 'key',
    });
  }
}

export const db = new AppDB();

export interface Settings {
  onboarded: boolean;
  newPerDay: number;
  retention: number;
  voiceURI: string | null;
  speechRate: number;
  accent: 'en-GB' | 'en-US';
  accessCode: string;
  /** URL del servidor de la IA (solo app Android), p. ej. https://ingles-diario.vercel.app */
  apiBase: string;
  estimatedWords: number | null;
  dailyGoalMin: number;
}

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  newPerDay: 8,
  retention: 0.9,
  voiceURI: null,
  speechRate: 0.95,
  accent: 'en-GB',
  accessCode: '',
  apiBase: import.meta.env.VITE_API_BASE ?? '',
  estimatedWords: null,
  dailyGoalMin: 15,
};

export async function getSettings(): Promise<Settings> {
  const rows = await db.settings.toArray();
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) s[r.key] = r.value;
  return s as unknown as Settings;
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  await db.settings.put({ key, value });
}

export function todayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function bumpDay(patch: Partial<Omit<DayLogRow, 'date' | 'steps'>> & { steps?: DayLogRow['steps'] }) {
  const date = todayKey();
  await db.transaction('rw', db.days, async () => {
    const cur = (await db.days.get(date)) ?? { date, seconds: 0, reviews: 0, newWords: 0, textsRead: 0, chatTurns: 0, steps: {} };
    cur.seconds += patch.seconds ?? 0;
    cur.reviews += patch.reviews ?? 0;
    cur.newWords += patch.newWords ?? 0;
    cur.textsRead += patch.textsRead ?? 0;
    cur.chatTurns += patch.chatTurns ?? 0;
    cur.steps = { ...cur.steps, ...(patch.steps ?? {}) };
    await db.days.put(cur);
  });
}

/** Copia de seguridad completa en JSON. */
export async function exportAll(): Promise<string> {
  const data: Record<string, unknown[]> = {};
  for (const t of db.tables) data[t.name] = await t.toArray();
  return JSON.stringify({ app: 'ingles-diario', version: 1, exportedAt: new Date().toISOString(), data });
}

const DATE_FIELDS = ['due', 'last_review', 'createdAt', 'reviewedAt', 'updatedAt', 'lastReadAt', 'startedAt'];

export async function importAll(json: string) {
  const parsed = JSON.parse(json);
  if (parsed.app !== 'ingles-diario') throw new Error('El archivo no es una copia de esta app');
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) {
      await t.clear();
      const rows = (parsed.data[t.name] ?? []) as Record<string, unknown>[];
      for (const r of rows) for (const f of DATE_FIELDS) if (typeof r[f] === 'string') r[f] = new Date(r[f] as string);
      await t.bulkPut(rows);
    }
  });
}
