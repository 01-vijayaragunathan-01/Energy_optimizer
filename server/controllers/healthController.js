import { getAI } from './aiClient.js';
import { getDBStatus } from '../db.js';

export const healthCheck = async (req, res) => {
  const t0 = Date.now();
  let aiHealth = 'unreachable';
  try { aiHealth = await getAI('/health'); } catch {}
  res.json({
    server:     'ok',
    db:         getDBStatus() ? 'connected' : 'offline',
    ai_engine:  aiHealth,
    timestamp:  new Date().toISOString(),
    latency_ms: Date.now() - t0,
  });
};
