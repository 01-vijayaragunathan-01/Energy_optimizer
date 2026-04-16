import { postAI } from './aiClient.js';
import { getDBStatus } from '../db.js';
import Schedule from '../models/Schedule.js';

let cache = null;
let cachedAt = null;
const TTL = 300_000; // 5 min

const isFresh = () => cachedAt && (Date.now() - cachedAt) < TTL;

export const optimize = async (req, res) => {
  const t0 = Date.now();
  try {
    const force = req.body?.force;
    if (!force && isFresh()) {
      return res.json({ ...cache, cached: true, latency_ms: Date.now() - t0 });
    }

    const data      = await postAI('/api/optimize', req.body);
    const latency   = Date.now() - t0;
    cache     = { ...data, latency_ms: latency };
    cachedAt  = Date.now();

    // Save to Atlas
    if (getDBStatus()) {
      Schedule.create({
        building_id:   data.building_id,
        generated_at:  new Date(data.generated_at),
        schedule:      data.schedule,
        summary:       data.summary,
        ai_insights:   data.ai_insights,
        key_decisions: data.key_decisions,
        latency_ms:    latency,
        weather_source:data.weather_source || 'simulated',
        savings_kwh:   data.summary?.kwh_saved,
        savings_pct:   data.summary?.pct_saved,
        baseline_kwh:  data.summary?.total_baseline_kwh,
      }).catch(e => console.warn('[DB] Schedule save failed:', e.message));
    }

    res.json({ ...data, cached: false, latency_ms: latency });
  } catch (e) {
    if (cache) return res.json({ ...cache, cached: true, stale: true, latency_ms: Date.now() - t0 });
    res.status(502).json({ error: 'Optimization failed', detail: e.message });
  }
};

export const getScheduleHistory = async (req, res) => {
  if (!getDBStatus()) return res.json({ source: 'none', schedules: [] });
  try {
    const limit     = parseInt(req.query.limit) || 10;
    const schedules = await Schedule
      .find({ building_id: 'HQ-TOWER-01' })
      .sort({ generated_at: -1 })
      .limit(limit)
      .select('-schedule') // exclude heavy hourly data for list
      .lean();
    res.json({ source: 'mongodb', total: schedules.length, schedules });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

export const getLatestSchedule = async (req, res) => {
  if (!getDBStatus()) {
    if (cache) return res.json({ ...cache, source: 'cache' });
    return res.status(503).json({ error: 'DB offline and no cache' });
  }
  try {
    const latest = await Schedule.findOne({ building_id: 'HQ-TOWER-01' }).sort({ generated_at: -1 }).lean();
    if (!latest) return res.status(404).json({ error: 'No schedule found' });
    res.json({ source: 'mongodb', ...latest });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

export const getLightingPlan = async (req, res) => {
  if (!getDBStatus()) {
    if (cache?.schedule) {
      const plan = cache.schedule.map((h) => ({
        hour: h.hour,
        time_label: h.time_label,
        zones: (h.zones || []).map((z) => ({
          zone_id: z.zone_id,
          zone_name: z.zone_name,
          lighting_pct: z.lighting_pct,
          occupancy_pct: z.occupancy_pct,
        })),
      }));

      return res.json({
        source: 'cache',
        building_id: cache.building_id || 'HQ-TOWER-01',
        generated_at: cache.generated_at || new Date().toISOString(),
        plan,
      });
    }

    return res.status(503).json({ error: 'DB offline and no cache' });
  }

  try {
    const latest = await Schedule.findOne({ building_id: 'HQ-TOWER-01' }).sort({ generated_at: -1 }).lean();
    if (!latest) return res.status(404).json({ error: 'No schedule found' });

    const plan = (latest.schedule || []).map((h) => ({
      hour: h.hour,
      time_label: h.time_label,
      zones: (h.zones || []).map((z) => ({
        zone_id: z.zone_id,
        zone_name: z.zone_name,
        lighting_pct: z.lighting_pct,
        occupancy_pct: z.occupancy_pct,
      })),
    }));

    return res.json({
      source: 'mongodb',
      building_id: latest.building_id,
      generated_at: latest.generated_at,
      plan,
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};

export const generateSchedule = async (req, res) => {
  // Same as optimize but meant for explicit trigger from UI
  return optimize(req, res);
};


// Called by CRON — not a route handler
export const refreshScheduleCache = async () => {
  try {
    const t0   = Date.now();
    const data = await postAI('/api/optimize', {});
    cache    = { ...data, latency_ms: Date.now() - t0 };
    cachedAt = Date.now();
    if (getDBStatus()) {
      await Schedule.create({
        building_id:   data.building_id,
        generated_at:  new Date(data.generated_at),
        schedule:      data.schedule,
        summary:       data.summary,
        ai_insights:   data.ai_insights,
        key_decisions: data.key_decisions,
        latency_ms:    Date.now() - t0,
        weather_source:data.weather_source || 'simulated',
      });
    }
    console.log('[CRON] Schedule refreshed and saved to Atlas');
  } catch (e) {
    console.error('[CRON] Schedule refresh failed:', e.message);
  }
};
