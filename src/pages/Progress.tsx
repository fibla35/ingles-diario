import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { generalCoverage, knownCounts, lastNDays, streak } from '../lib/daily';
import { cefrFromWords, TOTAL_WORDS } from '../lib/vocab';
import { State } from '../lib/srs';

const DAYS_ES = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

export default function Progress() {
  const data = useLiveQuery(async () => {
    const counts = await knownCounts();
    const cov = await generalCoverage();
    const days = await lastNDays(14);
    const st = await streak();
    const allDays = await db.days.toArray();
    const since = new Date(Date.now() - 30 * 864e5);
    const recent = await db.reviews.where('reviewedAt').above(since).toArray();
    const mature = recent.filter((r) => r.stateBefore === State.Review);
    const retention = mature.length ? mature.filter((r) => r.rating > 1).length / mature.length : null;
    const cards = await db.cards.toArray();
    const forecast = Array.from({ length: 7 }, (_, i) => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() + i);
      const end = new Date(start.getTime() + 864e5);
      return cards.filter((c) => (i === 0 ? c.due < end : c.due >= start && c.due < end)).length;
    });
    const chatsDone = await db.chats.filter((c) => c.completed).count();
    const textsRead = (await db.texts.toArray()).reduce((s, t) => s + t.timesRead, 0);
    return {
      counts,
      cov,
      days,
      st,
      retention,
      forecast,
      chatsDone,
      textsRead,
      totalMin: Math.round(allDays.reduce((s, d) => s + d.seconds, 0) / 60),
      totalReviews: allDays.reduce((s, d) => s + d.reviews, 0),
      activeDays: allDays.filter((d) => d.seconds > 60 || d.reviews > 0).length,
    };
  }, []);

  if (!data) return <p className="muted">Cargando…</p>;
  const maxMin = Math.max(5, ...data.days.map((d) => d.seconds / 60));
  const maxF = Math.max(5, ...data.forecast);
  const covPct = Math.round(data.cov * 100);

  return (
    <div>
      <h1>Tu progreso</h1>
      <div className="card hero">
        <div className="small muted">Entiendes aproximadamente</div>
        <div className="big-word">{covPct}% <span style={{ fontSize: '1rem', fontWeight: 500 }}>de las palabras de un texto típico</span></div>
        <div className="progress mt"><div style={{ width: `${covPct}%` }} /></div>
        <p className="tiny muted mt">Calculado con la frecuencia real de cada palabra en inglés. Para leer con soltura hace falta el 95–98%; las palabras frecuentes son las que más suben este número.</p>
      </div>

      <div className="grid3">
        <div className="card stat"><b>{data.counts.known.toLocaleString('es-ES')}</b><span className="small muted">conocidas</span></div>
        <div className="card stat"><b>{data.counts.learning}</b><span className="small muted">en estudio</span></div>
        <div className="card stat"><b>{cefrFromWords(data.counts.total).split(' ')[0]}</b><span className="small muted">nivel aprox.</span></div>
        <div className="card stat"><b>🔥 {data.st}</b><span className="small muted">racha</span></div>
        <div className="card stat"><b>{data.totalMin}</b><span className="small muted">minutos en total</span></div>
        <div className="card stat"><b>{data.retention == null ? '—' : `${Math.round(data.retention * 100)}%`}</b><span className="small muted">retención 30 d</span></div>
      </div>

      <div className="card">
        <h3>Minutos al día (últimas 2 semanas)</h3>
        <div className="bars">
          {data.days.map((d) => (
            <div key={d.date} style={{ height: `${(d.seconds / 60 / maxMin) * 100}%` }} title={`${d.date}: ${Math.round(d.seconds / 60)} min`} />
          ))}
        </div>
        <div className="bars-labels">
          {data.days.map((d) => <span key={d.date}>{DAYS_ES[new Date(d.date + 'T12:00').getDay()]}</span>)}
        </div>
      </div>

      <div className="card">
        <h3>Repasos previstos (próximos 7 días)</h3>
        <div className="bars">
          {data.forecast.map((n, i) => (
            <div key={i} style={{ height: `${(n / maxF) * 100}%`, background: 'var(--brand-2)' }} title={`${n} tarjetas`} />
          ))}
        </div>
        <div className="bars-labels">
          {data.forecast.map((n, i) => <span key={i}>{i === 0 ? 'hoy' : `+${i}`} · {n}</span>)}
        </div>
      </div>

      <div className="card">
        <div className="list-item"><span>Palabras de la lista de frecuencia vistas</span><b>{data.counts.total} / {TOTAL_WORDS}</b></div>
        <div className="list-item"><span>Repasos hechos</span><b>{data.totalReviews}</b></div>
        <div className="list-item"><span>Textos leídos</span><b>{data.textsRead}</b></div>
        <div className="list-item"><span>Conversaciones completadas</span><b>{data.chatsDone}</b></div>
        <div className="list-item"><span>Días activos</span><b>{data.activeDays}</b></div>
      </div>
      <Link to="/palabras" className="btn block">📚 Ver mis palabras</Link>
    </div>
  );
}
