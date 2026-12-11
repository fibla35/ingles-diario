// Función serverless de Vercel: POST /api/chat
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleChat } from './_tutor';

// Orígenes de la app Android (Capacitor) además de la propia web.
const APP_ORIGINS = ['https://localhost', 'capacitor://localhost', 'http://localhost'];

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = req.headers.origin;
  if (origin && APP_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-access-code');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const code = (req.headers['x-access-code'] as string | undefined) ?? undefined;
  const { status, json } = await handleChat(req.body, code);
  res.status(status).json(json);
}
