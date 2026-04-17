import { getAI } from './aiClient.js';
import cache from '../cache.js';
import { getDBStatus } from '../db.js';
import KPISnapshot from '../models/KPISnapshot.js';
import EnergyReading from '../models/EnergyReading.js';

const CACHE_KEY = 'kpis:latest';
const TTL = 60_000; // 1 min

export const getKPIs = async (req, res) => {
  const t0 = Date.now();
  try {
    const fresh = cache.get(CACHE_KEY, TTL);
    if (fresh) {
      return res.json({ ...fresh, cached: true, latency_ms: Date.now() - t0 });
    }
    const data = await getAI('/api/kpis');
    cache.set(CACHE_KEY, data);

    // Save KPI snapshot to Atlas
    if (getDBStatus()) {
      KPISnapshot.create({ ...data, timestamp: new Date() })
        .catch(e => console.warn('[DB] KPISnapshot save failed:', e.message));
    }

    res.json({ ...data, cached: false, latency_ms: Date.now() - t0 });
  } catch (e) {
    const fallback = cache.peek(CACHE_KEY);
    if (fallback) return res.json({ ...fallback, cached: true, stale: true, latency_ms: Date.now() - t0 });

    if (getDBStatus()) {
      try {
        const buildingId = 'HQ-TOWER-01';
        const now = new Date();
        const midnight = new Date(now);
        midnight.setHours(0, 0, 0, 0);

        const [latestSnapshot, latestReading, todayReadings] = await Promise.all([
          KPISnapshot.findOne({ building_id: buildingId }).sort({ timestamp: -1 }).lean(),
          EnergyReading.findOne({ building_id: buildingId }).sort({ timestamp: -1 }).lean(),
          EnergyReading.find({ building_id: buildingId, timestamp: { $gte: midnight } })
            .sort({ timestamp: 1 })
            .select({ timestamp: 1, total_kw: 1, _id: 0 })
            .lean(),
        ]);

        let todayEnergyKwh = null;
        if (Array.isArray(todayReadings) && todayReadings.length >= 2) {
          let acc = 0;
          for (let i = 1; i < todayReadings.length; i += 1) {
            const prev = todayReadings[i - 1];
            const curr = todayReadings[i];
            const dtHours = (new Date(curr.timestamp).getTime() - new Date(prev.timestamp).getTime()) / 3600000;
            if (!Number.isFinite(dtHours) || dtHours <= 0) continue;
            const prevKw = Number(prev.total_kw || 0);
            const currKw = Number(curr.total_kw || 0);
            const avgKw = (prevKw + currKw) / 2;
            acc += avgKw * dtHours;
          }
          todayEnergyKwh = Number(acc.toFixed(2));
        }

        return res.json({
          building_id: buildingId,
          current_power_draw_kw: Number(latestReading?.total_kw ?? 0),
          today_energy_used_kwh: Number(todayEnergyKwh ?? latestSnapshot?.total_kwh_24h ?? 0),
          total_kwh_24h: Number(latestSnapshot?.total_kwh_24h ?? 0),
          cost_24h_inr: Number(latestSnapshot?.cost_24h_inr ?? 0),
          co2_24h_kg: Number(latestSnapshot?.co2_24h_kg ?? 0),
          baseline_kwh_24h: Number(latestSnapshot?.baseline_kwh_24h ?? 0),
          savings_kwh: Number(latestSnapshot?.savings_kwh ?? 0),
          savings_pct: Number(latestSnapshot?.savings_pct ?? 0),
          forecast_accuracy_mape: Number(latestSnapshot?.forecast_accuracy_mape ?? latestSnapshot?.mape ?? 0),
          mape: Number(latestSnapshot?.mape ?? 0),
          mae_kwh: Number(latestSnapshot?.mae_kwh ?? 0),
          rmse_kwh: Number(latestSnapshot?.rmse_kwh ?? 0),
          efficiency_score: Number(latestSnapshot?.efficiency_score ?? 0),
          peak_demand_kw: Number(latestSnapshot?.peak_demand_kw ?? 0),
          top_consumer: latestSnapshot?.top_consumer ?? null,
          carbon_trees_equiv: Number(latestSnapshot?.carbon_trees_equiv ?? 0),
          zone_count: Number(latestSnapshot?.zone_count ?? 0),
          cached: true,
          stale: true,
          source: 'mongodb',
          latency_ms: Date.now() - t0,
        });
      } catch (dbError) {
        // Fall through to 502 below.
        console.warn('[KPI] Mongo fallback failed:', dbError?.message || dbError);
      }
    }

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
