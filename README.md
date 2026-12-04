# Inglés Diario

App web instalable (PWA) para aprender inglés 15–20 minutos al día, pensada para hispanohablantes y basada en la evidencia científica:

- **Repaso espaciado con FSRS** (el algoritmo moderno de Anki) y **recuerdo activo**: cada palabra tiene dos tarjetas, «¿qué significa?» y «escríbela en inglés».
- **Vocabulario por frecuencia**: ~1.900 palabras más frecuentes del inglés (ordenadas con datos de `wordfreq`), con traducción, frase de ejemplo traducida y audio.
- **Prueba de nivel** tipo Sí/No con pseudopalabras (corrige el efecto de adivinar).
- **Lectura graduada**: 15 textos originales A1–B2 con audio sincronizado, traducción por frase, toque en cualquier palabra, preguntas de comprensión y cálculo de cobertura léxica (lo ideal: 95–98%).
- **Conversación con IA por tareas** (12 escenarios con objetivos): corrección en cada turno que pide al usuario autocorregirse antes de ver la solución; las palabras que faltaron pasan al repaso.
- **Sonidos difíciles**: entrenamiento de percepción con pares mínimos (ship/sheep, b/v…) y voces variadas.
- **Progreso real**: palabras conocidas, % de un texto típico que entiendes, retención, racha, previsión de repasos.
- Funciona sin conexión (salvo la conversación con IA). Los datos se guardan en el dispositivo, con copia de seguridad descargable.

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:5173 (incluye /api/chat)
npm test           # pruebas
npm run build
```

Para la conversación con IA en local, define `ANTHROPIC_API_KEY` antes de `npm run dev`.

## Publicar en Vercel (gratis)

1. Importa este repositorio en https://vercel.com/new (detecta Vite solo).
2. En *Settings → Environment Variables* añade:
   - `ANTHROPIC_API_KEY`: clave de https://console.anthropic.com (pago por uso).
   - `APP_ACCESS_CODE` (recomendado): un código cualquiera. Sin él, cualquiera con el enlace podría gastar tu saldo de IA. Escríbelo en la app en *Ajustes → Conversación con IA*.
   - `TUTOR_MODEL` (opcional): por defecto `claude-opus-5-5`. Con `claude-haiku-5-5` cuesta unas 30 veces menos, con algo menos de calidad en las correcciones.
3. Abre la web en el móvil y usa «Añadir a pantalla de inicio» para instalarla como app.

## Arquitectura

- `src/data/` contenido: vocabulario (`vocab/*.txt`, formato `palabra|categoría|español|ejemplo|traducción|formas irregulares`), frecuencias, textos y tareas.
- `src/lib/` lógica: `srs.ts` (FSRS), `coverage.ts` (cobertura léxica), `levelTest.ts`, `daily.ts` (bucle diario y estadísticas), `db.ts` (IndexedDB con Dexie), `speech.ts` (voz del navegador).
- `api/` función serverless: `_tutor.ts` llama a Claude con salidas estructuradas; la clave nunca llega al navegador.

### Para venderla más adelante

La capa de datos (`db.ts`) está aislada para añadir cuentas y sincronización (por ejemplo Supabase o Firebase) sin tocar las pantallas, y la función `api/chat` ya admite un código de acceso: es el punto donde se comprobaría la suscripción (Stripe) por usuario.
