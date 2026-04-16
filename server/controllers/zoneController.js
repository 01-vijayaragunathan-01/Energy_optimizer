import Zone from '../models/Zone.js';
import { getDBStatus } from '../db.js';
import { getAI } from './aiClient.js';

export const getZones = async (req, res) => {
  try {
    // Prefer MongoDB zones (required for feedback flow, since it needs Zone._id).
    if (getDBStatus()) {
      const zones = await Zone.find().sort({ zone_id: 1 });
      if (zones.length > 0) {
        console.log(`[ZONES] Served ${zones.length} zones from MongoDB`);
        return res.json(zones);
      }

      // Auto-seed zones from the AI engine if DB is connected but empty.
      console.warn('[ZONES] No zones found in MongoDB. Seeding from AI engine /api/zones...');
      const data = await getAI('/api/zones');
      const list = Array.isArray(data) ? data : [];

      if (list.length > 0) {
        const docs = list.map((z) => ({
          zone_id: String(z.id || ''),
          name: String(z.name || ''),
          area_sqft: Number(z.area_sqft || 0),
          floor: Number.isFinite(Number(z.floor)) ? Number(z.floor) : 0,
          max_occupancy: Number.isFinite(Number(z.max_occupancy)) ? Number(z.max_occupancy) : 0,
          zone_type: String(z.type || ''),
          sensors: Array.isArray(z.sensors) ? z.sensors.map(String) : [],
        })).filter((z) => z.zone_id && z.name && z.zone_type);

        if (docs.length > 0) {
          try {
            await Zone.insertMany(docs, { ordered: false });
            console.log(`[ZONES] Seeded ${docs.length} zones into MongoDB`);
          } catch (e) {
            // Ignore duplicates/partial insert errors; we re-query below.
            console.warn('[ZONES] Zone seeding warning:', e?.message || e);
          }
        }
      }

      const seeded = await Zone.find().sort({ zone_id: 1 });
      if (seeded.length > 0) {
        console.log(`[ZONES] Served ${seeded.length} zones from MongoDB (post-seed)`);
        return res.json(seeded);
      }

      console.warn('[ZONES] MongoDB still has no zones after seeding attempt; returning AI engine zones as-is');
      return res.json(list);
    }

    // Fallback to Python engine if DB is offline
    const data = await getAI('/api/zones');
    return res.json(data);
  } catch (e) {
    console.error('[ZONES] Failed to load zones:', e?.message || e);
    return res.status(500).json({ error: e.message });
  }
};

export const createZone = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });
  try {
    const zone = new Zone(req.body);
    await zone.save();
    res.status(201).json(zone);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};
