// Repaso espaciado con FSRS (el algoritmo de Anki moderno).
import { fsrs, createEmptyCard, generatorParameters, Rating, State, type Grade } from 'ts-fsrs';
import { db, type CardRow, bumpDay, getSettings, type WordSource } from './db';

let scheduler = fsrs(generatorParameters({ request_retention: 0.9, enable_fuzz: true, enable_short_term: true }));

export async function refreshScheduler() {
  const s = await getSettings();
  scheduler = fsrs(generatorParameters({ request_retention: s.retention, enable_fuzz: true, enable_short_term: true }));
}

export { Rating, State };

/** Crea las tarjetas de una palabra (reconocer y producir). La de producción empieza mañana. */
export async function addWordToSrs(wordId: string, source: WordSource) {
  const now = new Date();
  const recog: CardRow = { ...createEmptyCard(now), id: `${wordId}:recog`, wordId, kind: 'recog', createdAt: now };
  const tomorrow = new Date(now.getTime() + 20 * 3600 * 1000);
  const prod: CardRow = { ...createEmptyCard(tomorrow), id: `${wordId}:prod`, wordId, kind: 'prod', createdAt: now };
  await db.transaction('rw', db.cards, db.words, async () => {
    if (!(await db.cards.get(recog.id))) await db.cards.put(recog);
    if (!(await db.cards.get(prod.id))) await db.cards.put(prod);
    const ws = await db.words.get(wordId);
    if (!ws || ws.status !== 'learning') await db.words.put({ wordId, status: 'learning', source, updatedAt: now });
  });
}

/** Marca una palabra como conocida sin programar repasos. */
export async function markKnown(wordId: string, source: WordSource) {
  await db.words.put({ wordId, status: 'known', source, updatedAt: new Date() });
}

/** Si una palabra conocida o en estudio se falla en lectura/conversación, vuelve al repaso hoy. */
export async function lapseWord(wordId: string, source: WordSource) {
  const cards = await db.cards.where('wordId').equals(wordId).toArray();
  if (cards.length === 0) {
    await addWordToSrs(wordId, source);
    return;
  }
  const now = new Date();
  for (const c of cards) {
    if (c.due > now) await db.cards.update(c.id, { due: now });
  }
  await db.words.put({ wordId, status: 'learning', source, updatedAt: now });
}

export async function dueCards(limit = 200): Promise<CardRow[]> {
  const now = new Date();
  const rows = await db.cards.where('due').belowOrEqual(now).limit(limit * 2).toArray();
  return rows.filter((r) => !r.suspended).slice(0, limit);
}

export async function dueCount(): Promise<number> {
  return db.cards.where('due').belowOrEqual(new Date()).count();
}

export function previewIntervals(card: CardRow): Record<Grade, string> {
  const now = new Date();
  const rec = scheduler.repeat(card, now);
  const fmt = (d: Date) => {
    const mins = Math.round((d.getTime() - now.getTime()) / 60000);
    if (mins < 60) return `${Math.max(1, mins)} min`;
    const h = Math.round(mins / 60);
    if (h < 24) return `${h} h`;
    const days = Math.round(h / 24);
    if (days < 31) return `${days} d`;
    const months = Math.round(days / 30);
    if (months < 12) return `${months} m`;
    return `${(days / 365).toFixed(1)} a`;
  };
  return {
    [Rating.Again]: fmt(rec[Rating.Again].card.due),
    [Rating.Hard]: fmt(rec[Rating.Hard].card.due),
    [Rating.Good]: fmt(rec[Rating.Good].card.due),
    [Rating.Easy]: fmt(rec[Rating.Easy].card.due),
  } as Record<Grade, string>;
}

export async function gradeCard(card: CardRow, rating: Grade, ms: number): Promise<CardRow> {
  const now = new Date();
  const { card: next } = scheduler.next(card, now, rating);
  const updated: CardRow = { ...card, ...next };
  await db.transaction('rw', db.cards, db.reviews, db.words, async () => {
    await db.cards.put(updated);
    await db.reviews.add({ cardId: card.id, wordId: card.wordId, kind: card.kind, rating, stateBefore: card.state, reviewedAt: now, ms });
    // Una palabra pasa a "conocida" cuando ambas tarjetas tienen estabilidad > 21 días
    const both = await db.cards.where('wordId').equals(card.wordId).toArray();
    if (both.length && both.every((c) => c.stability > 21 && c.state === State.Review)) {
      await db.words.put({ wordId: card.wordId, status: 'known', source: 'review', updatedAt: now });
    }
  });
  await bumpDay({ reviews: 1 });
  return updated;
}

export function retrievability(card: CardRow): number {
  return scheduler.get_retrievability(card, new Date(), false);
}
