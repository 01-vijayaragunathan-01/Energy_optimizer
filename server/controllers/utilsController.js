import { getAI, postAI } from './aiClient.js';
import { getDBStatus } from '../db.js';
import Schedule from '../models/Schedule.js';
import Anomaly from '../models/Anomaly.js';
import EnergyReading from '../models/EnergyReading.js';
import KPISnapshot from '../models/KPISnapshot.js';

let accuracyCache = null;
let accuracyCachedAt = null;
const ACCURACY_TTL_MS = 5 * 60_000;

const isAccuracyFresh = () => accuracyCachedAt && (Date.now() - accuracyCachedAt) < ACCURACY_TTL_MS;

export const getZones = async (req, res) => {
  try {
    res.json(await getAI('/api/zones'));
  } catch (e) {
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};

export const getWeather = async (req, res) => {
  try {
    res.json(await getAI('/api/weather'));
  } catch (e) {
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};

export const getDbStats = async (req, res) => {
  if (!getDBStatus()) return res.json({ connected: false });
  try {
    const [scheduleCount, anomalyCount, readingCount, kpiCount] = await Promise.all([
      Schedule.countDocuments(),
      Anomaly.countDocuments(),
      EnergyReading.countDocuments(),
      KPISnapshot.countDocuments(),
    ]);
    res.json({ connected: true, scheduleCount, anomalyCount, readingCount, kpiCount, timestamp: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

export const validateAccuracy = async (req, res) => {
  const t0 = Date.now();

  const force = Boolean(req.body?.force);
  const zone_id = typeof req.body?.zone_id === 'string' ? req.body.zone_id : 'all';

  const hoursAheadRaw = parseInt(req.body?.hours_ahead, 10);
  const hours_ahead = Number.isFinite(hoursAheadRaw) ? Math.min(Math.max(hoursAheadRaw, 1), 168) : 24;

  const passMRaw = Number(req.body?.pass_mape_pct);
  const pass_mape_pct = Number.isFinite(passMRaw) ? Math.min(Math.max(passMRaw, 0), 100) : 8.0;

  try {
    if (!force && accuracyCache && isAccuracyFresh()) {
      return res.json({ ...accuracyCache, cached: true, latency_ms: Date.now() - t0 });
    }

    const data = await postAI('/api/validate', {
      zone_id,
      hours_ahead,
      pass_mape_pct,
    });

    accuracyCache = data;
    accuracyCachedAt = Date.now();

    return res.json({ ...data, cached: false, latency_ms: Date.now() - t0 });
  } catch (e) {
    return res.status(502).json({
      error: 'AI engine unavailable',
      detail: e?.message || String(e),
    });
  }
};
