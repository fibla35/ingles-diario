// Acceso unificado a palabras de la lista y palabras personalizadas (añadidas desde lectura o conversación).
import { WORD_BY_ID, type Word } from './vocab';
import { db, type CustomWordRow, type WordSource } from './db';

export interface WordInfo {
  id: string;
  word: string;
  es: string;
  example: string;
  exampleEs: string;
  pos: string;
  rank: number | null;
  custom: boolean;
}

function fromWord(w: Word): WordInfo {
  return { id: w.id, word: w.word, es: w.es, example: w.example, exampleEs: w.exampleEs, pos: w.pos, rank: w.rank, custom: false };
}

function fromCustom(c: CustomWordRow): WordInfo {
  return { id: c.id, word: c.word, es: c.es, example: c.example, exampleEs: c.exampleEs, pos: '', rank: null, custom: true };
}

export async function getWordInfo(id: string): Promise<WordInfo | undefined> {
  const w = WORD_BY_ID.get(id);
  if (w) return fromWord(w);
  const c = await db.custom.get(id);
  return c ? fromCustom(c) : undefined;
}

export async function getWordInfos(ids: string[]): Promise<Map<string, WordInfo>> {
  const out = new Map<string, WordInfo>();
  const missing: string[] = [];
  for (const id of ids) {
    const w = WORD_BY_ID.get(id);
    if (w) out.set(id, fromWord(w));
    else missing.push(id);
  }
  if (missing.length) {
    const rows = await db.custom.bulkGet(missing);
    rows.forEach((r) => r && out.set(r.id, fromCustom(r)));
  }
  return out;
}

export async function addCustomWord(word: string, es: string, example: string, exampleEs: string, source: WordSource): Promise<string> {
  const id = 'c:' + word.trim().toLowerCase();
  const existing = await db.custom.get(id);
  if (!existing) {
    await db.custom.put({ id, word: word.trim(), es, example, exampleEs, source, createdAt: new Date() });
  }
  return id;
}
