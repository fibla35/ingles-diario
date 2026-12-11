import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter, MemoryRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import { IS_ARTIFACT, IS_NATIVE, idbOverride, storage } from './lib/platform';

async function canUseIndexedDB(): Promise<boolean> {
  try {
    const idb = window.indexedDB;
    if (!idb) return false;
    return await new Promise<boolean>((resolve) => {
      const req = idb.open('__probe__');
      req.onsuccess = () => {
        req.result.close();
        resolve(true);
      };
      req.onerror = () => resolve(false);
      setTimeout(() => resolve(false), 3000);
    });
  } catch {
    return false;
  }
}

async function start() {
  if (IS_ARTIFACT) {
    // En la página publicada puede no haber IndexedDB: entonces los datos viven en memoria.
    if (!(await canUseIndexedDB())) {
      const fake = await import('fake-indexeddb');
      idbOverride.indexedDB = fake.indexedDB;
      idbOverride.IDBKeyRange = fake.IDBKeyRange as unknown as typeof IDBKeyRange;
      // Dexie consulta window.indexedDB internamente; si lanza error, lo sustituimos.
      for (const [k, v] of [['indexedDB', fake.indexedDB], ['IDBKeyRange', fake.IDBKeyRange]] as const) {
        try {
          Object.defineProperty(window, k, { value: v, configurable: true, writable: true });
        } catch {
          /* sin acceso: Dexie usará igualmente las opciones explícitas */
        }
      }
      storage.memoryOnly = true;
    }
  } else if (!IS_NATIVE) {
    registerSW({ immediate: true });
  }
  const { default: App } = await import('./App');
  // En Android, HashRouter mantiene el botón atrás del sistema y funciona con rutas relativas.
  const Router = IS_ARTIFACT ? MemoryRouter : IS_NATIVE ? HashRouter : BrowserRouter;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Router>
        <App />
      </Router>
    </StrictMode>,
  );
}

void start();
