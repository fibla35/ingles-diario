// Cálculo de cobertura léxica: qué porcentaje de las palabras de un texto conoce el usuario.
import { lemmaOf, ALWAYS_KNOWN, WORD_BY_ID } from './vocab';
import { db } from './db';

export interface Token {
  text: string; // texto tal cual (puede incluir puntuación)
  word: string | null; // la palabra limpia, si es palabra
  lemma: string | null; // id en la lista de frecuencia
}

const WORD_RE = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;

export function tokenize(sentence: string): Token[] {
  const out: Token[] = [];
  let last = 0;
  for (const m of sentence.matchAll(WORD_RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: sentence.slice(last, i), word: null, lemma: null });
    const word = m[0].replace('’', "'");
    out.push({ text: m[0], word, lemma: lemmaOf(word) ?? null });
    last = i + m[0].length;
  }
  if (last < sentence.length) out.push({ text: sentence.slice(last), word: null, lemma: null });
  return out;
}

/** Conjunto de palabras que el usuario conoce o está aprendiendo. */
export async function knownSet(): Promise<Set<string>> {
  const rows = await db.words.where('status').anyOf('known', 'learning').primaryKeys();
  return new Set(rows as string[]);
}

/** Nombres propios: empiezan por mayúscula y no están en la lista de frecuencia (ni son "I"). */
export function isProperNoun(tok: Token, glossary: Record<string, string> = {}) {
  return !!tok.word && /^[A-Z]/.test(tok.word) && !tok.lemma && !inGlossary(tok.word, glossary);
}

/** Palabras cubiertas por el glosario del texto (incluye plurales y palabras de expresiones). */
export function glossaryKey(word: string, glossary: Record<string, string>): string | null {
  const lw = word.toLowerCase().replace(/’/g, "'");
  const cands = [lw, lw.replace(/'s$/, ''), lw.replace(/s$/, ''), lw.replace(/es$/, ''), lw.replace(/ies$/, 'y')];
  for (const c of cands) if (glossary[c] !== undefined) return c;
  for (const k of Object.keys(glossary)) if (k.includes(' ') || k.includes('-')) {
    if (k.split(/[ -]/).some((p) => cands.includes(p))) return k;
  }
  return null;
}

function inGlossary(word: string, glossary: Record<string, string>) {
  return glossaryKey(word, glossary) !== null;
}

export interface CoverageResult {
  coverage: number; // 0..1
  total: number;
  unknownLemmas: string[]; // palabras de la lista que no conoce
  unknownOther: string[]; // palabras fuera de la lista
}

export function coverageOf(sentences: string[], known: Set<string>, glossary: Record<string, string> = {}): CoverageResult {
  let total = 0;
  let ok = 0;
  const unknownLemmas = new Set<string>();
  const unknownOther = new Set<string>();
  for (const s of sentences) {
    const toks = tokenize(s).filter((t) => t.word);
    toks.forEach((t) => {
      if (isProperNoun(t, glossary)) return; // los nombres propios no cuentan
      total++;
      const lw = t.word!.toLowerCase();
      if (ALWAYS_KNOWN.has(lw) || (t.lemma && known.has(t.lemma))) {
        ok++;
      } else if (t.lemma && WORD_BY_ID.has(t.lemma)) {
        unknownLemmas.add(t.lemma);
      } else {
        unknownOther.add(glossaryKey(lw, glossary) ?? lw);
      }
    });
  }
  return { coverage: total ? ok / total : 1, total, unknownLemmas: [...unknownLemmas], unknownOther: [...unknownOther] };
}

/** Busca traducción de una palabra del texto: lista de frecuencia o glosario del texto. */
export function glossFor(word: string, glossary: Record<string, string>): { lemma: string | null; es: string | null } {
  const lw = word.toLowerCase();
  const g = glossaryKey(lw, glossary);
  // Las expresiones del glosario tienen prioridad (p. ej. "give up", "sore throat")
  if (g && (g.includes(' ') || g.includes('-'))) {
    const lemma = lemmaOf(lw) ?? null;
    const base = lemma ? WORD_BY_ID.get(lemma)?.es : null;
    return { lemma, es: `${base ? base + ' · ' : ''}«${g}»: ${glossary[g]}` };
  }
  const lemma = lemmaOf(lw) ?? null;
  if (lemma) return { lemma, es: WORD_BY_ID.get(lemma)?.es ?? null };
  if (g) return { lemma: null, es: glossary[g] };
  return { lemma: null, es: null };
}
