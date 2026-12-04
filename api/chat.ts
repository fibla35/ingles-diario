// Función serverless de Vercel: POST /api/chat
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleChat } from './_tutor';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const code = (req.headers['x-access-code'] as string | undefined) ?? undefined;
  const { status, json } = await handleChat(req.body, code);
  res.status(status).json(json);
}
