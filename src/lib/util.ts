import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { bumpDay, db, DEFAULT_SETTINGS, type Settings } from './db';

export function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z' ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
    {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // transposición de dos letras contiguas (Damerau)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[m][n];
}

/** Compara la respuesta escrita con la palabra objetivo y sus formas aceptadas. */
export function checkAnswer(answer: string, accepted: string[]): 'exact' | 'close' | 'wrong' {
  const a = normalize(answer);
  if (!a) return 'wrong';
  let best = Infinity;
  for (const acc of accepted) {
    const t = normalize(acc);
    if (a === t) return 'exact';
    best = Math.min(best, levenshtein(a, t));
  }
  const len = Math.max(...accepted.map((x) => x.length));
  if (best === 1 && len >= 4) return 'close';
  if (best === 2 && len >= 7) return 'close';
  return 'wrong';
}

export function useSettings(): Settings {
  const rows = useLiveQuery(() => db.settings.toArray(), []);
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows ?? []) s[r.key] = r.value;
  return s as unknown as Settings;
}

/** Cuenta el tiempo activo (pestaña visible) en el registro diario. */
export function useActiveTime() {
  useEffect(() => {
    let last = Date.now();
    let acc = 0;
    const tick = () => {
      const now = Date.now();
      if (document.visibilityState === 'visible') acc += Math.min(now - last, 15000);
      last = now;
      if (acc >= 10000) {
        const secs = Math.round(acc / 1000);
        acc = 0;
        void bumpDay({ seconds: secs });
      }
    };
    const id = window.setInterval(tick, 5000);
    return () => {
      window.clearInterval(id);
      tick();
      if (acc > 1000) void bumpDay({ seconds: Math.round(acc / 1000) });
    };
  }, []);
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Hueco en la frase de ejemplo para la palabra objetivo (o sus formas). */
export function gapSentence(example: string, forms: string[]): { gapped: string; found: string | null } {
  const sorted = [...forms].sort((a, b) => b.length - a.length);
  for (const f of sorted) {
    const re = new RegExp(`\\b${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const m = example.match(re);
    if (m) return { gapped: example.replace(re, '_____'), found: m[0] };
  }
  return { gapped: example, found: null };
}
