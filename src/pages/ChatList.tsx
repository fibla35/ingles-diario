import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { TASKS } from '../data/tasks';
import { db } from '../lib/db';
import { recommendedTask } from '../lib/daily';

export default function ChatList() {
  const done = useLiveQuery(async () => {
    const rows = await db.chats.toArray();
    const m = new Map<string, number>();
    rows.filter((r) => r.completed).forEach((r) => m.set(r.taskId, (m.get(r.taskId) ?? 0) + 1));
    return m;
  }, []);
  const rec = useLiveQuery(() => recommendedTask(), []);
  return (
    <div>
      <h1>Hablar</h1>
      <p className="small muted">
        Conversaciones con un objetivo concreto. La IA hace un papel, te corrige en cada turno y te pide que intentes corregirte tú: es lo que más ayuda según los estudios.
      </p>
      {(['A1', 'A2', 'B1', 'B2'] as const).map((lvl) => (
        <div key={lvl} className="card">
          <h3>Nivel {lvl}</h3>
          {TASKS.filter((t) => t.level === lvl).map((t) => (
            <Link key={t.id} to={`/hablar/${t.id}`} className="list-item">
              <div>
                <div className="row wrap">
                  <b>{t.emoji} {t.title}</b>
                  {rec?.id === t.id && <span className="pill">Para ti</span>}
                </div>
                <div className="small muted">{t.goals.length} objetivos</div>
              </div>
              {done?.get(t.id) ? <span className="pill good">✓ {done.get(t.id)! > 1 ? `×${done.get(t.id)}` : ''}</span> : <span className="muted">›</span>}
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}
