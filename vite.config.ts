import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// En desarrollo, sirve /api/chat con el mismo código que la función de Vercel.
function devApi(): Plugin {
  return {
    name: 'dev-api',
    configureServer(server) {
      server.middlewares.use('/api/chat', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          return res.end();
        }
        let raw = '';
        for await (const chunk of req) raw += chunk;
        const mod = await server.ssrLoadModule('/api/_tutor.ts');
        const { status, json } = await mod.handleChat(JSON.parse(raw || '{}'), req.headers['x-access-code']);
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(json));
      });
    },
  };
}

const TARGET = process.env.VITE_TARGET;
const ARTIFACT = TARGET === 'artifact';
// App Android (Capacitor): rutas relativas y sin service worker (los archivos ya van dentro de la APK).
const APK = TARGET === 'apk';
const STATIC = ARTIFACT || APK;

export default defineConfig({
  // Versión "artefacto": página estática con rutas relativas, sin service worker ni API propia.
  base: STATIC ? './' : '/',
  resolve: STATIC ? { alias: { 'virtual:pwa-register': '/src/stubs/pwa-register.ts' } } : undefined,
  build: ARTIFACT ? { outDir: 'dist-artifact' } : APK ? { outDir: 'dist-apk' } : undefined,
  plugins: STATIC ? [react()] : [
    react(),
    devApi(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Inglés Diario',
        short_name: 'Inglés Diario',
        description: 'Aprende inglés 15 minutos al día con lo que dice la ciencia: repaso espaciado, lectura a tu nivel y conversación con IA.',
        lang: 'es',
        theme_color: '#1f5f8b',
        background_color: '#f7f5f0',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
});
