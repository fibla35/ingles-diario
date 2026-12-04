import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { TASKS } from '../data/tasks';
import { chatTurn, checkRetry, type TurnResult } from '../lib/api';
import { bumpDay, db } from '../lib/db';
import { estimatedLevel } from '../lib/daily';
import { initDictation, listen, speak, stopSpeaking, type Listener } from '../lib/speech';
import { addWordToSrs, lapseWord } from '../lib/srs';
import { addCustomWord } from '../lib/words';
import { lemmaOf, WORD_BY_ID } from '../lib/vocab';
import Speak from '../components/Speak';

type Item =
  | { kind: 'ai'; text: string }
  | { kind: 'me'; text: string }
  | { kind: 'fb'; fb: TurnResult['feedback']; original: string; retry?: { text: string; ok: boolean; comment: string }; revealed: boolean }
  | { kind: 'added'; words: string[] };

export default function Chat() {
  const { id } = useParams();
  const task = TASKS.find((t) => t.id === id);
  const [items, setItems] = useState<Item[]>(() => (task ? [{ kind: 'ai', text: task.opening }] : []));
  const [history, setHistory] = useState<{ role: 'user' | 'assistant'; content: string }[]>(() => (task ? [{ role: 'assistant', content: task.opening }] : []));
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [micOk, setMicOk] = useState(false);
  useEffect(() => {
    void initDictation().then(setMicOk);
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [goalsMet, setGoalsMet] = useState<number[]>([]);
  const [complete, setComplete] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [showPhrases, setShowPhrases] = useState(false);
  const [pendingReply, setPendingReply] = useState<string | null>(null);
  const [retryMode, setRetryMode] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [listening, setListening] = useState(false);
  const [corrections, setCorrections] = useState(0);
  const [level, setLevel] = useState('A2');
  const logId = useRef<number | null>(null);
  const listener = useRef<Listener | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void estimatedLevel().then(setLevel);
    if (task) void speak(task.opening);
    return () => stopSpeaking();
  }, [task]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [items, busy]);

  if (!task) return <p>Tarea no encontrada. <Link to="/hablar">Volver</Link></p>;

  const saveLog = async (hist: typeof history, goals: number[], done: boolean, corr: number) => {
    const row = { taskId: task.id, startedAt: new Date(), messages: hist, goalsMet: goals, completed: done, corrections: corr };
    if (logId.current == null) logId.current = (await db.chats.add(row)) as number;
    else await db.chats.update(logId.current, { messages: hist, goalsMet: goals, completed: done, corrections: corr });
  };

  const showReply = (text: string) => {
    setItems((it) => [...it, { kind: 'ai', text }]);
    if (autoSpeak) void speak(text);
  };

  const addWords = async (words: TurnResult['words_to_review']) => {
    const added: string[] = [];
    for (const w of words.slice(0, 3)) {
      const en = w.en.trim();
      if (!en) continue;
      const lemma = !en.includes(' ') ? lemmaOf(en) : undefined;
      if (lemma && WORD_BY_ID.has(lemma)) await lapseWord(lemma, 'chat');
      else {
        const cid = await addCustomWord(en, w.es, w.example, '', 'chat');
        await addWordToSrs(cid, 'chat');
      }
      added.push(`${en} (${w.es})`);
    }
    if (added.length) setItems((it) => [...it, { kind: 'added', words: added }]);
  };

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    stopSpeaking();
    setError(null);

    if (retryMode) {
      // Segundo intento del usuario tras una corrección
      const fbIndex = items.map((i) => i.kind).lastIndexOf('fb');
      const fbItem = items[fbIndex] as Extract<Item, { kind: 'fb' }>;
      setBusy(true);
      try {
        const r = await checkRetry(task.id, fbItem.original, fbItem.fb.corrected, text);
        setItems((it) => it.map((x, i) => (i === fbIndex ? { ...fbItem, retry: { text, ok: r.ok, comment: r.comment_es }, revealed: true } : x)));
        setInput('');
        setRetryMode(false);
        if (pendingReply) showReply(pendingReply);
        setPendingReply(null);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }

    const hist = [...history, { role: 'user' as const, content: text }];
    setItems((it) => [...it, { kind: 'me', text }]);
    setInput('');
    setBusy(true);
    setShowHint(false);
    try {
      const r = await chatTurn(task.id, level, hist);
      const newHist = [...hist, { role: 'assistant' as const, content: r.reply }];
      setHistory(newHist);
      setGoalsMet(r.goals_met.filter((g) => g >= 0 && g < task.goals.length));
      setHint(r.hint_es);
      const corr = corrections + (r.feedback.status === 'error' ? 1 : 0);
      setCorrections(corr);
      setItems((it) => [...it, { kind: 'fb', fb: r.feedback, original: text, revealed: r.feedback.status !== 'error' }]);
      void addWords(r.words_to_review);
      if (r.feedback.status === 'error') {
        setPendingReply(r.reply);
        setRetryMode(true);
      } else showReply(r.reply);
      void bumpDay({ chatTurns: 1 });
      if (r.task_complete) {
        setComplete(true);
        void bumpDay({ steps: { chat: true } });
      }
      await saveLog(newHist, r.goals_met, r.task_complete, corr);
    } catch (e) {
      setError((e as Error).message);
      setItems((it) => it.slice(0, -1));
      setInput(text);
    } finally {
      setBusy(false);
    }
  };

  const skipRetry = () => {
    const fbIndex = items.map((i) => i.kind).lastIndexOf('fb');
    setItems((it) => it.map((x, i) => (i === fbIndex && x.kind === 'fb' ? { ...x, revealed: true } : x)));
    setRetryMode(false);
    if (pendingReply) showReply(pendingReply);
    setPendingReply(null);
  };

  const toggleMic = async () => {
    if (listening) {
      listener.current?.stop();
      return;
    }
    stopSpeaking();
    const base = input ? input + ' ' : '';
    const l = await listen(
      (t) => setInput(base + t),
      (err) => {
        setListening(false);
        if (err && err !== 'no-speech' && err !== 'aborted') setError('No se pudo usar el micrófono: ' + err);
      },
    );
    if (l) {
      listener.current = l;
      setListening(true);
    }
  };

  return (
    <div>
      <Link to="/hablar" className="small">‹ Tareas</Link>
      <h1 className="mt">{task.emoji} {task.title}</h1>
      <div className="card tight">
        <p className="small">{task.scenario}</p>
        <div className="stack small">
          {task.goals.map((g, i) => (
            <div key={i} className={goalsMet.includes(i) ? 'ok-text' : 'muted'}>
              {goalsMet.includes(i) ? '✅' : '⬜'} {g}
            </div>
          ))}
        </div>
        <div className="row wrap mt">
          <button className="btn small ghost" onClick={() => setShowPhrases(!showPhrases)}>{showPhrases ? 'Ocultar frases útiles' : 'Frases útiles'}</button>
          <label className="row tiny muted" style={{ marginLeft: 'auto' }}>
            <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} /> Leer respuestas en voz alta
          </label>
        </div>
        {showPhrases && (
          <div className="stack small mt">
            {task.usefulPhrases.map(([en, es]) => (
              <div key={en} className="row">
                <Speak text={en} small /> <span><b>{en}</b> <span className="muted">· {es}</span></span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="chat">
        {items.map((it, i) => {
          if (it.kind === 'ai')
            return (
              <div key={i} className="bubble ai">
                {it.text}{' '}
                <button className="icon-btn" style={{ fontSize: '0.85rem', padding: 0 }} onClick={() => speak(it.text)} aria-label="Escuchar">🔊</button>
              </div>
            );
          if (it.kind === 'me') return <div key={i} className="bubble me">{it.text}</div>;
          if (it.kind === 'added')
            return <div key={i} className="tiny muted" style={{ alignSelf: 'center' }}>📌 Añadido a tu repaso: {it.words.join(', ')}</div>;
          const fb = it.fb;
          return (
            <div key={i} className={`fb ${fb.status}`}>
              {fb.status === 'perfect' && <span>✓ ¡Perfecto!</span>}
              {fb.status === 'minor' && (
                <>
                  <div>💡 Más natural: <b>{fb.corrected}</b> <Speak text={fb.corrected} small /></div>
                  {fb.explanation_es && <div className="small">{fb.explanation_es}</div>}
                </>
              )}
              {fb.status === 'error' && (
                <>
                  <div className="small">✏️ {fb.explanation_es}</div>
                  {!it.revealed && fb.retry_prompt_es && <div className="small mt"><b>Pista:</b> {fb.retry_prompt_es}</div>}
                  {!it.revealed && <div className="small mt"><b>Escribe la frase corregida</b> (o pulsa «Ver solución»).</div>}
                  {it.retry && (
                    <div className="small mt">
                      Tu intento: «{it.retry.text}» — {it.retry.ok ? <b className="ok-text">¡bien corregido!</b> : <b className="bad-text">todavía no</b>}
                      <div>{it.retry.comment}</div>
                    </div>
                  )}
                  {it.revealed && <div className="mt">Correcto: <b>{fb.corrected}</b> <Speak text={fb.corrected} small /></div>}
                </>
              )}
            </div>
          );
        })}
        {busy && <div className="bubble ai muted">…</div>}
        <div ref={endRef} />
      </div>

      {complete ? (
        <div className="card mt" style={{ background: 'var(--good-soft)', borderColor: 'transparent' }}>
          <h3>🎉 ¡Tarea completada!</h3>
          <p className="small">
            {history.filter((m) => m.role === 'user').length} intervenciones · {corrections} {corrections === 1 ? 'corrección' : 'correcciones'}. Las palabras que te faltaron ya están en tu repaso.
          </p>
          <div className="row">
            <Link to="/" className="btn primary">Volver a Hoy</Link>
            <Link to="/hablar" className="btn">Otra tarea</Link>
          </div>
        </div>
      ) : (
        <div className="composer">
          {error && <div className="small bad-text mb">{error} {error.includes('Ajustes') && <Link to="/ajustes">Ir a Ajustes</Link>}</div>}
          {showHint && hint && <div className="small muted mb">💭 {hint}</div>}
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <textarea
              className="input grow"
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder={retryMode ? 'Escribe tu frase corregida…' : 'Escribe en inglés… (si no sabes una palabra, ponla en español)'}
              disabled={busy}
            />
            {micOk && (
              <button type="button" className={`btn ${listening ? 'bad' : ''}`} onClick={toggleMic} aria-label="Hablar" title="Hablar">
                {listening ? '⏹' : '🎤'}
              </button>
            )}
            <button className="btn primary" type="submit" disabled={busy || !input.trim()}>➤</button>
          </form>
          <div className="row mt">
            {retryMode ? (
              <button className="btn small ghost" onClick={skipRetry}>Ver solución y seguir</button>
            ) : (
              hint && <button className="btn small ghost" onClick={() => setShowHint(!showHint)}>¿Qué digo ahora?</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
