import EnergyReading from '../models/EnergyReading.js';
import { getDBStatus } from '../db.js';
import { io } from '../index.js'; // Will export io later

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
    if (io) io.emit('energy_update', reading);
    
    res.status(201).json(reading);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};

export const getEnergyHistory = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });
  try {
    const zoneId = req.params.zoneId;
    const limit = parseInt(req.query.limit) || 168;
    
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
