import { getAI } from './aiClient.js';
import { getDBStatus } from '../db.js';
import EnergyReading from '../models/EnergyReading.js';
import AdaptationLog from '../models/AdaptationLog.js';

// In-memory cache
let cache = null;
let cachedAt = null;
const TTL = 15_000; // 15s
let lastSavedAt = 0;

const isFresh = () => cachedAt && (Date.now() - cachedAt) < TTL;

export const getLive = async (req, res) => {
  const t0 = Date.now();
  try {
    if (isFresh()) {
      return res.json({ ...cache, cached: true, latency_ms: Date.now() - t0 });
    }
    const data = await getAI('/api/building/live');
    cache = data; cachedAt = Date.now();

    // Save to Atlas every 5 minutes
    if (getDBStatus() && (Date.now() - lastSavedAt) > 5 * 60_000) {
      lastSavedAt = Date.now();
      EnergyReading.create({
        building_id:           data.building_id,
        timestamp:             new Date(data.timestamp),
        outdoor_temp_c:        data.outdoor_temp_c,
        total_kw:              data.total_kw,
        grid_carbon_intensity: data.grid_carbon_intensity,
        weather_source:        data.weather_source || 'simulated',
        zones:                 data.zones,
      }).catch(e => console.warn('[DB] EnergyReading save failed:', e.message));
    }

    res.json({ ...data, cached: false, latency_ms: Date.now() - t0 });
  } catch (e) {
    if (cache) return res.json({ ...cache, cached: true, stale: true, latency_ms: Date.now() - t0 });
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};

export const getDbHistory = async (req, res) => {
  if (!getDBStatus()) return res.json({ source: 'none', records: [], message: 'DB offline' });
  try {
    const limit   = parseInt(req.query.limit) || 168;
    const records = await EnergyReading
      .find({ building_id: 'HQ-TOWER-01' })
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();
    res.json({ source: 'mongodb', total: records.length, records: records.reverse() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

export const getHistory = async (req, res) => {
  try {
    const data = await getAI('/api/building/history', {
      zone_id: req.query.zone_id || 'all',
      hours:   req.query.hours   || 168,
    });
    res.json(data);
  } catch (e) {
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};

export const getOccupancyPattern = async (req, res) => {
  if (!getDBStatus()) {
    return res.json({
      source: 'none',
      window_hours: 0,
      generated_at: new Date().toISOString(),
      building_pattern: [],
      zone_patterns: [],
      message: 'DB offline',
    });
  }

  const hoursParam = parseInt(req.query.hours, 10);
  const windowHours = Number.isFinite(hoursParam) ? Math.min(Math.max(hoursParam, 1), 168) : 168;
  const start = new Date(Date.now() - windowHours * 60 * 60 * 1000);

  try {
    const matchStage = {
      $match: {
        building_id: 'HQ-TOWER-01',
        timestamp: { $gte: start },
      },
    };

    const zoneAgg = await EnergyReading.aggregate([
      matchStage,
      { $unwind: '$zones' },
      {
        $match: {
          'zones.zone_id': { $ne: null },
          'zones.occupancy_pct': { $ne: null },
        },
      },
      {
        $project: {
          hour: {
            $hour: {
              date: '$timestamp',
              timezone: 'Asia/Kolkata',
            },
          },
          zone_id: '$zones.zone_id',
          zone_name: '$zones.zone_name',
          occupancy_pct: '$zones.occupancy_pct',
        },
      },
      {
        $group: {
          _id: {
            zone_id: '$zone_id',
            zone_name: '$zone_name',
            hour: '$hour',
          },
          avg_occupancy: { $avg: '$occupancy_pct' },
        },
      },
      { $sort: { '_id.zone_id': 1, '_id.hour': 1 } },
    ]);

    const buildingAgg = await EnergyReading.aggregate([
      matchStage,
      { $unwind: '$zones' },
      { $match: { 'zones.occupancy_pct': { $ne: null } } },
      {
        $project: {
          hour: {
            $hour: {
              date: '$timestamp',
              timezone: 'Asia/Kolkata',
            },
          },
          occupancy_pct: '$zones.occupancy_pct',
        },
      },
      { $group: { _id: '$hour', avg_occupancy: { $avg: '$occupancy_pct' } } },
      { $sort: { _id: 1 } },
    ]);

    const byZone = new Map();
    for (const row of zoneAgg) {
      const zid = row?._id?.zone_id;
      if (!zid) continue;
      const zone = byZone.get(zid) || {
        zone_id: zid,
        zone_name: row?._id?.zone_name || zid,
        byHour: new Map(),
      };
      zone.byHour.set(row._id.hour, Math.round(row.avg_occupancy * 10) / 10);
      byZone.set(zid, zone);
    }

    const zone_patterns = Array.from(byZone.values()).map((z) => ({
      zone_id: z.zone_id,
      zone_name: z.zone_name,
      pattern: Array.from({ length: 24 }, (_, h) => ({
        hour: h,
        occupancy_pct: z.byHour.has(h) ? z.byHour.get(h) : 0,
      })),
    }));

    const buildingByHour = new Map();
    for (const row of buildingAgg) {
      buildingByHour.set(row._id, Math.round(row.avg_occupancy * 10) / 10);
    }

    const building_pattern = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      occupancy_pct: buildingByHour.has(h) ? buildingByHour.get(h) : 0,
    }));

    return res.json({
      source: 'mongodb',
      window_hours: windowHours,
      generated_at: new Date().toISOString(),
      building_pattern,
      zone_patterns,
    });
  } catch (e) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
};

export const getAdaptations = async (req, res) => {
  if (!getDBStatus()) {
    return res.json({ source: 'none', total: 0, records: [], message: 'DB offline' });
  }

  const limitParam = parseInt(req.query.limit, 10);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 50;

  try {
    const records = await AdaptationLog
      .find({ building_id: 'HQ-TOWER-01' })
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();

    return res.json({ source: 'mongodb', total: records.length, records });
  } catch (e) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
};
