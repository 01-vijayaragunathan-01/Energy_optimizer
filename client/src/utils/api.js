// ─── Real API (Vite proxy → Node :3001 → FastAPI :8000) ─────────────────────
const BASE = import.meta.env.VITE_API_BASE || '/api';
const DEFAULT_TIMEOUT_MS = Number(import.meta.env.VITE_API_TIMEOUT_MS || 12000);

async function fetchJson(path, { method = 'GET', headers, body, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const r = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body,
      credentials: 'include',
      signal: controller.signal,
    });

    const contentType = r.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await r.json().catch(() => null) : await r.text().catch(() => null);

    if (!r.ok) {
      const message = (data && typeof data === 'object' && (data.error || data.message))
        ? (data.error || data.message)
        : `Request failed (${r.status})`;
      const err = new Error(message);
      err.status = r.status;
      err.data = data;
      throw err;
    }

    return data;
  } catch (e) {
    if (e?.name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw e;
  } finally {
    clearTimeout(id);
  }
}

export const api = {
  getSession:         () => fetchJson('/auth/me', { timeoutMs: 8000 }),
  logout:             () => fetchJson('/auth/logout', { method: 'POST', timeoutMs: 8000 }),

  // Health is public
  getHealth:          () => fetchJson('/health', { timeoutMs: 8000 }),

  // Core data
  getLive:            () => fetchJson('/live'),
  getHistory:         (zone = 'all', h = 168) => fetchJson(`/history?zone_id=${encodeURIComponent(zone)}&hours=${encodeURIComponent(h)}`),
  getDbHistory:       (hours = 168) => fetchJson(`/history/db?hours=${encodeURIComponent(hours)}`),
  getEnergySeries:    (hours = 24, zone = 'all') => fetchJson(`/energy/history?hours=${encodeURIComponent(hours)}&zone=${encodeURIComponent(zone)}`),
  exportEnergyReadings: () => fetch(`${BASE}/energy/export`, { credentials: 'include' }),

  // DB stats
  getDbStats:         () => fetchJson('/db/stats'),

  // Accuracy validator
  validateAccuracy:   (body = {}) => fetchJson('/utils/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    timeoutMs: 15000,
  }),

  // Schedule
  optimize:           (body = {}) => fetchJson('/schedule/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  generateSchedule:   (body = {}) => fetchJson('/schedule/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  getLatestSchedule:  () => fetchJson('/schedule/latest'),
  getLightingPlan:    () => fetchJson('/lighting/plan'),
  getScheduleHistory: (limit = 10) => fetchJson(`/schedules?limit=${encodeURIComponent(limit)}`),
  applyLightingPlan:  (id, body = {}) => fetchJson(`/schedule/zones/${encodeURIComponent(id)}/lighting`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),

  // Anomalies
  getAnomalies:       () => fetchJson('/anomalies'),
  getAnomalyStats:    () => fetchJson('/anomalies/stats'),
  checkAnomalies:     () => fetchJson('/anomalies/check', { method: 'POST' }),
  getAnomalyHistory:  (days = 7) => fetchJson(`/anomalies/history?days=${encodeURIComponent(days)}`),
  acknowledgeAnomaly: (id) => fetchJson(`/anomalies/${encodeURIComponent(id)}/acknowledge`, { method: 'PATCH' }),
  investigateAnomaly: (id, body = {}) => fetchJson(`/anomalies/${encodeURIComponent(id)}/investigate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  resolveAnomaly:     (id, body = {}) => fetchJson(`/anomalies/${encodeURIComponent(id)}/resolve`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  recheckAnomaly:     (id) => fetchJson(`/anomalies/${encodeURIComponent(id)}/recheck`, { method: 'POST' }),
  getAnomalyDetail:   (id) => fetchJson(`/anomalies/${encodeURIComponent(id)}`),
  getResolvedAnomalies:(page = 1, pageSize = 10) => fetchJson(`/anomalies/resolved?page=${encodeURIComponent(page)}&pageSize=${encodeURIComponent(pageSize)}`),
  clearResolvedAnomalies: () => fetchJson('/anomalies/resolved', { method: 'DELETE' }),

  // KPIs & Zones
  getKPIs:            () => fetchJson('/kpis'),
  getKpiHistory:      (days = 7) => fetchJson(`/kpis/history?days=${encodeURIComponent(days)}`),
  getZones:           () => fetchJson('/zones'),
  overrideZone:       (id, body = {}) => fetchJson(`/zones/${encodeURIComponent(id)}/override`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),

  // Weather
  getWeather:         () => fetchJson('/weather'),
  getWeatherToday:    () => fetchJson('/weather/today'),

  // Occupancy patterns
  getOccupancyPattern:(hours = 168) => fetchJson(`/live/occupancy-pattern?hours=${encodeURIComponent(hours)}`),

  // Real-time adaptation log
  getAdaptations:     (limit = 50) => fetchJson(`/adaptations?limit=${encodeURIComponent(limit)}`),

  // Occupant comfort feedback loop
  submitFeedback:     (body = {}) => fetchJson('/comfort/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }),
  getFeedbackSummary: () => fetchJson('/comfort/summary'),
  getComfortTimeline: () => fetchJson('/comfort/timeline'),
  getComfortAdjustments: (limit = 50) => fetchJson(`/comfort/adjustments?limit=${encodeURIComponent(limit)}`),
  revertComfortAdjustment: (adjustmentId) => fetchJson(`/comfort/revert/${encodeURIComponent(adjustmentId)}`, { method: 'POST' }),
  overrideFeedback:   (body = {}) => fetchJson('/feedback/override', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }),
  getFeedbackRules:   () => fetchJson('/comfort/rules'),
  saveComfortRules:   (body = {}) => fetchJson('/comfort/rules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }),
  resetComfortRules:  () => fetchJson('/comfort/rules', { method: 'DELETE' }),

  // Simulation
  runSimulation:      (body = {}) => fetchJson('/simulate/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), timeoutMs: 20000 }),
  applySimulation:    (body = {}) => fetchJson('/simulate/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), timeoutMs: 20000 }),

  // Admin
  getUsers:           () => fetchJson('/users'),
  updateUserRole:     (id, role) => fetchJson(`/users/${encodeURIComponent(id)}/role`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role }) }),
  deactivateUser:     (id) => fetchJson(`/users/${encodeURIComponent(id)}/deactivate`, { method: 'PATCH' }),
  getSystemConfig:    () => fetchJson('/admin/config'),
  updateSystemConfig: (body = {}) => fetchJson('/admin/config', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  getAuditLog:        (page = 1, pageSize = 25) => fetchJson(`/admin/audit-log?page=${encodeURIComponent(page)}&pageSize=${encodeURIComponent(pageSize)}`),

  // Auth (no auth header needed)
  register:           (body = {}) => fetchJson('/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), timeoutMs: 15000 }),
  login:              (body = {}) => fetchJson('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), timeoutMs: 15000 }),
};

// ─── Mock fallbacks (used when backend is unreachable) ────────────────────────
export const mockLive = () => ({
  timestamp: new Date().toISOString(),
  building_id: "HQ-TOWER-01",
  outdoor_temp_c: 36.2,
  total_kw: 184.7,
  grid_carbon_intensity: 0.82,
  weather_source: "simulated",
  zones: [
    { zone_id:"Z1", zone_name:"Open Office Floor 1",  zone_type:"office",     current_kw:48.2,  hvac_kw:32.1, lighting_kw:16.1, occupancy_pct:78, temperature_setpoint:23.0, current_temp:23.2, outdoor_temp:36.2, status:"optimized" },
    { zone_id:"Z2", zone_name:"Seminar Hall",         zone_type:"seminar",    current_kw:12.4,  hvac_kw:9.8,  lighting_kw:2.6,  occupancy_pct:40, temperature_setpoint:22.5, current_temp:22.6, outdoor_temp:36.2, status:"optimized" },
    { zone_id:"Z3", zone_name:"Server Room",          zone_type:"server",     current_kw:52.1,  hvac_kw:40.2, lighting_kw:1.9,  occupancy_pct:5,  temperature_setpoint:20.0, current_temp:20.1, outdoor_temp:36.2, status:"optimized" },
    { zone_id:"Z4", zone_name:"Executive Cabin Wing", zone_type:"executive",  current_kw:28.6,  hvac_kw:19.4, lighting_kw:9.2,  occupancy_pct:55, temperature_setpoint:23.5, current_temp:23.3, outdoor_temp:36.2, status:"baseline"  },
    { zone_id:"Z5", zone_name:"Cafeteria",            zone_type:"cafeteria",  current_kw:32.8,  hvac_kw:24.1, lighting_kw:8.7,  occupancy_pct:85, temperature_setpoint:24.0, current_temp:24.2, outdoor_temp:36.2, status:"optimized" },
    { zone_id:"Z6", zone_name:"Reception & Lobby",    zone_type:"reception",  current_kw:10.6,  hvac_kw:7.9,  lighting_kw:2.7,  occupancy_pct:30, temperature_setpoint:22.0, current_temp:22.1, outdoor_temp:36.2, status:"optimized" },
    { zone_id:"Z7", zone_name:"Restrooms & Common",   zone_type:"restroom",   current_kw:4.2,   hvac_kw:3.1,  lighting_kw:1.1,  occupancy_pct:20, temperature_setpoint:26.0, current_temp:26.2, outdoor_temp:36.2, status:"baseline"  },
    { zone_id:"Z8", zone_name:"Parking Basement",     zone_type:"parking",    current_kw:8.5,   hvac_kw:2.1,  lighting_kw:6.4,  occupancy_pct:10, temperature_setpoint:30.0, current_temp:30.5, outdoor_temp:36.2, status:"baseline"  },
  ],
});

export const mockKPIs = () => ({
  total_kwh_24h: 4420, cost_24h_inr: 37570, co2_24h_kg: 3625,
  baseline_kwh_24h: 5392, savings_pct: 18.2, mape: 6.4, efficiency_score: 84,
  carbon_trees_equiv: 167, top_consumer: "Z3",
});

export const mockAnomalies = () => ({
  anomalies: [
    { zone_id:"Z5", zone_name:"Cafeteria", timestamp:new Date(Date.now()-3600000).toISOString(), value_kw:48.2, expected_kw:28.6, z_score:2.9, isolation_score:-0.12, severity:"warning",  detection_method:"combined", message:"Consumption 68% above normal" },
    { zone_id:"Z1", zone_name:"Open Office Floor 1", timestamp:new Date(Date.now()-7200000).toISOString(), value_kw:72.4, expected_kw:48.2, z_score:3.8, isolation_score:-0.21, severity:"critical", detection_method:"combined", message:"Consumption 50% above normal" },
  ],
  total_detected: 2,
  detection_methods: ["z_score", "isolation_forest"],
});

export const mockSchedule = () => {
  const data = mockLive();
  const zones = data.zones.map(z => z.zone_id);
  const zoneNames = Object.fromEntries(data.zones.map(z => [z.zone_id, z.zone_name]));
  const zoneTypes = Object.fromEntries(data.zones.map(z => [z.zone_id, z.zone_type]));
  
  const schedule = Array.from({length:24},(_,h) => ({
    hour: h, time_label: `${String(h).padStart(2,'0')}:00`,
    zones: zones.map(zid => {
      const occ      = zid==="Z3" ? 5 : (h>=8&&h<=18) ? (30+Math.random()*60) : 5;
      const setpoint = zid==="Z3" ? 20 : occ<15 ? 28 : occ<40 ? 25 : 23;
      const kw       = zid==="Z3" ? 52 : (occ/100*40+5+Math.random()*4);
      return {
        zone_id:zid, zone_name:zoneNames[zid], zone_type:zoneTypes[zid],
        hvac_setpoint_c:setpoint, lighting_pct:occ<10?0:(h>=9&&h<=16)?45:80,
        occupancy_pct:Math.round(occ), optimized_kw:Math.round(kw*10)/10,
        baseline_kw:Math.round(kw*1.22*10)/10,
        outdoor_temp_c:28+8*Math.sin(Math.PI*(h-6)/13),
        solar_w_m2:h>=6&&h<=19?Math.round(900*Math.sin(Math.PI*(h-6)/13)):0,
      };
    }),
  }));
  return {
    building_id:"HQ-TOWER-01", generated_at:new Date().toISOString(),
    weather_source:"simulated",
    schedule,
    summary:{ total_optimized_kwh:4420,total_baseline_kwh:5392,kwh_saved:972,cost_saved_inr:8262,co2_saved_kg:798,pct_saved:18.2,mape_pct:6.4,efficiency_score:84 },
    ai_insights:[
      { title:"Pre-Cooling Strategy Active",   description:"Thermal mass pre-conditioning at 07:00. HVAC set to 22.5°C — 1.5° below comfort — to absorb building thermal mass before the 09:00 occupancy surge per ASHRAE 55.",          icon:"snowflake", impact:"Saves ~14 kWh during morning ramp-up", confidence:94 },
    ],
    key_decisions:[],
  };
};

export const mockHistory = () => {
  const records = Array.from({length:168},(_,i) => {
    const h  = i % 24;
    const ts = new Date(Date.now()-(167-i)*3600000);
    return {
      timestamp:ts.toISOString(), hour:h,
      zones:{
        Z1:{ kw:30+20*Math.sin(Math.PI*(h-6)/12)+Math.random()*5, occupancy_pct:h>=8&&h<=18?70:5, temp_c:35 },
      },
    };
  });
  return { zone_id:"all", hours:168, records };
};
