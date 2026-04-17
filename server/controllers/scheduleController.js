import { postAI } from './aiClient.js';
import cache from '../cache.js';
import { getDBStatus } from '../db.js';
import Schedule from '../models/Schedule.js';
import { io } from '../index.js';

const CACHE_KEY = 'schedule:latest';
const TTL = 300_000; // 5 min

export const optimize = async (req, res) => {
  const t0 = Date.now();
  try {
    const force = req.body?.force;
    const fresh = cache.get(CACHE_KEY, TTL);
    if (!force && fresh) {
      return res.json({ ...fresh, cached: true, latency_ms: Date.now() - t0 });
    }

    const data      = await postAI('/api/optimize', req.body);
    const latency   = Date.now() - t0;
    cache.set(CACHE_KEY, { ...data, latency_ms: latency });
    res.locals.auditResourceId = data.generated_at || data.building_id;

    // Save to Atlas
    if (getDBStatus()) {
      Schedule.create({
        building_id:   data.building_id,
        generated_at:  new Date(data.generated_at),
        schedule:      data.schedule,
        summary:       data.summary,
        baseline:      data.baseline,
        simulated:     data.simulated,
        ai_insights:   data.ai_insights,
        key_decisions: data.key_decisions,
        explanation:   data.explanation,
        parameters:    data.parameters,
        latency_ms:    latency,
        weather_source:data.weather_source || 'simulated',
        source:        'schedule_generate',
        savings_kwh:   data.summary?.kwh_saved,
        savings_pct:   data.summary?.pct_saved,
        baseline_kwh:  data.summary?.total_baseline_kwh,
      }).catch(e => console.warn('[DB] Schedule save failed:', e.message));
    }

    res.json({ ...data, cached: false, latency_ms: latency });
    if (io) {
      io.emit('schedule_updated', {
        generated_at: data.generated_at,
        zones_affected: Array.isArray(data.schedule?.[0]?.zones) ? data.schedule[0].zones.length : 0,
        est_savings: data.summary?.kwh_saved,
      });
    }
  } catch (e) {
    const fallback = cache.peek(CACHE_KEY);
    if (fallback) return res.json({ ...fallback, cached: true, stale: true, latency_ms: Date.now() - t0 });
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
    const cached = cache.peek(CACHE_KEY);
    if (cached?.schedule) {
      const plan = cached.schedule.map((h) => ({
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
        building_id: cached.building_id || 'HQ-TOWER-01',
        generated_at: cached.generated_at || new Date().toISOString(),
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

export const applyLightingPlan = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  const lightingPct = Number(req.body?.lighting_pct ?? req.body?.lightingPct);
  if (!Number.isFinite(lightingPct)) {
    return res.status(400).json({ error: 'lighting_pct is required' });
  }

  try {
    const latest = await Schedule.findOne({ building_id: 'HQ-TOWER-01' }).sort({ generated_at: -1 });
    if (!latest) return res.status(404).json({ error: 'No schedule found' });

    latest.schedule.forEach((hourRow) => {
      const zone = hourRow.zones?.find((item) => item.zone_id === req.params.id);
      if (!zone) return;
      zone.lighting_pct = lightingPct;
    });

    latest.markModified('schedule');
    await latest.save();
    res.locals.auditResourceId = latest._id;
    return res.json({ message: 'Lighting plan applied', schedule: latest });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};


// Called by CRON — not a route handler
export const refreshScheduleCache = async () => {
  try {
    const t0   = Date.now();
    const data = await postAI('/api/optimize', {});
    cache.set(CACHE_KEY, { ...data, latency_ms: Date.now() - t0 });
    if (getDBStatus()) {
      await Schedule.create({
        building_id:   data.building_id,
        generated_at:  new Date(data.generated_at),
        schedule:      data.schedule,
        summary:       data.summary,
        baseline:      data.baseline,
        simulated:     data.simulated,
        ai_insights:   data.ai_insights,
        key_decisions: data.key_decisions,
        explanation:   data.explanation,
        parameters:    data.parameters,
        latency_ms:    Date.now() - t0,
        weather_source:data.weather_source || 'simulated',
        source:        'schedule_refresh',
      });
    }
    console.log('[CRON] Schedule refreshed and saved to Atlas');
  } catch (e) {
    console.error('[CRON] Schedule refresh failed:', e.message);
  }
};
