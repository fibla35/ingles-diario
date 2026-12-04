import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Rating, type Grade } from 'ts-fsrs';
import { dueCards, gradeCard, previewIntervals } from '../lib/srs';
import { bumpDay, type CardRow } from '../lib/db';
import { getWordInfos, type WordInfo } from '../lib/words';
import { speak } from '../lib/speech';
import { checkAnswer, gapSentence } from '../lib/util';
import { regularForms, WORD_BY_ID } from '../lib/vocab';
import Speak from '../components/Speak';

const SESSION_MAX = 120;
const LABELS: Record<number, string> = { 1: 'Otra vez', 2: 'Difícil', 3: 'Bien', 4: 'Fácil' };

function acceptedForms(info: WordInfo): string[] {
  const w = WORD_BY_ID.get(info.id);
  if (!w) return [info.word];
  return [w.word, ...w.forms, ...regularForms(w.id, w.pos)];
}

export default function Review() {
  const [queue, setQueue] = useState<CardRow[] | null>(null);
  const [infos, setInfos] = useState<Map<string, WordInfo>>(new Map());
  const [revealed, setRevealed] = useState(false);
  const [answer, setAnswer] = useState('');
  const [verdict, setVerdict] = useState<'exact' | 'close' | 'wrong' | null>(null);
  const [hint, setHint] = useState(false);
  const [done, setDone] = useState(0);
  const [errors, setErrors] = useState(0);
  const started = useRef(Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      const cards = await dueCards(SESSION_MAX);
      // Mezclar, pero con las de reconocimiento antes que las de producción de la misma palabra
      cards.sort((a, b) => a.due.getTime() - b.due.getTime() + (Math.random() - 0.5) * 3.6e6);
      setInfos(await getWordInfos([...new Set(cards.map((c) => c.wordId))]));
      setQueue(cards);
    })();
  }, []);

  const card = queue?.[0];
  const info = card ? infos.get(card.wordId) : undefined;
  const intervals = useMemo(() => (card ? previewIntervals(card) : null), [card]);
  const gap = useMemo(() => (info ? gapSentence(info.example, acceptedForms(info)) : null), [info]);

  useEffect(() => {
    if (!card || !info) return;
    started.current = Date.now();
    if (card.kind === 'recog') void speak(info.word);
    else setTimeout(() => inputRef.current?.focus(), 50);
  }, [card, info]);

  useEffect(() => {
    if (queue && queue.length === 0 && done > 0) void bumpDay({ steps: { review: true } });
  }, [queue, done]);

  const grade = useCallback(
    async (r: Grade) => {
      if (!card) return;
      const updated = await gradeCard(card, r, Date.now() - started.current);
      if (r === Rating.Again) setErrors((e) => e + 1);
      setDone((d) => d + 1);
      setRevealed(false);
      setAnswer('');
      setVerdict(null);
      setHint(false);
      setQueue((q) => {
        if (!q) return q;
        const rest = q.slice(1);
        // Si vuelve a tocar en menos de 15 minutos, la repetimos en esta sesión
        if (updated.due.getTime() - Date.now() < 15 * 60 * 1000) rest.splice(Math.min(rest.length, 4 + Math.floor(Math.random() * 4)), 0, updated);
        return rest;
      });
    },
    [card],
  );

  const submit = () => {
    if (!info || verdict) return;
    const v = checkAnswer(answer, gap?.found ? [...acceptedForms(info), gap.found] : acceptedForms(info));
    setVerdict(v);
    setRevealed(true);
    void speak(info.word);
  };

  // Atajos de teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card) return;
      const typing = (e.target as HTMLElement)?.tagName === 'INPUT';
      if (card.kind === 'recog' && !revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && !typing && ['1', '2', '3', '4'].includes(e.key)) {
        void grade(Number(e.key) as Grade);
      } else if (revealed && e.key === 'Enter' && card.kind === 'prod' && verdict) {
        e.preventDefault();
        void grade(verdict === 'exact' ? Rating.Good : verdict === 'close' ? Rating.Hard : Rating.Again);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, revealed, verdict, grade]);

  if (queue === null) return <p className="muted">Cargando…</p>;

  if (!card || !info) {
    return (
      <div className="card center">
        <div style={{ fontSize: '2.4rem' }}>✅</div>
        <h2>{done > 0 ? '¡Repaso terminado!' : 'No tienes repasos pendientes'}</h2>
        {done > 0 && (
          <p className="muted">
            {done} respuestas · {Math.round(((done - errors) / done) * 100)}% acertadas a la primera
          </p>
        )}
        <p className="small muted">Las tarjetas vuelven justo cuando estás a punto de olvidarlas. No hace falta repasar más hoy.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link className="btn primary" to="/nuevas">Palabras nuevas</Link>
          <Link className="btn" to="/">Volver a Hoy</Link>
        </div>
      </div>
    );
  }

  const remaining = queue.length;

  return (
    <div>
      <div className="row between mb">
        <span className="small muted">{card.kind === 'recog' ? '¿Qué significa?' : '¿Cómo se dice en inglés?'}</span>
        <span className="pill gray">Quedan {remaining}</span>
      </div>

      <div className="card flash">
        {card.kind === 'recog' ? (
          <>
            <div className="big-word">{info.word}</div>
            <div className="row" style={{ justifyContent: 'center' }}>
              <Speak text={info.word} small />
              <Speak text={info.example} small label="frase" />
            </div>
            <div className="example muted">{info.example}</div>
            {revealed && (
              <div className="mt">
                <div style={{ fontSize: '1.3rem', fontWeight: 700 }}>{info.es}</div>
                <div className="small muted">{info.exampleEs}</div>
              </div>
            )}
          </>
        ) : (
          <>
            <div style={{ fontSize: '1.4rem', fontWeight: 700 }}>{info.es}</div>
            <div className="small muted">{info.exampleEs}</div>
            {gap?.found && <div className="gap-sentence mt">{revealed ? info.example : gap.gapped}</div>}
            {!revealed ? (
              <form
                className="stack mt"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <input
                  ref={inputRef}
                  className="input center"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Escribe la palabra en inglés"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="off"
                />
                <div className="row">
                  <button type="button" className="btn small ghost" onClick={() => setHint(true)}>
                    {hint ? `Empieza por «${info.word.slice(0, 1)}» · ${info.word.length} letras` : 'Pista'}
                  </button>
                  <div className="grow" />
                  <button type="button" className="btn small" onClick={() => { setVerdict('wrong'); setRevealed(true); void speak(info.word); }}>
                    No me acuerdo
                  </button>
                  <button className="btn small primary" type="submit">Comprobar</button>
                </div>
              </form>
            ) : (
              <div className="mt">
                <div className="big-word">{info.word}</div>
                <Speak text={info.word} small />
                <div className="mt">
                  {verdict === 'exact' && <span className="pill good">¡Correcto!</span>}
                  {verdict === 'close' && <span className="pill warn">Casi: escribiste «{answer}»</span>}
                  {verdict === 'wrong' && answer && <span className="pill bad">Escribiste «{answer}»</span>}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {!revealed && card.kind === 'recog' && (
        <button className="btn primary block" onClick={() => setRevealed(true)}>
          Mostrar respuesta <span className="kbd">espacio</span>
        </button>
      )}

      {revealed && intervals && (
        <>
          {card.kind === 'recog' && <p className="small muted center">¿Lo recordaste? Sé honesto: así el algoritmo acierta mejor.</p>}
          {card.kind === 'prod' && verdict !== 'exact' ? (
            <button className="btn primary block" onClick={() => grade(verdict === 'close' ? Rating.Hard : Rating.Again)}>
              Continuar ({verdict === 'close' ? `vuelve en ${intervals[Rating.Hard]}` : `vuelve en ${intervals[Rating.Again]}`}) <span className="kbd">Enter</span>
            </button>
          ) : (
            <div className="grades">
              {([1, 2, 3, 4] as Grade[])
                .filter((g) => card.kind === 'recog' || g >= 2)
                .map((g) => (
                  <button key={g} className={`grade g${g}`} onClick={() => grade(g)}>
                    {LABELS[g]}
                    <span>{intervals[g]}</span>
                  </button>
                ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
