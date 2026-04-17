import cron from 'node-cron';
import { getAI, postAI } from './controllers/aiClient.js';
import EnergyReading from './models/EnergyReading.js';
import { getDBStatus } from './db.js';
import { io } from './index.js';

let simulatorActive = true;

// ── LAYER 1: INGESTION (Every 30 seconds) ────────────────────────────────────
cron.schedule('*/30 * * * * *', async () => {
  if (!simulatorActive || !getDBStatus()) return;

  try {
    // 1. Ingest simulated data from physics engine
    const data = await getAI('/api/building/live');
    
    // 2. Inject random anomaly spikes (5% chance)
    let hasSpike = false;
    if (Math.random() < 0.05) {
      const targetZoneIndex = Math.floor(Math.random() * data.zones.length);
      const targetZone = data.zones[targetZoneIndex];
      const multiplier = 1.5 + Math.random(); // 1.5x to 2.5x spike
      targetZone.current_kw = parseFloat((targetZone.current_kw * multiplier).toFixed(2));
      hasSpike = true;
      console.log(`[SIMULATOR] ⚠️ Injected ${multiplier.toFixed(1)}x spike into ${targetZone.zone_name}`);
    }

    // 3. Store in MongoDB
    const reading = new EnergyReading({
      timestamp: new Date(data.timestamp),
      building_id: data.building_id,
      outdoor_temp_c: data.outdoor_temp_c,
      total_kw: data.total_kw,
      grid_carbon_intensity: data.grid_carbon_intensity,
      weather_source: data.weather_source,
      source: 'simulator',
      zones: data.zones,
    });
    // In Recalculate total_kw if spiked
    if (hasSpike) {
      reading.total_kw = parseFloat(data.zones.reduce((sum, z) => sum + z.current_kw, 0).toFixed(2));
    }
    await reading.save();

    // 4. Emit to clients via WebSocket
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
    
    // 5. Trigger Anomaly Detection if spike was injected
    if (hasSpike) {
      setTimeout(async () => {
        try {
          const anomalyData = await postAI('/api/anomaly-detect', { zone_id: 'all', hours: 72 });
          if (anomalyData && anomalyData.anomalies && anomalyData.anomalies.length > 0) {
            import('./controllers/anomalyController.js').then(({ default: upsert }) => {
               // The controller does upsert, let's just trigger HTTP or do it directly
            });
            // We can just call the endpoint to save them and broadcast
            // Actually, best to just emit the raw anomalies and let clients fetch later
            if (io) {
              const anomaly = anomalyData.anomalies[0];
              io.emit('anomaly_alert', anomaly);
              io.emit('anomaly_detected', {
                id: anomaly._id,
                zone: anomaly.zone_id,
                severity: anomaly.severity,
                type: anomaly.detection_method,
                value: anomaly.value_kw,
                expected: anomaly.expected_kw,
                confidence: anomaly.confidence_pct || 80,
              });
            }
          }
        } catch (e) {
          console.warn('[SIMULATOR] Anomaly detect trigger failed:', e.message);
        }
      }, 2000);
    }
    
  } catch (e) {
    // Only log if not a standard "AI engine offline" error
    if (!e.message.includes('ECONNREFUSED')) {
      console.error('[SIMULATOR] Error:', e.message);
    }
  }
});
