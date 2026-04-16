import { getAI } from './aiClient.js';
import { getDBStatus } from '../db.js';
import Anomaly from '../models/Anomaly.js';

let cache = null;
let cachedAt = null;
const TTL = 120_000; // 2 min

const isFresh = () => cachedAt && (Date.now() - cachedAt) < TTL;

const upsertAnomalies = async (anomalies = []) => {
  if (!getDBStatus() || !anomalies.length) return;
  for (const a of anomalies) {
    Anomaly.findOneAndUpdate(
      { zone_id: a.zone_id, timestamp: new Date(a.timestamp) },
      { ...a, timestamp: new Date(a.timestamp) },
      { upsert: true, new: true }
    ).catch(e => console.warn('[DB] Anomaly upsert failed:', e.message));
  }
};

export const getAnomalies = async (req, res) => {
  const t0 = Date.now();
  try {
    if (isFresh()) {
      return res.json({ ...cache, cached: true, latency_ms: Date.now() - t0 });
    }
    const data = await getAI('/api/anomalies');
    cache = data; cachedAt = Date.now();

    upsertAnomalies(data.anomalies || []);

    res.json({ ...data, cached: false, latency_ms: Date.now() - t0 });
  } catch (e) {
    if (cache) return res.json({ ...cache, cached: true, stale: true, latency_ms: Date.now() - t0 });
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};

export const checkAnomalies = async (req, res) => {
  const t0 = Date.now();
  try {
    const data = await getAI('/api/anomalies');
    cache = data; cachedAt = Date.now();
    upsertAnomalies(data.anomalies || []);
    res.json({ ...data, explicit: true, latency_ms: Date.now() - t0 });
  } catch (e) {
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};


export const getAnomalyHistory = async (req, res) => {
  if (!getDBStatus()) return res.json({ source: 'none', anomalies: [] });
  try {
    const days  = parseInt(req.query.days) || 7;
    const since = new Date(Date.now() - days * 24 * 3600_000);
    const anomalies = await Anomaly
      .find({ timestamp: { $gte: since } })
      .sort({ timestamp: -1 })
      .limit(200)
      .lean();
    res.json({ source: 'mongodb', total: anomalies.length, days, anomalies });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

export const acknowledgeAnomaly = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });
  try {
    const doc = await Anomaly.findByIdAndUpdate(
      req.params.id,
      { acknowledged: true, acknowledged_at: new Date() },
      { new: true }
    );
    if (!doc) return res.status(404).json({ error: 'Anomaly not found' });
    res.json(doc);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

// Called by CRON
export const refreshAnomalyCache = async () => {
  try {
    const data = await getAI('/api/anomalies');
    cache = data; cachedAt = Date.now();
    upsertAnomalies(data.anomalies || []);
  } catch (e) {
    console.warn('[CRON] Anomaly refresh failed:', e.message);
  }
};
