import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { buildTest, scoreTest, wordsToMarkKnown, type TestResult } from '../lib/levelTest';
import { db, setSetting } from '../lib/db';
import { ALWAYS_KNOWN, cefrFromWords, WORD_BY_ID } from '../lib/vocab';

const PAGE = 12;

export default function Onboarding() {
  const nav = useNavigate();
  const [step, setStep] = useState<'intro' | 'test' | 'result'>('intro');
  const items = useMemo(() => buildTest(8, 12), []);
  const [answers, setAnswers] = useState<Map<number, boolean>>(new Map());
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<TestResult | null>(null);
  const [newPerDay, setNewPerDay] = useState(8);
  const [saving, setSaving] = useState(false);
  const pages = Math.ceil(items.length / PAGE);

  const toggle = (i: number) => {
    const m = new Map(answers);
    m.set(i, !m.get(i));
    setAnswers(m);
  };

  const finishTest = () => {
    setResult(scoreTest(items, answers));
    setStep('result');
  };

  const start = async (skipTest: boolean) => {
    setSaving(true);
    // Las palabras gramaticales básicas se dan por sabidas siempre
    await db.words.bulkPut([...ALWAYS_KNOWN].filter((id) => WORD_BY_ID.has(id)).map((wordId) => ({ wordId, status: 'known' as const, source: 'test' as const, updatedAt: new Date() })));
    if (!skipTest && result) {
      const yesIds = new Set(items.filter((it, i) => it.id && answers.get(i)).map((it) => it.id!));
      const ids = wordsToMarkKnown(result, yesIds);
      const now = new Date();
      await db.words.bulkPut(ids.map((wordId) => ({ wordId, status: 'known' as const, source: 'test' as const, updatedAt: now })));
      await setSetting('estimatedWords', result.estimatedWords);
    }
    await setSetting('newPerDay', newPerDay);
    await setSetting('onboarded', true);
    nav('/', { replace: true });
  };

  if (step === 'intro') {
    return (
      <div className="stack" style={{ paddingTop: 24 }}>
        <div className="center">
          <div className="brand-dot" style={{ width: 64, height: 64, fontSize: '1.4rem', margin: '0 auto 12px', borderRadius: 18 }}>EN</div>
          <h1>Inglés Diario</h1>
          <p className="muted">15–20 minutos al día. Basado en lo que funciona según la investigación.</p>
        </div>
        <div className="card">
          <h3>Cómo funciona</h3>
          <div className="stack small">
            <div>🔁 <b>Repaso espaciado (FSRS):</b> repasas cada palabra justo antes de olvidarla, intentando recordarla tú, no solo reconocerla.</div>
            <div>🆕 <b>Palabras por frecuencia:</b> primero las que más se usan; con unas 2.000 entiendes la mayor parte del inglés cotidiano.</div>
            <div>📖 <b>Lectura a tu nivel:</b> textos donde ya conoces el 95–98% de las palabras, con audio y traducción al tocar.</div>
            <div>💬 <b>Conversación con IA por tareas:</b> pedir en un café, una entrevista… con corrección que te hace autocorregirte.</div>
          </div>
        </div>
        <div className="card">
          <h3>Primero, una prueba rápida (3 minutos)</h3>
          <p className="small muted">
            Verás palabras en inglés. Marca solo las que sepas qué significan. Algunas son inventadas: si las marcas, la prueba lo tiene en cuenta, así que sé honesto.
          </p>
          <button className="btn primary block" onClick={() => setStep('test')}>Empezar la prueba</button>
          <button className="btn ghost block mt" onClick={() => start(true)} disabled={saving}>Soy principiante total, saltar prueba</button>
        </div>
      </div>
    );
  }

  if (step === 'test') {
    const slice = items.slice(page * PAGE, (page + 1) * PAGE);
    return (
      <div className="stack" style={{ paddingTop: 12 }}>
        <div className="row between">
          <h2>¿Sabes qué significan?</h2>
          <span className="pill gray">{page + 1} / {pages}</span>
        </div>
        <div className="progress"><div style={{ width: `${((page + 1) / pages) * 100}%` }} /></div>
        <p className="small muted">Toca las palabras que conoces. Deja sin marcar las que no.</p>
        <div className="grid2">
          {slice.map((it, k) => {
            const i = page * PAGE + k;
            const on = !!answers.get(i);
            return (
              <button key={i} className={`btn ${on ? 'good' : ''}`} style={{ minHeight: 54, fontSize: '1.05rem' }} onClick={() => toggle(i)}>
                {on ? '✓ ' : ''}{it.word}
              </button>
            );
          })}
        </div>
        <div className="row mt">
          {page > 0 && <button className="btn" onClick={() => setPage(page - 1)}>Atrás</button>}
          <div className="grow" />
          {page < pages - 1 ? (
            <button className="btn primary" onClick={() => setPage(page + 1)}>Siguiente</button>
          ) : (
            <button className="btn primary" onClick={finishTest}>Ver resultado</button>
          )}
        </div>
      </div>
    );
  }

  const est = result?.estimatedWords ?? 0;
  return (
    <div className="stack" style={{ paddingTop: 12 }}>
      <h2>Tu punto de partida</h2>
      <div className="card center">
        <div className="muted small">Vocabulario estimado (de las 1.900 palabras más frecuentes)</div>
        <div className="big-word">{est.toLocaleString('es-ES')}</div>
        <span className="pill">Nivel aproximado: {cefrFromWords(est)}</span>
        {result && result.falseAlarmRate > 0.25 && (
          <p className="small mt" style={{ color: 'var(--warn)' }}>
            Marcaste varias palabras inventadas, así que hemos sido prudentes con la estimación.
          </p>
        )}
      </div>
      <div className="card">
        <h3>¿Cuántas palabras nuevas al día?</h3>
        <p className="small muted">Cada palabra nueva genera repasos los días siguientes. 8 al día son unas 240 al mes y caben en 15–20 minutos.</p>
        <div className="grid3">
          {[5, 8, 12].map((n) => (
            <button key={n} className={`btn ${newPerDay === n ? 'primary' : ''}`} onClick={() => setNewPerDay(n)}>
              {n} {n === 5 ? '· suave' : n === 8 ? '· normal' : '· intenso'}
            </button>
          ))}
        </div>
      </div>
      <button className="btn primary block" onClick={() => start(false)} disabled={saving}>Empezar a aprender</button>
    </div>
  );
}
