import { getAI, postAI } from './aiClient.js';
import cache from '../cache.js';
import { getDBStatus } from '../db.js';
import Anomaly from '../models/Anomaly.js';
import EnergyReading from '../models/EnergyReading.js';

const CACHE_KEY = 'anomalies:latest';
const TTL = 120_000;

const inferThresholdKw = (valueKw, expectedKw, zScore) => {
  if (!Number.isFinite(valueKw) || !Number.isFinite(expectedKw)) return null;
  if (Number.isFinite(zScore) && zScore !== 0) {
    const sigma = Math.abs((valueKw - expectedKw) / zScore);
    return Number((expectedKw + sigma * 3).toFixed(2));
  }
  return Number((expectedKw * 1.12).toFixed(2));
};

const inferConfidencePct = (anomaly) => {
  if (Number.isFinite(Number(anomaly.confidence_pct))) {
    return Math.max(1, Math.min(99, Number(anomaly.confidence_pct)));
  }

  const zScore = Math.abs(Number(anomaly.z_score) || 0);
  const isolationBoost = Number(anomaly.isolation_score) < 0 ? 9 : 0;
  return Math.max(55, Math.min(99, Math.round(52 + zScore * 12 + isolationBoost)));
};

const inferAnomalyType = (anomaly) => {
  if (typeof anomaly.anomaly_type === 'string' && anomaly.anomaly_type.trim()) {
    return anomaly.anomaly_type;
  }

  const method = String(anomaly.detection_method || '');
  if (method.includes('isolation')) return 'IsolationForest outlier';
  if (Number.isFinite(Number(anomaly.z_score)) && Math.abs(Number(anomaly.z_score)) >= 3) return 'Z-score spike';
  return 'threshold breach';
};

const normalizeAnomaly = (anomaly) => {
  const valueKw = Number(anomaly.value_kw ?? anomaly.value ?? 0);
  const expectedKw = Number(anomaly.expected_kw ?? anomaly.expected ?? 0);
  const zScore = Number.isFinite(Number(anomaly.z_score)) ? Number(anomaly.z_score) : null;

  return {
    zone_id: anomaly.zone_id,
    zone_name: anomaly.zone_name || anomaly.zone || anomaly.zone_id,
    timestamp: anomaly.timestamp ? new Date(anomaly.timestamp) : new Date(),
    value_kw: Number.isFinite(valueKw) ? valueKw : null,
    expected_kw: Number.isFinite(expectedKw) ? expectedKw : null,
    threshold_kw: inferThresholdKw(valueKw, expectedKw, zScore),
    z_score: zScore,
    isolation_score: Number.isFinite(Number(anomaly.isolation_score)) ? Number(anomaly.isolation_score) : null,
    deviation_pct: Number.isFinite(expectedKw) && expectedKw !== 0 ? Number((((valueKw - expectedKw) / expectedKw) * 100).toFixed(2)) : null,
    severity: anomaly.severity || 'warning',
    detection_method: anomaly.detection_method || 'z_score',
    anomaly_type: inferAnomalyType(anomaly),
    confidence_pct: inferConfidencePct(anomaly),
    message: anomaly.message || `${anomaly.zone_name || anomaly.zone_id} deviated from expected power draw`,
  };
};

const enrichWithDuration = (doc) => {
  const anomaly = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const startedAt = anomaly.timestamp ? new Date(anomaly.timestamp).getTime() : Date.now();
  const endedAt = anomaly.status === 'resolved' && anomaly.resolvedAt ? new Date(anomaly.resolvedAt).getTime() : Date.now();

  return {
    ...anomaly,
    duration_minutes: Math.max(1, Math.round((endedAt - startedAt) / 60000)),
  };
};

const upsertAnomalies = async (anomalies = []) => {
  if (!getDBStatus() || !anomalies.length) return;

  for (const anomaly of anomalies) {
    const normalized = normalizeAnomaly(anomaly);

    Anomaly.findOneAndUpdate(
      {
        zone_id: normalized.zone_id,
        timestamp: normalized.timestamp,
        detection_method: normalized.detection_method,
      },
      {
        $set: normalized,
        $setOnInsert: {
          status: 'active',
          acknowledged: false,
          resolved: false,
          investigationNotes: [],
        },
      },
      { upsert: true, new: true },
    ).catch((error) => console.warn('[DB] Anomaly upsert failed:', error.message));
  }
};

const buildSummary = async () => {
  if (!getDBStatus()) {
    return {
      active: cache?.anomalies?.length || 0,
      resolvedToday: 0,
      meanTimeToResolveMinutes: 0,
      zonesAffected: 0,
      frequency: [],
    };
  }

  const activeDocs = await Anomaly.find({ status: { $ne: 'resolved' } }).lean();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [resolvedToday, frequency, resolutionMetrics] = await Promise.all([
    Anomaly.countDocuments({ status: 'resolved', resolvedAt: { $gte: todayStart } }),
    Anomaly.aggregate([
      { $match: { timestamp: { $gte: new Date(Date.now() - 7 * 24 * 3600_000) } } },
      {
        $group: {
          _id: {
            day: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$timestamp',
              },
            },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.day': 1 } },
    ]),
    Anomaly.aggregate([
      { $match: { status: 'resolved', resolvedAt: { $ne: null } } },
      {
        $project: {
          resolveMinutes: {
            $divide: [{ $subtract: ['$resolvedAt', '$timestamp'] }, 1000 * 60],
          },
        },
      },
      { $group: { _id: null, avgResolveMinutes: { $avg: '$resolveMinutes' } } },
    ]),
  ]);

  return {
    active: activeDocs.length,
    resolvedToday,
    meanTimeToResolveMinutes: Math.round(resolutionMetrics[0]?.avgResolveMinutes || 0),
    zonesAffected: new Set(activeDocs.map((doc) => doc.zone_id)).size,
    frequency: frequency.map((row) => ({ day: row._id.day, count: row.count })),
  };
};

export const getAnomalies = async (_req, res) => {
  const t0 = Date.now();
  try {
    const fresh = cache.get(CACHE_KEY, TTL);
    if (fresh) {
      const summary = await buildSummary();
      return res.json({ ...fresh, summary, cached: true, latency_ms: Date.now() - t0 });
    }

    const data = await getAI('/api/anomalies');
    cache.set(CACHE_KEY, data);
    await upsertAnomalies(data.anomalies || []);

    if (getDBStatus()) {
      const [summary, activeDocs] = await Promise.all([
        buildSummary(),
        Anomaly.find({ status: { $ne: 'resolved' } }).sort({ timestamp: -1 }).lean(),
      ]);

      return res.json({
        ...data,
        anomalies: activeDocs.map(enrichWithDuration),
        summary,
        cached: false,
        latency_ms: Date.now() - t0,
      });
    }

    const summary = await buildSummary();
    return res.json({ ...data, summary, cached: false, latency_ms: Date.now() - t0 });
  } catch (error) {
    const fallback = cache.peek(CACHE_KEY);
    if (fallback) {
      const summary = await buildSummary();
      return res.json({ ...fallback, summary, cached: true, stale: true, latency_ms: Date.now() - t0 });
    }

    return res.status(502).json({ error: 'AI engine unavailable', detail: error.message });
  }
};

export const checkAnomalies = async (_req, res) => {
  const t0 = Date.now();
  try {
    const data = await getAI('/api/anomalies');
    cache.set(CACHE_KEY, data);
    await upsertAnomalies(data.anomalies || []);
    const summary = await buildSummary();
    return res.json({ ...data, summary, explicit: true, latency_ms: Date.now() - t0 });
  } catch (error) {
    return res.status(502).json({ error: 'AI engine unavailable', detail: error.message });
  }
};

export const getAnomalyHistory = async (req, res) => {
  if (!getDBStatus()) return res.json({ source: 'none', anomalies: [] });

  try {
    const days = parseInt(req.query.days, 10) || 7;
    const since = new Date(Date.now() - days * 24 * 3600_000);
    const anomalies = await Anomaly.find({ timestamp: { $gte: since } }).sort({ timestamp: -1 }).limit(200).lean();
    return res.json({ source: 'mongodb', total: anomalies.length, days, anomalies: anomalies.map(enrichWithDuration) });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const getAnomalyStats = async (_req, res) => {
  try {
    const summary = await buildSummary();
    return res.json(summary);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const getResolvedAnomalies = async (req, res) => {
  if (!getDBStatus()) return res.json({ total: 0, page: 1, pageSize: 10, anomalies: [] });

  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 10));

  try {
    const [items, total] = await Promise.all([
      Anomaly.find({ status: 'resolved' })
        .sort({ resolvedAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      Anomaly.countDocuments({ status: 'resolved' }),
    ]);

    return res.json({
      total,
      page,
      pageSize,
      anomalies: items.map(enrichWithDuration),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const getAnomalyById = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const anomaly = await Anomaly.findById(req.params.id).lean();
    if (!anomaly) return res.status(404).json({ error: 'Anomaly not found' });

    const [relatedAnomalies, readings] = await Promise.all([
      Anomaly.find({
        zone_id: anomaly.zone_id,
        _id: { $ne: anomaly._id },
        timestamp: { $gte: new Date(Date.now() - 7 * 24 * 3600_000) },
      })
        .sort({ timestamp: -1 })
        .limit(5)
        .lean(),
      EnergyReading.find({
        building_id: 'HQ-TOWER-01',
        timestamp: { $gte: new Date(Date.now() - 24 * 3600_000) },
        'zones.zone_id': anomaly.zone_id,
      })
        .sort({ timestamp: -1 })
        .limit(48)
        .lean(),
    ]);

    const sparkline = readings
      .map((reading) => {
        const zone = reading.zones.find((item) => item.zone_id === anomaly.zone_id);
        if (!zone) return null;

        return {
          timestamp: reading.timestamp,
          value_kw: zone.current_kw,
          expected_kw: anomaly.expected_kw,
        };
      })
      .filter(Boolean)
      .reverse();

    return res.json({
      ...enrichWithDuration(anomaly),
      sparkline,
      relatedAnomalies: relatedAnomalies.map(enrichWithDuration),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const acknowledgeAnomaly = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const doc = await Anomaly.findByIdAndUpdate(
      req.params.id,
      {
        acknowledged: true,
        acknowledgedAt: new Date(),
        acknowledgedBy: req.user?.username || req.user?.email || 'system',
        status: 'acknowledged',
      },
      { new: true },
    );

    if (!doc) return res.status(404).json({ error: 'Anomaly not found' });
    return res.json(enrichWithDuration(doc));
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const investigateAnomaly = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  const note = String(req.body?.note || '').trim();

  try {
    const update = { $set: { status: 'investigating' } };
    if (note) {
      update.$push = {
        investigationNotes: {
          note,
          by: req.user?.username || req.user?.email || 'system',
          at: new Date(),
        },
      };
    }

    const doc = await Anomaly.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!doc) return res.status(404).json({ error: 'Anomaly not found' });
    return res.json(enrichWithDuration(doc));
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const resolveAnomaly = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  const resolutionNote = String(req.body?.resolutionNote || '').trim();
  if (!resolutionNote) return res.status(400).json({ error: 'resolutionNote is required' });

  try {
    const doc = await Anomaly.findByIdAndUpdate(
      req.params.id,
      {
        status: 'resolved',
        resolved: true,
        resolvedAt: new Date(),
        resolvedBy: req.user?.username || req.user?.email || 'system',
        resolutionNote,
      },
      { new: true },
    );

    if (!doc) return res.status(404).json({ error: 'Anomaly not found' });
    return res.json(enrichWithDuration(doc));
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const recheckAnomaly = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const target = await Anomaly.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'Anomaly not found' });

    const data = await postAI('/api/anomaly-detect', {
      zone_id: target.zone_id,
      hours: 72,
    });

    const matches = (data?.anomalies || []).filter((item) => item.zone_id === target.zone_id);
    await upsertAnomalies(matches);

    const refreshed = await Anomaly.find({ zone_id: target.zone_id }).sort({ timestamp: -1 }).limit(5).lean();
    return res.json({
      zone_id: target.zone_id,
      recheckedAt: new Date().toISOString(),
      matches: matches.length,
      anomalies: refreshed.map(enrichWithDuration),
    });
  } catch (error) {
    return res.status(502).json({ error: 'Anomaly recheck failed', detail: error.message });
  }
};

export const clearResolvedAnomalies = async (_req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const result = await Anomaly.deleteMany({ status: 'resolved' });
    return res.json({ deletedCount: result.deletedCount });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const refreshAnomalyCache = async () => {
  try {
    const data = await getAI('/api/anomalies');
    cache.set(CACHE_KEY, data);
    await upsertAnomalies(data.anomalies || []);
  } catch (error) {
    console.warn('[CRON] Anomaly refresh failed:', error.message);
  }
};
