import { postAI } from './aiClient.js';
import { getDBStatus } from '../db.js';
import Schedule from '../models/Schedule.js';

let lastSimulation = null;

const mapSimulationBody = (body = {}) => ({
  building_id: body.building_id || 'HQ-TOWER-01',
  outdoor_temp: body.outdoor_temp,
  occupancy: body.occupancy,
  tariff: body.tariff,
  hour: body.hour,
  weather_condition: body.weather_condition,
  hvac_efficiency: body.hvac_efficiency,
  lighting_auto: body.lighting_auto,
  schedule_type: body.schedule_type,
  target_temp_min: body.target_temp_min,
  target_temp_max: body.target_temp_max,
  prioritize_comfort: body.prioritize_comfort,
});

export const runSimulation = async (req, res) => {
  const startedAt = Date.now();

  try {
    const result = await postAI('/simulate', mapSimulationBody(req.body));
    lastSimulation = result;
    res.locals.auditResourceId = result.generated_at || result.building_id;

    return res.json({
      ...result,
      latency_ms: Date.now() - startedAt,
      predicted_kwh: result.predicted_kwh ?? result.simulated?.total_kwh,
      predicted_savings: result.predicted_savings ?? result.summary?.kwh_saved,
      predicted_savings_cost: result.predicted_savings_cost ?? result.summary?.cost_saved_inr,
      comfort_score: result.comfort_score ?? result.summary?.comfort_score,
    });
  } catch (error) {
    return res.status(502).json({ error: 'Simulation failed', detail: error.message });
  }
};

export const applySimulation = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  const simulation = req.body?.simulation || lastSimulation;
  if (!simulation?.schedule) {
    return res.status(400).json({ error: 'No simulation result available to apply' });
  }

  try {
    const doc = await Schedule.create({
      building_id: simulation.building_id || 'HQ-TOWER-01',
      generated_at: simulation.generated_at ? new Date(simulation.generated_at) : new Date(),
      schedule: simulation.schedule,
      summary: simulation.summary,
      baseline: simulation.baseline,
      simulated: simulation.simulated,
      ai_insights: simulation.ai_insights,
      key_decisions: simulation.key_decisions,
      explanation: simulation.explanation,
      parameters: simulation.parameters,
      weather_source: simulation.weather_source || 'scenario',
      source: 'simulation_apply',
      savings_kwh: simulation.summary?.kwh_saved,
      savings_pct: simulation.summary?.pct_saved,
      baseline_kwh: simulation.summary?.total_baseline_kwh,
    });

    lastSimulation = simulation;
    res.locals.auditResourceId = doc._id;
    return res.status(201).json({ message: 'Simulation schedule applied', schedule: doc });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
