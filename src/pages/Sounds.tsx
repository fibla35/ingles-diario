import { useEffect, useState } from 'react';
import { englishVoices, loadVoices, speak } from '../lib/speech';
import { db } from '../lib/db';
import { shuffle } from '../lib/util';

// Entrenamiento de percepción con pares mínimos (inspirado en HVPT: muchas voces distintas).
interface Contrast {
  id: string;
  name: string;
  tip: string;
  pairs: [string, string][];
}

const CONTRASTS: Contrast[] = [
  { id: 'i', name: 'ee /iː/ vs i /ɪ/', tip: '/iː/ es larga y tensa (sonríe un poco); /ɪ/ es corta y relajada, casi entre «i» y «e».', pairs: [['sheep', 'ship'], ['leave', 'live'], ['feet', 'fit'], ['seat', 'sit'], ['eat', 'it'], ['heel', 'hill'], ['cheap', 'chip'], ['sleep', 'slip'], ['peel', 'pill'], ['green', 'grin']] },
  { id: 'ae', name: 'a /æ/ vs u /ʌ/', tip: '/æ/ (cat) se abre mucho la boca, entre «a» y «e»; /ʌ/ (cut) es una «a» corta y relajada.', pairs: [['cat', 'cut'], ['hat', 'hut'], ['bag', 'bug'], ['cap', 'cup'], ['ran', 'run'], ['match', 'much'], ['bat', 'but'], ['fan', 'fun']] },
  { id: 'bv', name: 'b vs v', tip: 'En inglés la /v/ se hace con los dientes de arriba sobre el labio de abajo, y vibra. La /b/ junta los dos labios.', pairs: [['berry', 'very'], ['ban', 'van'], ['best', 'vest'], ['boat', 'vote'], ['bet', 'vet'], ['curb', 'curve'], ['bowl', 'vole']] },
  { id: 'u', name: 'oo /uː/ vs u /ʊ/', tip: '/uː/ es larga con labios redondeados; /ʊ/ es corta y relajada.', pairs: [['pool', 'pull'], ['fool', 'full'], ['Luke', 'look'], ['suit', 'soot'], ['who\'d', 'hood']] },
  { id: 'sh', name: 'sh /ʃ/ vs ch /tʃ/', tip: '/ʃ/ es un sonido continuo, como pedir silencio; /tʃ/ es como la «ch» española, con un golpe inicial.', pairs: [['share', 'chair'], ['shoes', 'choose'], ['wash', 'watch'], ['sheep', 'cheap'], ['ship', 'chip'], ['shop', 'chop']] },
  { id: 'j', name: 'j /dʒ/ vs y /j/', tip: '/dʒ/ (jet) suena como «ch» pero con vibración; /j/ (yet) es como la «i» de «hielo» suave.', pairs: [['jet', 'yet'], ['jam', 'yam'], ['joke', 'yolk'], ['jaw', 'yaw'], ['Jess', 'yes']] },
  { id: 'th', name: 's vs th /θ/', tip: '/θ/ es como la «z» del castellano del norte: la lengua entre los dientes.', pairs: [['sink', 'think'], ['sick', 'thick'], ['sum', 'thumb'], ['mouse', 'mouth'], ['sing', 'thing'], ['pass', 'path']] },
];

interface Trial {
  pair: [string, string];
  target: 0 | 1;
  voice: SpeechSynthesisVoice | undefined;
  rate: number;
}

const ROUND = 16;

export default function Sounds() {
  const [contrast, setContrast] = useState<Contrast | null>(null);
  const [trials, setTrials] = useState<Trial[]>([]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<0 | 1 | null>(null);
  const [correct, setCorrect] = useState(0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [stats, setStats] = useState<Record<string, { right: number; total: number }>>({});

  useEffect(() => {
    void loadVoices().then((v) => setVoices(v.length ? v : englishVoices()));
    void db.settings.get('soundStats').then((r) => r && setStats(r.value as typeof stats));
  }, []);

  const start = (c: Contrast) => {
    const ts: Trial[] = [];
    for (let k = 0; k < ROUND; k++) {
      const pair = c.pairs[Math.floor(Math.random() * c.pairs.length)];
      ts.push({
        pair: Math.random() < 0.5 ? pair : [pair[1], pair[0]],
        target: Math.random() < 0.5 ? 0 : 1,
        voice: voices.length ? voices[Math.floor(Math.random() * voices.length)] : undefined,
        rate: 0.8 + Math.random() * 0.3,
      });
    }
    setContrast(c);
    setTrials(shuffle(ts));
    setI(0);
    setCorrect(0);
    setPicked(null);
  };

  const t = trials[i];
  useEffect(() => {
    if (t && picked === null) void speak(t.pair[t.target], { voice: t.voice, rate: t.rate });
  }, [t, picked]);

  const pick = async (k: 0 | 1) => {
    if (!t || picked !== null || !contrast) return;
    setPicked(k);
    const ok = k === t.target;
    if (ok) setCorrect((c) => c + 1);
    const cur = stats[contrast.id] ?? { right: 0, total: 0 };
    const next = { ...stats, [contrast.id]: { right: cur.right + (ok ? 1 : 0), total: cur.total + 1 } };
    setStats(next);
    await db.settings.put({ key: 'soundStats', value: next });
  };

  if (!contrast) {
    return (
      <div>
        <h1>Sonidos difíciles</h1>
        <p className="small muted">
          Escucha una palabra y elige cuál has oído. Entrenar el oído con pares de sonidos que en español no existen, y con voces variadas, mejora la percepción y se transfiere a voces nuevas.
        </p>
        <p className="tiny muted">Voces en inglés disponibles en tu dispositivo: {voices.length || 'cargando…'}. Cuantas más haya, mejor (en Ajustes del sistema puedes instalar más).</p>
        <div className="card">
          {CONTRASTS.map((c) => {
            const s = stats[c.id];
            return (
              <button key={c.id} className="list-item btn ghost" style={{ width: '100%', justifyContent: 'space-between', color: 'var(--ink)' }} onClick={() => start(c)}>
                <span><b>{c.name}</b> <span className="small muted">· {c.pairs[0].join(' / ')}</span></span>
                {s ? <span className="pill">{Math.round((s.right / s.total) * 100)}%</span> : <span className="muted">›</span>}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (!t) {
    return (
      <div className="card center">
        <h2>{correct} de {ROUND} 🎧</h2>
        <p className="muted small">{correct >= 14 ? '¡Excelente oído!' : correct >= 11 ? 'Muy bien, sigue practicando.' : 'Este contraste cuesta: repítelo unos días seguidos y notarás la diferencia.'}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn primary" onClick={() => start(contrast)}>Otra ronda</button>
          <button className="btn" onClick={() => setContrast(null)}>Otros sonidos</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <button className="btn small ghost" onClick={() => setContrast(null)}>‹ Sonidos</button>
      <div className="row between mt">
        <h2>{contrast.name}</h2>
        <span className="pill gray">{i + 1} / {ROUND}</span>
      </div>
      <p className="small muted">{contrast.tip}</p>
      <div className="card flash">
        <button className="btn" style={{ margin: '0 auto', fontSize: '1.4rem', padding: '14px 26px' }} onClick={() => speak(t.pair[t.target], { voice: t.voice, rate: t.rate })}>
          🔊 Escuchar otra vez
        </button>
        <p className="muted small">¿Qué palabra has oído?</p>
        <div className="grid2">
          {[0, 1].map((k) => {
            let cls = 'btn';
            if (picked !== null) cls += k === t.target ? ' good' : k === picked ? ' bad' : '';
            return (
              <button key={k} className={cls} style={{ fontSize: '1.3rem', minHeight: 64 }} onClick={() => pick(k as 0 | 1)}>
                {t.pair[k]}
              </button>
            );
          })}
        </div>
        {picked !== null && (
          <>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn small" onClick={() => speak(t.pair[0], { voice: t.voice, rate: t.rate })}>🔊 {t.pair[0]}</button>
              <button className="btn small" onClick={() => speak(t.pair[1], { voice: t.voice, rate: t.rate })}>🔊 {t.pair[1]}</button>
            </div>
            <button className="btn primary" onClick={() => { setPicked(null); setI(i + 1); }}>Siguiente</button>
          </>
        )}
      </div>
    </div>
  );
}
