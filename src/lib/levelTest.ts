// Prueba de vocabulario tipo "Sí/No" (Meara) con pseudopalabras para corregir el efecto de adivinar.
// Se muestran palabras reales de cada banda de frecuencia y palabras inventadas;
// la puntuación de cada banda se corrige con la tasa de falsas alarmas.
import { WORDS } from './vocab';

export const BAND_SIZE = 250;

// Palabras inventadas con aspecto de inglés (no existen).
export const PSEUDOWORDS = [
  'brantle', 'plimmer', 'starnish', 'cloddery', 'frenticle', 'mossel', 'glimber', 'trounce-off', 'wendle', 'snorph',
  'quarrage', 'blessick', 'darnity', 'flinder', 'gromp', 'harpine', 'jostrel', 'kimble', 'lorrent', 'mirth-hand',
  'nusket', 'oblent', 'prandle', 'quisp', 'rothery', 'sallow-pen', 'thrimble', 'unbrisk', 'vantle', 'whisket',
  'yarnick', 'zelter', 'clamber-mot', 'drissel', 'fenster', 'gabbet', 'hollin', 'perrow', 'scrimmet', 'tondle',
].filter((w) => !w.includes('-'));

export interface TestItem {
  word: string;
  band: number; // -1 para pseudopalabras
  id: string | null;
}

function sample<T>(arr: T[], n: number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

/** Palabras que no sirven para la prueba (gramaticales obvias o nombres de mes, etc.). */
const SKIP = new Set(['the', 'a', 'and', 'i', 'you', 'to', 'of', 'in', 'it', 'is', 'yes', 'no', 'ok', 'hi', 'hello', 'oh']);

export function buildTest(perBand = 8, pseudo = 12): TestItem[] {
  const items: TestItem[] = [];
  const bands = Math.ceil(WORDS.length / BAND_SIZE);
  for (let b = 0; b < bands; b++) {
    const pool = WORDS.slice(b * BAND_SIZE, (b + 1) * BAND_SIZE).filter((w) => !SKIP.has(w.id) && !/[A-Z]/.test(w.word));
    for (const w of sample(pool, perBand)) items.push({ word: w.word, band: b, id: w.id });
  }
  for (const p of sample(PSEUDOWORDS, pseudo)) items.push({ word: p, band: -1, id: null });
  return sample(items, items.length);
}

export interface TestResult {
  estimatedWords: number;
  bandScores: number[]; // 0..1 corregido por banda
  falseAlarmRate: number;
}

export function scoreTest(items: TestItem[], answers: Map<number, boolean>): TestResult {
  const bands = Math.ceil(WORDS.length / BAND_SIZE);
  const yes = new Array(bands).fill(0);
  const tot = new Array(bands).fill(0);
  let fa = 0;
  let pseudoN = 0;
  items.forEach((it, i) => {
    const a = answers.get(i) ?? false;
    if (it.band < 0) {
      pseudoN++;
      if (a) fa++;
    } else {
      tot[it.band]++;
      if (a) yes[it.band]++;
    }
  });
  const f = pseudoN ? fa / pseudoN : 0;
  const bandScores = yes.map((y, b) => {
    const h = tot[b] ? y / tot[b] : 0;
    if (f >= 1) return 0;
    return Math.max(0, Math.min(1, (h - f) / (1 - f)));
  });
  const estimatedWords = Math.round(
    bandScores.reduce((s, sc, b) => s + sc * Math.min(BAND_SIZE, WORDS.length - b * BAND_SIZE), 0),
  );
  return { estimatedWords, bandScores, falseAlarmRate: f };
}

/** Decide qué palabras marcar como conocidas tras la prueba: bandas con ≥85% → todas conocidas. */
export function wordsToMarkKnown(result: TestResult, answeredYesIds: Set<string>): string[] {
  const out = new Set<string>();
  // Se aprende aproximadamente en orden de frecuencia: damos por sabidas las primeras
  // palabras hasta el 80% de la estimación (prudente; lo que falle volverá al repaso).
  const k = Math.round(result.estimatedWords * 0.8);
  WORDS.slice(0, k).forEach((w) => out.add(w.id));
  result.bandScores.forEach((sc, b) => {
    if (sc >= 0.85) WORDS.slice(b * BAND_SIZE, (b + 1) * BAND_SIZE).forEach((w) => out.add(w.id));
  });
  // Las palabras concretas a las que dijo "sí" también, si no hubo muchas falsas alarmas
  if (result.falseAlarmRate <= 0.2) answeredYesIds.forEach((id) => out.add(id));
  return [...out];
}
