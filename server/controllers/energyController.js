import EnergyReading from '../models/EnergyReading.js';
import { getDBStatus } from '../db.js';
import { io } from '../index.js'; // Will export io later
import Schedule from '../models/Schedule.js';
import { getAI } from './aiClient.js';

const toCsv = (records = []) => {
  const header = ['timestamp', 'building_id', 'outdoor_temp_c', 'total_kw', 'grid_carbon_intensity', 'weather_source'];
  const lines = [header.join(',')];

  for (const row of records) {
    lines.push([
      new Date(row.timestamp).toISOString(),
      row.building_id,
      row.outdoor_temp_c ?? '',
      row.total_kw ?? '',
      row.grid_carbon_intensity ?? '',
      row.weather_source ?? '',
    ].join(','));
  }

  return lines.join('\n');
};

export const ingestEnergy = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });
  try {
    const reading = new EnergyReading({
      timestamp: req.body.timestamp || new Date(),
      building_id: req.body.building_id || 'HQ-TOWER-01',
      outdoor_temp_c: req.body.outdoor_temp_c,
      total_kw: req.body.total_kw,
      grid_carbon_intensity: req.body.grid_carbon_intensity,
      weather_source: req.body.weather_source || 'simulated',
      source: req.body.source || 'api',
      zones: req.body.zones || [],
    });
    await reading.save();
    
    // Broadcast real-time update
    if (io) {
      io.emit('energy_update', reading);
      (reading.zones || []).forEach((zone) => {
        io.emit('new_reading', {
          zone: zone.zone_id,
          timestamp: reading.timestamp,
          kwh: zone.current_kw,
          temp: zone.current_temp,
          occupancy: zone.occupancy_pct,
          building_total_kw: reading.total_kw,
          zones: reading.zones,
        });
      });
    }
    
    res.status(201).json(reading);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};

export const getEnergyHistory = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });
  try {
    const zoneId = req.params.zoneId || req.query.zone || 'all';
    const limit = parseInt(req.query.limit || req.query.hours, 10) || 168;
    
    let query = { building_id: 'HQ-TOWER-01' };
    if (zoneId !== 'all') {
      query['zones.zone_id'] = zoneId;
    }
    
    const readings = await EnergyReading.find(query)
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();
      
    res.json(readings.reverse());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

export const getEnergyHistorySeries = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  const hours = Math.min(24 * 30, Math.max(1, Number(req.query.hours) || 24));
  const zoneId = req.query.zone || 'all';

  try {
    const since = new Date(Date.now() - hours * 3600_000);
    const [readings, latestSchedule] = await Promise.all([
      EnergyReading.find({
        building_id: 'HQ-TOWER-01',
        timestamp: { $gte: since },
        ...(zoneId !== 'all' ? { 'zones.zone_id': zoneId } : {}),
      })
        .sort({ timestamp: 1 })
        .lean(),
      Schedule.findOne({ building_id: 'HQ-TOWER-01' }).sort({ generated_at: -1 }).lean(),
    ]);

    const baselineByHour = new Map();
    for (const hourRow of latestSchedule?.schedule || []) {
      const baseline = (hourRow.zones || [])
        .filter((zone) => zoneId === 'all' || zone.zone_id === zoneId)
        .reduce((sum, zone) => sum + (zone.baseline_kw || 0), 0);
      baselineByHour.set(hourRow.hour, Number(baseline.toFixed(2)));
    }

    // If we don't have any ingested readings yet, fall back to the AI engine's
    // simulated history so the chart can still populate.
    if (!readings.length) {
      try {
        const history = await getAI('/api/building/history', { zone_id: zoneId, hours });
        const records = Array.isArray(history?.records) ? history.records : [];

        const points = records.map((record) => {
          const ts = new Date(record.timestamp);
          const hour = Number.isFinite(Number(record.hour)) ? Number(record.hour) : ts.getHours();
          const zones = record?.zones || {};

          const actual = zoneId === 'all'
            ? Object.values(zones).reduce((sum, zone) => sum + Number(zone?.kw || 0), 0)
            : Number(zones?.[zoneId]?.kw || 0);
          const baseline = baselineByHour.get(hour) || 0;

          return {
            timestamp: ts.toISOString(),
            hour,
            actual_kwh: Number(Number(actual).toFixed(2)),
            baseline_kwh: Number(Number(baseline).toFixed(2)),
            savings_kwh: Number((baseline - actual).toFixed(2)),
          };
        });

        return res.json({ hours, zone: zoneId, points, source: 'ai_engine' });
      } catch (aiError) {
        // If AI engine is also unavailable, we'll fall through and return empty points.
        console.warn('[ENERGY] AI history fallback failed:', aiError?.message || aiError);
      }
    }

    const points = readings.map((reading) => {
      const ts = new Date(reading.timestamp);
      const actual = zoneId === 'all'
        ? Number(reading.total_kw || 0)
        : Number((reading.zones || []).find((zone) => zone.zone_id === zoneId)?.current_kw || 0);
      const baseline = baselineByHour.get(ts.getHours()) || 0;

      return {
        timestamp: ts.toISOString(),
        hour: ts.getHours(),
        actual_kwh: Number(actual.toFixed(2)),
        baseline_kwh: baseline,
        savings_kwh: Number((baseline - actual).toFixed(2)),
      };
    });

    return res.json({ hours, zone: zoneId, points, source: 'mongodb' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const exportEnergyReadings = async (_req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const rows = await EnergyReading.find({ building_id: 'HQ-TOWER-01' }).sort({ timestamp: -1 }).limit(5000).lean();
    const csv = toCsv(rows);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="energy-readings.csv"');
    return res.send(csv);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
