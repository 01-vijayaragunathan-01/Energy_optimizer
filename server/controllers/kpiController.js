import { getAI } from './aiClient.js';
import { getDBStatus } from '../db.js';
import KPISnapshot from '../models/KPISnapshot.js';

let cache = null;
let cachedAt = null;
const TTL = 60_000; // 1 min

const isFresh = () => cachedAt && (Date.now() - cachedAt) < TTL;

export const getKPIs = async (req, res) => {
  const t0 = Date.now();
  try {
    if (isFresh()) {
      return res.json({ ...cache, cached: true, latency_ms: Date.now() - t0 });
    }
    const data = await getAI('/api/kpis');
    cache = data; cachedAt = Date.now();

    // Save KPI snapshot to Atlas
    if (getDBStatus()) {
      KPISnapshot.create({ ...data, timestamp: new Date() })
        .catch(e => console.warn('[DB] KPISnapshot save failed:', e.message));
    }

    res.json({ ...data, cached: false, latency_ms: Date.now() - t0 });
  } catch (e) {
    if (cache) return res.json({ ...cache, cached: true, stale: true, latency_ms: Date.now() - t0 });
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};

export const getKPIHistory = async (req, res) => {
  if (!getDBStatus()) return res.json({ source: 'none', snapshots: [] });
  try {
    const days  = parseInt(req.query.days) || 7;
    const since = new Date(Date.now() - days * 24 * 3600_000);
    const snapshots = await KPISnapshot
      .find({ timestamp: { $gte: since } })
      .sort({ timestamp: -1 })
      .limit(168)
      .lean();
    res.json({ source: 'mongodb', total: snapshots.length, snapshots: snapshots.reverse() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
