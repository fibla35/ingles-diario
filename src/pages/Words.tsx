import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type WordStatus } from '../lib/db';
import { WORDS } from '../lib/vocab';
import { addWordToSrs, markKnown } from '../lib/srs';
import Speak from '../components/Speak';

type Filter = 'all' | 'learning' | 'known' | 'unseen' | 'custom';
const FILTERS: [Filter, string][] = [['all', 'Todas'], ['learning', 'En estudio'], ['known', 'Conocidas'], ['unseen', 'Sin ver'], ['custom', 'Añadidas por mí']];

export default function WordsPage() {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const statuses = useLiveQuery(async () => new Map((await db.words.toArray()).map((r) => [r.wordId, r.status])), []);
  const custom = useLiveQuery(() => db.custom.toArray(), []);

  const rows = useMemo(() => {
    if (!statuses || !custom) return [];
    const base = [
      ...WORDS.map((w) => ({ id: w.id, word: w.word, es: w.es, rank: w.rank as number | null, custom: false })),
      ...custom.map((c) => ({ id: c.id, word: c.word, es: c.es, rank: null, custom: true })),
    ];
    const needle = q.trim().toLowerCase();
    return base.filter((r) => {
      const st = statuses.get(r.id);
      if (filter === 'learning' && st !== 'learning') return false;
      if (filter === 'known' && st !== 'known') return false;
      if (filter === 'unseen' && (st || r.custom)) return false;
      if (filter === 'custom' && !r.custom) return false;
      if (needle && !r.word.toLowerCase().includes(needle) && !r.es.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [statuses, custom, q, filter]);

  if (!statuses) return <p className="muted">Cargando…</p>;

  const label = (st?: WordStatus) =>
    st === 'learning' ? <span className="pill warn">en estudio</span> : st === 'known' ? <span className="pill good">conocida</span> : st === 'ignored' ? <span className="pill gray">ignorada</span> : <span className="pill gray">sin ver</span>;

  return (
    <div>
      <h1>Mis palabras</h1>
      <input className="input mb" placeholder="Buscar en inglés o español…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="tabs">
        {FILTERS.map(([f, l]) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{l}</button>
        ))}
      </div>
      <p className="tiny muted">{rows.length} palabras{rows.length > 200 ? ' (se muestran las 200 primeras)' : ''}</p>
      <div className="card">
        {rows.slice(0, 200).map((r) => {
          const st = statuses.get(r.id);
          return (
            <div key={r.id} className="list-item">
              <div className="grow">
                <div className="row wrap">
                  <b>{r.word}</b>
                  {label(st)}
                  {r.rank && <span className="tiny muted">#{r.rank}</span>}
                </div>
                <div className="small muted">{r.es}</div>
              </div>
              <Speak text={r.word} small />
              {st !== 'learning' && <button className="btn small" onClick={() => addWordToSrs(r.id, 'manual')}>Estudiar</button>}
              {!st && <button className="btn small ghost" onClick={() => markKnown(r.id, 'manual')}>La sé</button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
