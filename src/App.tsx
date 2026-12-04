import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { db } from './lib/db';
import { useActiveTime, useNow, useSettings } from './lib/util';
import { loadVoices } from './lib/speech';
import { refreshScheduler } from './lib/srs';
import Today from './pages/Today';
import Review from './pages/Review';
import Learn from './pages/Learn';
import Library from './pages/Library';
import Reader from './pages/Reader';
import ChatList from './pages/ChatList';
import Chat from './pages/Chat';
import Progress from './pages/Progress';
import SettingsPage from './pages/Settings';
import Onboarding from './pages/Onboarding';
import WordsPage from './pages/Words';
import Sounds from './pages/Sounds';

function Nav() {
  const now = useNow();
  const due = useLiveQuery(() => db.cards.where('due').belowOrEqual(now).count(), [now]) ?? 0;
  const items = [
    { to: '/', ico: '☀️', label: 'Hoy', end: true },
    { to: '/repaso', ico: '🔁', label: 'Repaso', badge: due },
    { to: '/leer', ico: '📖', label: 'Leer' },
    { to: '/hablar', ico: '💬', label: 'Hablar' },
    { to: '/progreso', ico: '📈', label: 'Progreso' },
  ];
  return (
    <nav className="nav">
      <div className="nav-inner">
        {items.map((it) => (
          <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <span className="ico">{it.ico}</span>
            {it.label}
            {it.badge ? <span className="badge">{it.badge > 99 ? '99+' : it.badge}</span> : null}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export default function App() {
  const settings = useSettings();
  const loaded = useLiveQuery(() => db.settings.count(), []);
  const loc = useLocation();
  useActiveTime();
  useEffect(() => {
    void loadVoices();
  }, []);
  useEffect(() => {
    void refreshScheduler();
  }, [settings.retention]);

  if (loaded === undefined) return null;
  const onboarding = loc.pathname.startsWith('/bienvenida');
  if (!settings.onboarded && !onboarding) return <Navigate to="/bienvenida" replace />;

  return (
    <div className="app">
      {!onboarding && (
        <header className="topbar">
          <Link to="/" className="brand">
            <span className="brand-dot">EN</span> Inglés Diario
          </Link>
          <Link to="/ajustes" className="icon-btn" aria-label="Ajustes">
            ⚙️
          </Link>
        </header>
      )}
      <Routes>
        <Route path="/" element={<Today />} />
        <Route path="/bienvenida" element={<Onboarding />} />
        <Route path="/repaso" element={<Review />} />
        <Route path="/nuevas" element={<Learn />} />
        <Route path="/leer" element={<Library />} />
        <Route path="/leer/:id" element={<Reader />} />
        <Route path="/hablar" element={<ChatList />} />
        <Route path="/hablar/:id" element={<Chat />} />
        <Route path="/progreso" element={<Progress />} />
        <Route path="/palabras" element={<WordsPage />} />
        <Route path="/sonidos" element={<Sounds />} />
        <Route path="/ajustes" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {!onboarding && <Nav />}
    </div>
  );
}
