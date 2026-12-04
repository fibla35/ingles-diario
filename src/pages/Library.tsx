import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { rankTexts } from '../lib/daily';

const LEVELS = ['Recomendados', 'A1', 'A2', 'B1', 'B2'] as const;

export default function Library() {
  const [tab, setTab] = useState<(typeof LEVELS)[number]>('Recomendados');
  const items = useLiveQuery(() => rankTexts(), []);
  if (!items) return <p className="muted">Cargando…</p>;
  const list = tab === 'Recomendados' ? items : items.filter((i) => i.text.level === tab).sort((a, b) => b.coverage - a.coverage);
  return (
    <div>
      <h1>Leer y escuchar</h1>
      <p className="small muted">Lo ideal es leer textos en los que ya conozcas el 95–98% de las palabras: así entiendes el sentido y aprendes las nuevas por contexto.</p>
      <div className="tabs">
        {LEVELS.map((l) => (
          <button key={l} className={tab === l ? 'on' : ''} onClick={() => setTab(l)}>{l}</button>
        ))}
      </div>
      <div className="card">
        {list.map((it, i) => {
          const pct = Math.round(it.coverage * 100);
          const cls = pct >= 95 ? 'good' : pct >= 90 ? 'warn' : 'bad';
          return (
            <Link key={it.text.id} to={`/leer/${it.text.id}`} className="list-item">
              <div>
                <div className="row wrap">
                  <b>{it.text.title}</b>
                  {tab === 'Recomendados' && i === 0 && <span className="pill">Para ti</span>}
                  {it.read > 0 && <span className="pill gray">Leído {it.read > 1 ? `×${it.read}` : ''}</span>}
                </div>
                <div className="small muted">{it.text.titleEs} · {it.text.topic} · {it.text.level}</div>
              </div>
              <span className={`pill ${cls}`} title="Porcentaje de palabras que conoces">{pct}%</span>
            </Link>
          );
        })}
      </div>
      <p className="tiny muted">El porcentaje indica cuántas palabras del texto conoces ya. Por debajo del 90% cuesta seguirlo: mejor aprender antes más palabras.</p>
    </div>
  );
}
