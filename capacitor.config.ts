import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.inglesdiario.app',
  appName: 'Inglés Diario',
  webDir: 'dist-apk',
  android: { backgroundColor: '#f7f5f0' },
  plugins: {
    // Las peticiones a la IA salen por la capa nativa (sin problemas de CORS).
    CapacitorHttp: { enabled: true },
  },
};

export default config;
