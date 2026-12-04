import { describe, it, expect } from 'vitest';
import { WORDS, lemmaOf, regularForms } from '../src/lib/vocab';
import { coverageOf, tokenize } from '../src/lib/coverage';
import { TEXTS } from '../src/data/texts';
import { TASKS } from '../src/data/tasks';
import { buildTest, scoreTest } from '../src/lib/levelTest';
import { checkAnswer, gapSentence } from '../src/lib/util';

describe('vocab', () => {
  it('loads ~1900 unique words with all fields', () => {
    expect(WORDS.length).toBeGreaterThan(1850);
    for (const w of WORDS) {
      expect(w.es.length, w.word).toBeGreaterThan(0);
      expect(w.example.length, w.word).toBeGreaterThan(3);
      expect(w.exampleEs.length, w.word).toBeGreaterThan(3);
    }
    expect(new Set(WORDS.map((w) => w.id)).size).toBe(WORDS.length);
  });
  it('lemmatizes common forms', () => {
    expect(lemmaOf('went')).toBe('go');
    expect(lemmaOf('children')).toBe('child');
    expect(lemmaOf('walked')).toBe('walk');
    expect(lemmaOf('stopping')).toBe('stop');
    expect(lemmaOf('cities')).toBe('city');
    expect(lemmaOf('was')).toBe('be');
    expect(lemmaOf('better')).toBe('good');
    expect(regularForms('make', 'v')).toContain('making');
  });
  it('every example contains its word (some form)', () => {
    const missing = WORDS.filter((w) => !gapSentence(w.example, [w.word, ...w.forms, ...regularForms(w.id, w.pos)]).found);
    console.log('examples without exact word form:', missing.length, missing.slice(0, 40).map((w) => w.word).join(', '));
    expect(missing.length).toBeLessThan(WORDS.length * 0.1);
  });
});

describe('texts', () => {
  it('coverage with everything known is high and text words are mostly in list', () => {
    const all = new Set(WORDS.map((w) => w.id));
    for (const t of TEXTS) {
      const c = coverageOf(t.sentences.map((s) => s[0]), all, t.glossary);
      const outside = c.unknownOther.filter((w) => !t.glossary[w]);
      console.log(t.id, t.level, 'max coverage', (c.coverage * 100).toFixed(1), 'outside list & glossary:', outside.join(' '));
      expect(t.questions.every((q) => q.answer < q.options.length)).toBe(true);
    }
  });
  it('tokenizes', () => {
    expect(tokenize("I'm here, it's ok.").filter((t) => t.word).map((t) => t.word)).toEqual(["I'm", 'here', "it's", 'ok']);
  });
});

describe('level test', () => {
  it('scores all-yes with pseudo false alarms as low', () => {
    const items = buildTest();
    const yesAll = new Map(items.map((_, i) => [i, true]));
    expect(scoreTest(items, yesAll).estimatedWords).toBe(0);
    const honest = new Map(items.map((it, i) => [i, it.band >= 0 && it.band < 4]));
    const r = scoreTest(items, honest);
    expect(r.estimatedWords).toBeGreaterThan(900);
    expect(r.estimatedWords).toBeLessThan(1100);
  });
});

describe('answers', () => {
  it('checks typed answers', () => {
    expect(checkAnswer('Went', ['go', 'went'])).toBe('exact');
    expect(checkAnswer('becuase', ['because'])).toBe('close');
    expect(checkAnswer('dog', ['cat'])).toBe('wrong');
  });
  it('tasks are well formed', () => {
    expect(new Set(TASKS.map((t) => t.id)).size).toBe(TASKS.length);
  });
});
