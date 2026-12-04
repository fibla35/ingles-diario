// Carga la lista de vocabulario por frecuencia y construye índices de búsqueda.
import v1 from '../data/vocab/01.txt?raw';
import v2 from '../data/vocab/02.txt?raw';
import v3 from '../data/vocab/03.txt?raw';
import v4 from '../data/vocab/04.txt?raw';
import v5 from '../data/vocab/05.txt?raw';
import freqJson from '../data/freq.json';

export interface Word {
  id: string; // forma base en minúsculas
  word: string; // forma base tal como se muestra
  rank: number; // 1 = más frecuente
  pos: string;
  es: string;
  example: string;
  exampleEs: string;
  forms: string[]; // formas irregulares declaradas
  freq: number; // proporción de un texto típico que cubre esta palabra
}

const FREQ = freqJson as Record<string, number>;

function parse(): Word[] {
  const out: Word[] = [];
  const seen = new Set<string>();
  for (const raw of [v1, v2, v3, v4, v5]) {
    for (const line of raw.split('\n')) {
      const p = line.trim().split('|');
      if (p.length < 5) continue;
      const id = p[0].toLowerCase();
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        word: p[0],
        rank: out.length + 1,
        pos: p[1],
        es: p[2],
        example: p[3],
        exampleEs: p[4],
        forms: p[5] ? p[5].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : [],
        freq: FREQ[id] ?? 0,
      });
    }
  }
  return out;
}

export const WORDS: Word[] = parse();
export const WORD_BY_ID = new Map(WORDS.map((w) => [w.id, w]));
export const TOTAL_WORDS = WORDS.length;

const VOWELS = 'aeiou';

/** Genera formas regulares (plural, -ed, -ing, comparativos...) de una palabra base. */
export function regularForms(base: string, pos: string): string[] {
  const w = base.toLowerCase();
  const f = new Set<string>([w]);
  const last = w[w.length - 1];
  const prev = w[w.length - 2];
  const cvc = w.length >= 3 && !VOWELS.includes(last) && VOWELS.includes(prev) && !VOWELS.includes(w[w.length - 3]) && !'wxy'.includes(last);
  // -s
  if (/(s|x|z|ch|sh)$/.test(w)) f.add(w + 'es');
  else if (last === 'o') { f.add(w + 'es'); f.add(w + 's'); }
  else if (last === 'y' && !VOWELS.includes(prev)) f.add(w.slice(0, -1) + 'ies');
  else f.add(w + 's');
  if (/^(v|n|adj)/.test(pos) || pos === 'v') {
    // -ed / -ing
    if (last === 'e') {
      f.add(w + 'd');
      f.add(w.slice(0, -1) + 'ing');
    } else if (last === 'y' && !VOWELS.includes(prev)) {
      f.add(w.slice(0, -1) + 'ied');
      f.add(w + 'ing');
    } else {
      f.add(w + 'ed');
      f.add(w + 'ing');
      if (cvc) {
        f.add(w + last + 'ed');
        f.add(w + last + 'ing');
      }
    }
  }
  if (pos.startsWith('adj')) {
    if (last === 'e') { f.add(w + 'r'); f.add(w + 'st'); }
    else if (last === 'y') { f.add(w.slice(0, -1) + 'ier'); f.add(w.slice(0, -1) + 'iest'); f.add(w.slice(0, -1) + 'ily'); }
    else { f.add(w + 'er'); f.add(w + 'est'); f.add(w + 'ly'); if (cvc) { f.add(w + last + 'er'); f.add(w + last + 'est'); } }
  }
  if (pos === 'n') f.add(w + "'s");
  return [...f];
}

/** Mapa forma → id de palabra base. Las formas de palabras más frecuentes tienen prioridad. */
export const FORM_INDEX: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const w of WORDS) {
    const variants = [...w.forms, ...regularForms(w.id, w.pos)];
    // Las variantes ortográficas (realise, colour…) también generan sus formas regulares
    for (const f of w.forms) if (f.length > 3 && !f.includes("'")) variants.push(...regularForms(f, w.pos));
    for (const f of variants) {
      if (!m.has(f)) m.set(f, w.id);
    }
  }
  // La forma base siempre apunta a sí misma
  for (const w of WORDS) m.set(w.id, w.id);
  return m;
})();

const CONTRACTIONS: Record<string, string> = { "won't": 'will', "can't": 'can', "shan't": 'shall', "ain't": 'be', "let's": 'let' };

export function lemmaOf(token: string): string | undefined {
  const t = token.toLowerCase().replace(/’/g, "'").replace(/^'+|'+$/g, '');
  if (CONTRACTIONS[t]) return CONTRACTIONS[t];
  const direct = FORM_INDEX.get(t);
  if (direct) return direct;
  // Contracciones: wasn't → was, I've → I, she'll → she, farmer's → farmer
  const m = t.match(/^(.+?)(n't|'ve|'ll|'re|'d|'m|'s)$/);
  if (m) return FORM_INDEX.get(m[1]);
  return undefined;
}

/** Palabras gramaticales muy básicas que se dan por sabidas en cualquier texto. */
export const ALWAYS_KNOWN = new Set(['a', 'an', 'the', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'is', 'are', 'be', 'yes', 'no', 'ok']);

/** Nivel MCER aproximado a partir del número de familias de palabras conocidas. */
export function cefrFromWords(n: number): string {
  if (n < 400) return 'A1 inicial';
  if (n < 750) return 'A1';
  if (n < 1300) return 'A2';
  if (n < 2000) return 'B1';
  if (n < 3500) return 'B2';
  return 'C1';
}
