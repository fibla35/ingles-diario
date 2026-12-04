import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, todayKey } from '../lib/db';
import { rankTexts, recommendedTask, streak, knownCounts } from '../lib/daily';
import { useNow, useSettings } from '../lib/util';
import { cefrFromWords } from '../lib/vocab';

export default function Today() {
  const settings = useSettings();
  const now = useNow();
  const day = useLiveQuery(() => db.days.get(todayKey()), []);
  const due = useLiveQuery(() => db.cards.where('due').belowOrEqual(now).count(), [now]) ?? 0;
  const texts = useLiveQuery(() => rankTexts(), [day?.textsRead]);
  const task = useLiveQuery(() => recommendedTask(), [day?.chatTurns]);
  const st = useLiveQuery(() => streak(), [day]);
  const counts = useLiveQuery(() => knownCounts(), [day]);

  const minutes = Math.round((day?.seconds ?? 0) / 60);
  const goal = settings.dailyGoalMin;
  const learned = day?.newWords ?? 0;
  const text = texts?.[0];
  const steps = day?.steps ?? {};
  const reviewDone = (steps.review || (day?.reviews ?? 0) > 0) && due === 0;
  const learnDone = learned >= settings.newPerDay;
  const hour = now.getHours();
  const hello = hour < 13 ? 'Buenos días' : hour < 21 ? 'Buenas tardes' : 'Buenas noches';
  const allDone = reviewDone && learnDone && steps.read && steps.chat;

  return (
    <div>
      <div className="card hero">
        <div className="row between">
          <div>
            <h1 style={{ marginBottom: 2 }}>{hello} 👋</h1>
            <div className="small muted">
              {counts ? `${counts.total.toLocaleString('es-ES')} palabras · nivel ${cefrFromWords(counts.total)}` : '…'}
            </div>
          </div>
          <div className="center">
            <div style={{ fontSize: '1.6rem' }}>🔥 {st ?? 0}</div>
            <div className="tiny muted">días seguidos</div>
          </div>
        </div>
        <div className="mt">
          <div className="row between small">
            <span>Hoy: {minutes} de {goal} min</span>
            <span className="muted">{Math.min(100, Math.round((minutes / goal) * 100))}%</span>
          </div>
          <div className="progress"><div style={{ width: `${Math.min(100, (minutes / goal) * 100)}%` }} /></div>
        </div>
      </div>

      {allDone && (
        <div className="card center" style={{ background: 'var(--good-soft)', borderColor: 'transparent' }}>
          <b>¡Sesión de hoy completada! 🎉</b>
          <div className="small">Puedes seguir leyendo o conversando si te apetece; mañana tendrás nuevos repasos.</div>
        </div>
      )}

      <h2 className="mt">Tu sesión de hoy</h2>

      <Link to="/repaso" className={`step ${reviewDone ? 'done' : ''}`}>
        <span className="num">{reviewDone ? '✓' : 1}</span>
        <div>
          <b>Repaso espaciado</b>
          <div className="small muted">{due > 0 ? `${due} tarjetas pendientes · ~${Math.max(1, Math.round(due * 0.15))} min` : 'Nada pendiente ahora mismo'}</div>
        </div>
        <span className="chev">›</span>
      </Link>

      <Link to="/nuevas" className={`step ${learnDone ? 'done' : ''}`}>
        <span className="num">{learnDone ? '✓' : 2}</span>
        <div>
          <b>Palabras nuevas</b>
          <div className="small muted">{learned} de {settings.newPerDay} hoy · las más frecuentes que aún no sabes</div>
        </div>
        <span className="chev">›</span>
      </Link>

      <Link to={text ? `/leer/${text.text.id}` : '/leer'} className={`step ${steps.read ? 'done' : ''}`}>
        <span className="num">{steps.read ? '✓' : 3}</span>
        <div>
          <b>Lectura a tu nivel</b>
          <div className="small muted">
            {text ? `«${text.text.title}» · conoces el ${Math.round(text.coverage * 100)}% de sus palabras` : 'Cargando…'}
          </div>
        </div>
        <span className="chev">›</span>
      </Link>

      <Link to={task ? `/hablar/${task.id}` : '/hablar'} className={`step ${steps.chat ? 'done' : ''}`}>
        <span className="num">{steps.chat ? '✓' : 4}</span>
        <div>
          <b>Conversación con tarea</b>
          <div className="small muted">{task ? `${task.emoji} ${task.title}` : 'Cargando…'}</div>
        </div>
        <span className="chev">›</span>
      </Link>

      <div className="grid2 mt">
        <Link to="/sonidos" className="card tight" style={{ textDecoration: 'none', color: 'inherit' }}>
          <b>👂 Sonidos difíciles</b>
          <div className="small muted">ship / sheep, b / v…</div>
        </Link>
        <Link to="/palabras" className="card tight" style={{ textDecoration: 'none', color: 'inherit' }}>
          <b>📚 Mis palabras</b>
          <div className="small muted">Buscar y gestionar</div>
        </Link>
      </div>
    </div>
  );
}
