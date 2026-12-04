import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { TEXTS } from '../data/texts';
import { coverageOf, glossFor, isProperNoun, tokenize } from '../lib/coverage';
import { bumpDay, db } from '../lib/db';
import { speak, stopSpeaking } from '../lib/speech';
import { addWordToSrs, lapseWord, markKnown } from '../lib/srs';
import { addCustomWord } from '../lib/words';
import { ALWAYS_KNOWN, WORD_BY_ID } from '../lib/vocab';
import Speak from '../components/Speak';

interface Sel {
  word: string;
  lemma: string | null;
  es: string | null;
  sentence: string;
  sentenceEs: string;
}

export default function Reader() {
  const { id } = useParams();
  const text = TEXTS.find((t) => t.id === id);
  const statuses = useLiveQuery(async () => {
    const rows = await db.words.toArray();
    return new Map(rows.map((r) => [r.wordId, r.status]));
  }, []);
  const [showTr, setShowTr] = useState(false);
  const [openTr, setOpenTr] = useState<Set<number>>(new Set());
  const [playing, setPlaying] = useState<number | null>(null);
  const [sel, setSel] = useState<Sel | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [finished, setFinished] = useState(false);
  const [toAdd, setToAdd] = useState<Set<string> | null>(null);
  const playToken = useRef(0);

  useEffect(() => () => stopSpeaking(), []);

  const known = useMemo(() => {
    const s = new Set<string>();
    statuses?.forEach((st, k) => st !== 'ignored' && s.add(k));
    return s;
  }, [statuses]);

  const cov = useMemo(() => (text ? coverageOf(text.sentences.map((s) => s[0]), known, text.glossary) : null), [text, known]);

  if (!text) return <p>Texto no encontrado. <Link to="/leer">Volver</Link></p>;
  if (!statuses || !cov) return <p className="muted">Cargando…</p>;

  const playFrom = (i: number) => {
    const token = ++playToken.current;
    const run = (k: number) => {
      if (token !== playToken.current || k >= text.sentences.length) {
        if (token === playToken.current) setPlaying(null);
        return;
      }
      setPlaying(k);
      void speak(text.sentences[k][0], { onEnd: () => setTimeout(() => run(k + 1), 250) });
    };
    run(i);
  };
  const stop = () => {
    playToken.current++;
    stopSpeaking();
    setPlaying(null);
  };

  const clickWord = (word: string, si: number) => {
    const g = glossFor(word, text.glossary);
    setSel({ word, lemma: g.lemma, es: g.es, sentence: text.sentences[si][0], sentenceEs: text.sentences[si][1] });
    void speak(word);
  };

  const addSel = async () => {
    if (!sel) return;
    if (sel.lemma) await lapseWord(sel.lemma, 'reader');
    else if (sel.es) {
      const cid = await addCustomWord(sel.word.toLowerCase(), sel.es, sel.sentence, sel.sentenceEs, 'reader');
      await addWordToSrs(cid, 'reader');
    }
    setSel(null);
  };

  const finish = async () => {
    const correct = text.questions.filter((q, i) => answers[i] === q.answer).length;
    const prev = await db.texts.get(text.id);
    await db.texts.put({ textId: text.id, timesRead: (prev?.timesRead ?? 0) + 1, lastReadAt: new Date(), quizScore: correct / text.questions.length });
    await bumpDay({ textsRead: 1, steps: { read: true } });
    setFinished(true);
    // Preseleccionamos solo las 8 más frecuentes para no saturar el repaso
    const byRank = [...cov.unknownLemmas].sort((a, b) => (WORD_BY_ID.get(a)?.rank ?? 9e9) - (WORD_BY_ID.get(b)?.rank ?? 9e9));
    setToAdd(new Set(byRank.slice(0, 8)));
  };

  const addSelected = async () => {
    if (!toAdd) return;
    for (const l of toAdd) await addWordToSrs(l, 'reader');
    setToAdd(null);
  };

  const pct = Math.round(cov.coverage * 100);

  return (
    <div>
      <Link to="/leer" className="small">‹ Biblioteca</Link>
      <h1 className="mt">{text.title}</h1>
      <div className="row wrap small muted mb">
        <span className="pill">{text.level}</span>
        <span className={`pill ${pct >= 95 ? 'good' : pct >= 90 ? 'warn' : 'bad'}`}>Conoces el {pct}%</span>
        <span>{text.titleEs}</span>
      </div>

      <div className="row wrap mb">
        {playing === null ? (
          <button className="btn primary small" onClick={() => playFrom(0)}>▶ Escuchar todo</button>
        ) : (
          <button className="btn small" onClick={stop}>■ Parar</button>
        )}
        <button className={`btn small ${showTr ? 'good' : ''}`} onClick={() => setShowTr(!showTr)}>
          {showTr ? 'Ocultar traducción' : 'Ver traducción'}
        </button>
      </div>
      <p className="tiny muted">
        Toca cualquier palabra para ver su significado. <span style={{ borderBottom: '2px solid var(--warn)' }}>Subrayadas</span>: palabras que estás aprendiendo.{' '}
        <span style={{ borderBottom: '2px dotted var(--muted)' }}>Punteadas</span>: aún no las tienes.
      </p>

      <div className="card reader">
        {text.sentences.map(([en, es], si) => (
          <div key={si} className={`sent ${playing === si ? 'playing' : ''}`}>
            {tokenize(en).map((t, ti) => {
              if (!t.word) return <span key={ti}>{t.text}</span>;
              const lw = t.word.toLowerCase();
              const st = t.lemma ? statuses.get(t.lemma) : undefined;
              const isProper = isProperNoun(t, text.glossary);
              let cls = 'w';
              if (st === 'learning') cls += ' new';
              else if (!st && !ALWAYS_KNOWN.has(lw) && !isProper && (t.lemma ? WORD_BY_ID.has(t.lemma) : true)) cls += ' unk';
              if (sel && sel.word === t.word && sel.sentence === en) cls += ' sel';
              return (
                <span key={ti} className={cls} onClick={() => clickWord(t.word!, si)}>
                  {t.text}
                </span>
              );
            })}{' '}
            <button className="icon-btn" style={{ fontSize: '0.9rem', padding: 2 }} onClick={() => { stop(); void speak(en); }} aria-label="Escuchar frase">🔊</button>
            <button
              className="icon-btn"
              style={{ fontSize: '0.8rem', padding: 2 }}
              onClick={() => {
                const s = new Set(openTr);
                if (s.has(si)) s.delete(si); else s.add(si);
                setOpenTr(s);
              }}
              aria-label="Traducir frase"
            >
              ES
            </button>
            {(showTr || openTr.has(si)) && <span className="tr">{es}</span>}
          </div>
        ))}
      </div>

      {!finished ? (
        <div className="card">
          <h3>¿Lo has entendido?</h3>
          {text.questions.map((q, qi) => (
            <div key={qi} className="mb">
              <div className="mb"><b>{qi + 1}.</b> {q.q}</div>
              <div className="stack">
                {q.options.map((o, oi) => {
                  const chosen = answers[qi];
                  let cls = 'btn option';
                  if (chosen !== undefined) {
                    if (oi === q.answer) cls += ' correct';
                    else if (oi === chosen) cls += ' wrong';
                  }
                  return (
                    <button key={oi} className={cls} disabled={chosen !== undefined} onClick={() => setAnswers({ ...answers, [qi]: oi })}>
                      {o}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <button className="btn primary block" disabled={Object.keys(answers).length < text.questions.length} onClick={finish}>
            Terminar lectura
          </button>
        </div>
      ) : (
        <div className="card">
          <h3>✅ Lectura completada</h3>
          <p className="small">
            Comprensión: {text.questions.filter((q, i) => answers[i] === q.answer).length} de {text.questions.length}.{' '}
            {pct < 95 && 'Este texto aún tenía bastantes palabras nuevas para ti; volver a leerlo en unos días ayuda mucho.'}
          </p>
          {toAdd && cov.unknownLemmas.length > 0 && (
            <>
              <p className="small"><b>Palabras de este texto que aún no tienes.</b> Hemos marcado las más frecuentes; elige cuáles quieres estudiar (las demás seguirán apareciendo en palabras nuevas a su ritmo):</p>
              <div className="stack">
                {[...cov.unknownLemmas].sort((a, b) => WORD_BY_ID.get(a)!.rank - WORD_BY_ID.get(b)!.rank).map((l) => {
                  const w = WORD_BY_ID.get(l)!;
                  return (
                    <label key={l} className="row small" style={{ cursor: 'pointer' }}>
                      <input type="checkbox" checked={toAdd.has(l)} onChange={() => { const s = new Set(toAdd); if (s.has(l)) s.delete(l); else s.add(l); setToAdd(s); }} />
                      <b>{w.word}</b> <span className="muted">{w.es}</span>
                    </label>
                  );
                })}
              </div>
              <button className="btn primary block mt" onClick={addSelected}>Añadir {toAdd.size} al repaso</button>
              <button className="btn ghost block" onClick={() => setToAdd(null)}>Ahora no</button>
            </>
          )}
          {(!toAdd || cov.unknownLemmas.length === 0) && (
            <div className="row">
              <Link to="/hablar" className="btn primary">Siguiente: conversación</Link>
              <Link to="/" className="btn">Hoy</Link>
            </div>
          )}
        </div>
      )}

      {sel && (
        <div className="popover">
          <div className="row between">
            <div className="row">
              <b style={{ fontSize: '1.2rem' }}>{sel.lemma ? WORD_BY_ID.get(sel.lemma)?.word : sel.word}</b>
              <Speak text={sel.word} small />
            </div>
            <button className="icon-btn" onClick={() => setSel(null)} aria-label="Cerrar">✕</button>
          </div>
          <div className="mt">{sel.es ?? <span className="muted">Sin traducción en el diccionario de la app. Mira la traducción de la frase.</span>}</div>
          {sel.lemma && sel.word.toLowerCase() !== sel.lemma && <div className="tiny muted">«{sel.word}» es una forma de «{WORD_BY_ID.get(sel.lemma)?.word}»</div>}
          <div className="small muted mt">{sel.sentenceEs}</div>
          <div className="row mt">
            {(sel.lemma || sel.es) && (
              <button className="btn small primary" onClick={addSel}>
                {sel.lemma && statuses.get(sel.lemma) === 'learning' ? 'Repasar pronto' : 'No la sabía → al repaso'}
              </button>
            )}
            {sel.lemma && !statuses.get(sel.lemma) && (
              <button className="btn small" onClick={async () => { await markKnown(sel.lemma!, 'reader'); setSel(null); }}>Ya la sé</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
