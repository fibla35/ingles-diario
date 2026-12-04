import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { nextNewWords, learnedToday } from '../lib/daily';
import { addWordToSrs, markKnown } from '../lib/srs';
import { bumpDay } from '../lib/db';
import { WORD_BY_ID, regularForms, type Word } from '../lib/vocab';
import { speak } from '../lib/speech';
import { checkAnswer, gapSentence, shuffle, useSettings } from '../lib/util';
import Speak from '../components/Speak';

type Phase = 'loading' | 'intro' | 'check' | 'done' | 'empty';

const POS_ES: Record<string, string> = {
  n: 'sustantivo', v: 'verbo', adj: 'adjetivo', adv: 'adverbio', prep: 'preposición', pron: 'pronombre',
  conj: 'conjunción', det: 'determinante', num: 'número', int: 'interjección', aux: 'verbo auxiliar',
};

export default function Learn() {
  const settings = useSettings();
  const [phase, setPhase] = useState<Phase>('loading');
  const [words, setWords] = useState<Word[]>([]);
  const [idx, setIdx] = useState(0);
  const [learning, setLearning] = useState<Word[]>([]);
  const [checkQueue, setCheckQueue] = useState<Word[]>([]);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState<'exact' | 'close' | 'wrong' | null>(null);
  const [extra, setExtra] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      const today = await learnedToday();
      const n = Math.max(0, settings.newPerDay - today) + extra;
      if (n === 0) {
        setPhase('done');
        return;
      }
      const ids = await nextNewWords(n);
      const ws = ids.map((id) => WORD_BY_ID.get(id)!).filter(Boolean);
      if (!ws.length) {
        setPhase('empty');
        return;
      }
      setWords(ws);
      setIdx(0);
      setLearning([]);
      setPhase('intro');
    })();
  }, [settings.newPerDay, extra]);

  const w = words[idx];
  useEffect(() => {
    if (phase === 'intro' && w) void speak(w.word);
  }, [phase, w]);

  const nextIntro = (learn: boolean) => {
    const list = learn ? [...learning, w] : learning;
    if (learn) {
      void addWordToSrs(w.id, 'learn');
      void bumpDay({ newWords: 1 });
    } else void markKnown(w.id, 'learn');
    setLearning(list);
    if (idx + 1 < words.length) setIdx(idx + 1);
    else if (list.length) {
      setCheckQueue(shuffle(list));
      setPhase('check');
    } else setPhase('done');
  };

  const cw = checkQueue[0];
  const accepted = useMemo(() => (cw ? [cw.word, ...cw.forms, ...regularForms(cw.id, cw.pos)] : []), [cw]);
  const gap = useMemo(() => (cw ? gapSentence(cw.example, accepted) : null), [cw, accepted]);

  useEffect(() => {
    if (phase === 'check') setTimeout(() => inputRef.current?.focus(), 50);
  }, [phase, cw]);

  const check = () => {
    if (!cw) return;
    const r = checkAnswer(answer, gap?.found ? [...accepted, gap.found] : accepted);
    setResult(r);
    void speak(cw.word);
  };

  const nextCheck = () => {
    const [first, ...rest] = checkQueue;
    // Si falló, vuelve al final de la cola hasta que la acierte
    const q = result === 'exact' ? rest : [...rest, first];
    setAnswer('');
    setResult(null);
    if (q.length === 0) {
      setPhase('done');
      void bumpDay({ steps: { learn: true } });
    }
    setCheckQueue(q);
  };

  if (phase === 'loading') return <p className="muted">Cargando…</p>;

  if (phase === 'empty') {
    return (
      <div className="card center">
        <h2>¡Has visto toda la lista! 🏆</h2>
        <p className="muted">Ya tienes todas las palabras de frecuencia de la app. Sigue leyendo y conversando: las palabras nuevas que encuentres se añadirán a tu repaso.</p>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="card center">
        <div style={{ fontSize: '2.4rem' }}>🌱</div>
        <h2>Palabras de hoy listas</h2>
        <p className="muted small">Volverán en el repaso justo cuando estés a punto de olvidarlas. Ahora toca verlas en contexto.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link className="btn primary" to="/leer">Leer un texto</Link>
          <button className="btn" onClick={() => { setExtra(extra + 5); setPhase('loading'); }}>5 más</button>
        </div>
      </div>
    );
  }

  if (phase === 'intro' && w) {
    return (
      <div>
        <div className="row between mb">
          <span className="small muted">Palabra nueva · nº {w.rank} en frecuencia</span>
          <span className="pill gray">{idx + 1} / {words.length}</span>
        </div>
        <div className="card flash">
          <div className="big-word">{w.word}</div>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Speak text={w.word} small />
            <span className="pill gray">{POS_ES[w.pos] ?? w.pos}</span>
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 700 }}>{w.es}</div>
          {w.forms.length > 0 && <div className="small muted">Formas: {w.forms.join(', ')}</div>}
          <div className="mt">
            <div className="example">{w.example} <Speak text={w.example} small /></div>
            <div className="small muted">{w.exampleEs}</div>
          </div>
        </div>
        <div className="grid2">
          <button className="btn" onClick={() => nextIntro(false)}>Ya la sé</button>
          <button className="btn primary" onClick={() => nextIntro(true)}>Aprenderla</button>
        </div>
        <p className="tiny muted center mt">Di la palabra en voz alta al escucharla: ayuda a recordarla.</p>
      </div>
    );
  }

  if (phase === 'check' && cw) {
    return (
      <div>
        <div className="row between mb">
          <span className="small muted">Comprueba: escríbela de memoria</span>
          <span className="pill gray">Quedan {checkQueue.length}</span>
        </div>
        <div className="card flash">
          <div style={{ fontSize: '1.4rem', fontWeight: 700 }}>{cw.es}</div>
          {gap?.found && <div className="gap-sentence">{result ? cw.example : gap.gapped}</div>}
          <div className="small muted">{cw.exampleEs}</div>
          {!result ? (
            <form className="stack mt" onSubmit={(e) => { e.preventDefault(); check(); }}>
              <input ref={inputRef} className="input center" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="En inglés…" autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="off" />
              <button className="btn primary" type="submit">Comprobar</button>
            </form>
          ) : (
            <div className="mt">
              <div className="big-word">{cw.word}</div>
              {result === 'exact' ? <span className="pill good">¡Bien!</span> : result === 'close' ? <span className="pill warn">Casi. Volverá a salir.</span> : <span className="pill bad">Volverá a salir al final</span>}
              <form onSubmit={(e) => { e.preventDefault(); nextCheck(); }}>
                <button className="btn primary block mt" autoFocus type="submit">Siguiente</button>
              </form>
            </div>
          )}
        </div>
      </div>
    );
  }
  return null;
}
