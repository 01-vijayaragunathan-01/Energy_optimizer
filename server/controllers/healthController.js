import { getAI } from './aiClient.js';
import { getDBStatus } from '../db.js';
import axios from 'axios';

export const healthCheck = async (req, res) => {
  const aiUrl = process.env.AI_ENGINE_URL || 'http://localhost:8000';
  const startedAt = Date.now();

  const ping = async (label, url) => {
    const t0 = Date.now();
    try {
      const response = await axios.get(url, { timeout: 6000 });
      return { status: 'ok', latency_ms: Date.now() - t0, detail: response.data };
    } catch (error) {
      return { status: 'offline', latency_ms: Date.now() - t0, detail: error?.message || `${label} unavailable` };
    }
  };

  const [aiEngine, weatherApi] = await Promise.all([
    ping('ai_engine', `${aiUrl}/health`),
    ping('weather_api', `${aiUrl}/api/weather`),
  ]);

  return res.json({
    server: { status: 'ok', latency_ms: Date.now() - startedAt },
    db: { status: getDBStatus() ? 'connected' : 'offline', latency_ms: getDBStatus() ? 0 : null },
    ai_engine: aiEngine,
    weather_api: weatherApi,
    timestamp: new Date().toISOString(),
  });
};
