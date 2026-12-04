import { useEffect, useState } from 'react';
import { db, exportAll, importAll, setSetting } from '../lib/db';
import { loadVoices, speak } from '../lib/speech';
import { useSettings } from '../lib/util';

export default function SettingsPage() {
  const s = useSettings();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [code, setCode] = useState('');

  useEffect(() => {
    void loadVoices().then(setVoices);
  }, []);
  useEffect(() => setCode(s.accessCode), [s.accessCode]);

  const download = async () => {
    const json = await exportAll();
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ingles-diario-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const upload = async (f: File) => {
    try {
      await importAll(await f.text());
      setMsg('Copia restaurada correctamente.');
    } catch (e) {
      setMsg('No se pudo restaurar: ' + (e as Error).message);
    }
  };

  const resetAll = async () => {
    if (!confirm('¿Borrar todo tu progreso? No se puede deshacer (salvo que tengas una copia).')) return;
    await db.delete();
    location.href = '/';
  };

  return (
    <div>
      <h1>Ajustes</h1>

      <div className="card stack">
        <h3>Ritmo</h3>
        <label className="stack small">
          Palabras nuevas al día
          <select className="input" value={s.newPerDay} onChange={(e) => setSetting('newPerDay', Number(e.target.value))}>
            {[3, 5, 8, 10, 12, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="stack small">
          Objetivo diario (minutos)
          <select className="input" value={s.dailyGoalMin} onChange={(e) => setSetting('dailyGoalMin', Number(e.target.value))}>
            {[10, 15, 20, 30, 45].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="stack small">
          Retención deseada en el repaso
          <select className="input" value={s.retention} onChange={(e) => setSetting('retention', Number(e.target.value))}>
            <option value={0.85}>85% · menos repasos</option>
            <option value={0.9}>90% · recomendado</option>
            <option value={0.95}>95% · más repasos</option>
          </select>
        </label>
      </div>

      <div className="card stack">
        <h3>Voz</h3>
        <label className="stack small">
          Acento
          <select className="input" value={s.accent} onChange={(e) => setSetting('accent', e.target.value as 'en-GB' | 'en-US')}>
            <option value="en-GB">Británico</option>
            <option value="en-US">Americano</option>
          </select>
        </label>
        <label className="stack small">
          Voz ({voices.length} disponibles en este dispositivo)
          <select className="input" value={s.voiceURI ?? ''} onChange={(e) => setSetting('voiceURI', e.target.value || null)}>
            <option value="">Automática (la mejor para el acento)</option>
            {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>)}
          </select>
        </label>
        <label className="stack small">
          Velocidad: {s.speechRate.toFixed(2)}
          <input type="range" min={0.6} max={1.2} step={0.05} value={s.speechRate} onChange={(e) => setSetting('speechRate', Number(e.target.value))} />
        </label>
        <button className="btn" onClick={() => speak('Hello! This is how I sound. Practice a little every day.')}>🔊 Probar voz</button>
      </div>

      <div className="card stack">
        <h3>Conversación con IA</h3>
        <p className="small muted">Si la app está protegida con un código de acceso, escríbelo aquí. Lo da quien administra la app.</p>
        <div className="row">
          <input className="input" placeholder="Código de acceso" value={code} onChange={(e) => setCode(e.target.value)} />
          <button className="btn primary" onClick={() => { void setSetting('accessCode', code.trim()); setMsg('Código guardado.'); }}>Guardar</button>
        </div>
      </div>

      <div className="card stack">
        <h3>Tus datos</h3>
        <p className="small muted">Tu progreso se guarda en este dispositivo. Haz una copia de vez en cuando o para pasarlo a otro dispositivo.</p>
        <button className="btn" onClick={download}>⬇️ Descargar copia de seguridad</button>
        <label className="btn">
          ⬆️ Restaurar copia
          <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
        <button className="btn" onClick={async () => { await setSetting('onboarded', false); location.href = '/bienvenida'; }}>Repetir prueba de nivel</button>
        <button className="btn bad" onClick={resetAll}>Borrar todo mi progreso</button>
        {msg && <div className="small">{msg}</div>}
      </div>

      <p className="tiny muted center">Inglés Diario · v1.0 · Repaso con FSRS (código abierto)</p>
    </div>
  );
}
