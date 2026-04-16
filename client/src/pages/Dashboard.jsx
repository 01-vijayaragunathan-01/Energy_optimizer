import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import { api } from '../utils/api.js';

const ZONE_COLORS = { Z1:'#2563eb',Z2:'#0891b2',Z3:'#dc2626',Z4:'#7c3aed',Z5:'#16a34a',Z6:'#d97706', Z7:'#0284c7', Z8:'#475569' };

const Tip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:'#fff',border:'1px solid var(--border)',borderRadius:10,padding:'10px 14px',fontSize:'0.78rem',boxShadow:'var(--shadow-md)' }}>
      <div style={{ color:'var(--text-muted)',marginBottom:6,fontWeight:600 }}>{label}</div>
      {payload.map((p,i)=>(
        <div key={i} style={{ color:p.color,fontFamily:'JetBrains Mono',fontWeight:500 }}>
          {p.name}: {typeof p.value==='number'?p.value.toFixed(1):p.value}
        </div>
      ))}
    </div>
  );
};

const KPICard = ({ label, value, unit, sub, delta, color, icon, bg }) => (
  <div className="card fade-up" style={{ padding:'18px 20px' }}>
    <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start' }}>
      <div style={{ flex:1 }}>
        <div className="section-title" style={{ marginBottom:8 }}>{label}</div>
        <div style={{ display:'flex',alignItems:'baseline',gap:4 }}>
          <span className="metric-value num" style={{ color: color || 'var(--accent-primary)' }}>{value}</span>
          {unit && <span style={{ fontSize:'0.85rem',color:'var(--text-muted)',fontWeight:500 }}>{unit}</span>}
        </div>
        {sub && <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:4 }}>{sub}</div>}
        {delta !== undefined && (
          <div style={{ marginTop:8,display:'flex',alignItems:'center',gap:5 }}>
            <span style={{ fontSize:'0.75rem',fontWeight:700,color:delta>=0?'var(--accent-green)':'var(--accent-red)' }}>
              {delta>=0?'▲':'▼'} {Math.abs(delta)}%
            </span>
            <span style={{ fontSize:'0.68rem',color:'var(--text-muted)' }}>vs baseline</span>
          </div>
        )}
      </div>
      <div style={{ width:44,height:44,borderRadius:12,background:bg||'var(--blue-50)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1.4rem',flexShrink:0 }}>{icon}</div>
    </div>
  </div>
);

export default function Dashboard({
  live,
  kpis,
  schedule,
  dataSource,
  feedbackSummary,
  comfortAdjustments,
  feedbackUpdatedAt,
  onRefreshFeedback,
  adaptations,
  onRefreshAdaptations,
}) {
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideZone, setOverrideZone] = useState(null);
  const [overrideSetpoint, setOverrideSetpoint] = useState(24);
  const [overrideReason, setOverrideReason] = useState('Too Cold for Tenants');
  const [savingOverride, setSavingOverride] = useState(false);

  const [occupancyPattern, setOccupancyPattern] = useState(null);
  const [occupancyZoneKey, setOccupancyZoneKey] = useState('ALL');
  const [occupancyLoading, setOccupancyLoading] = useState(false);
  const [occupancyError, setOccupancyError] = useState(null);

  useEffect(() => {
    let alive = true;

    (async () => {
      setOccupancyLoading(true);
      setOccupancyError(null);
      try {
        const data = await api.getOccupancyPattern(168);
        if (!alive) return;
        setOccupancyPattern(data);
      } catch (e) {
        if (!alive) return;
        setOccupancyError(e?.message || 'Failed to load occupancy pattern');
      } finally {
        if (alive) setOccupancyLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const [accuracyReport, setAccuracyReport] = useState(null);
  const [accuracyLoading, setAccuracyLoading] = useState(false);
  const [accuracyError, setAccuracyError] = useState(null);

  useEffect(() => {
    let alive = true;

    (async () => {
      setAccuracyLoading(true);
      setAccuracyError(null);
      try {
        const data = await api.validateAccuracy({ zone_id: 'all', hours_ahead: 24, pass_mape_pct: 8 });
        if (!alive) return;
        setAccuracyReport(data);
      } catch (e) {
        if (!alive) return;
        setAccuracyError(e?.message || 'Failed to validate accuracy');
      } finally {
        if (alive) setAccuracyLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const liveZonesByKey = useMemo(() => { 
    const map = {};
    (live?.zones || []).forEach((zone) => {
      map[zone.zone_id] = zone;
    });
    return map;
  }, [live?.zones]);

  const comfortRows = useMemo(() => {
    if (!Array.isArray(feedbackSummary)) return [];
    return feedbackSummary.map((row) => {
      const totalVotes = Number(row.totalVotes ?? (row.too_hot + row.just_right + row.too_cold));
      const happiness = totalVotes > 0
        ? Math.round((row.just_right / totalVotes) * 100)
        : 0;

      return {
        ...row,
        totalVotes,
        happiness,
        zoneName: row.zoneName || liveZonesByKey[row.zoneKey]?.zone_name || row.zoneKey,
        autoAdjustment: comfortAdjustments?.[row.zoneId] || row.autoAdjustment || null,
      };
    });
  }, [feedbackSummary, liveZonesByKey, comfortAdjustments]);

  const adaptationRows = Array.isArray(adaptations) ? adaptations.slice(0, 8) : [];
  const latestAdaptationMs = adaptationRows[0]?.timestamp ? new Date(adaptationRows[0].timestamp).getTime() : null;
  const adaptationIsFresh = Number.isFinite(latestAdaptationMs) && (Date.now() - latestAdaptationMs) < 5 * 60 * 1000;

  const openOverrideModal = (row) => {
    setOverrideZone(row);
    setOverrideSetpoint(24);
    setOverrideReason('Too Cold for Tenants');
    setOverrideOpen(true);
  };

  const submitOverride = async () => {
    if (!overrideZone) return;
    setSavingOverride(true);
    try {
      await api.overrideFeedback({
        zoneId: overrideZone.zoneId,
        setpoint: Number(overrideSetpoint),
        reason: overrideReason,
      });
      toast.success(`Override saved for ${overrideZone.zoneName}`);
      setOverrideOpen(false);
      if (typeof onRefreshFeedback === 'function') {
        onRefreshFeedback();
      }
    } catch (e) {
      toast.error(e?.message || 'Failed to save override');
    } finally {
      setSavingOverride(false);
    }
  };

  const refreshAccuracy = async () => {
    setAccuracyLoading(true);
    setAccuracyError(null);
    try {
      const data = await api.validateAccuracy({ zone_id: 'all', hours_ahead: 24, pass_mape_pct: 8, force: true });
      setAccuracyReport(data);
      toast.success('Accuracy validation refreshed');
    } catch (e) {
      setAccuracyError(e?.message || 'Failed to validate accuracy');
      toast.error(e?.message || 'Failed to validate accuracy');
    } finally {
      setAccuracyLoading(false);
    }
  };

  if (!live || !kpis || !schedule) return null;

  const chartData = schedule.schedule.map((h) => ({
    time: h.time_label,
    Optimized: Math.round(h.zones.reduce((s, z) => s + z.optimized_kw, 0) * 10) / 10,
    Baseline: Math.round(h.zones.reduce((s, z) => s + z.baseline_kw, 0) * 10) / 10,
  }));

  const weatherImpactData = schedule.schedule.map((h) => {
    const optimized = Math.round(h.zones.reduce((s, z) => s + z.optimized_kw, 0) * 10) / 10;
    const first = Array.isArray(h.zones) && h.zones.length > 0 ? h.zones[0] : {};
    const solarRaw = Number(first.solar_w_m2) || 0;

    return {
      time: h.time_label,
      OptimizedKW: optimized,
      SolarIndex: Math.round((solarRaw / 10) * 10) / 10, // solar W/m² ÷ 10
      OutdoorTempC: Number(first.outdoor_temp_c) || 0,
    };
  });

  const zoneData = live.zones.map((z) => ({
    name: z.zone_id,
    fullName: z.zone_name,
    HVAC: z.hvac_kw,
    Lighting: z.lighting_kw,
  }));

  const occupancyZones = occupancyPattern?.zone_patterns || [];
  const occupancySeries = occupancyZoneKey === 'ALL'
    ? occupancyPattern?.building_pattern
    : occupancyZones.find((z) => z.zone_id === occupancyZoneKey)?.pattern;

  const occupancyLabel = occupancyZoneKey === 'ALL'
    ? 'All Zones (avg)'
    : (occupancyZones.find((z) => z.zone_id === occupancyZoneKey)?.zone_name || occupancyZoneKey);

  const occupancyChartData = (occupancySeries || []).map((p) => ({
    time: `${String(p.hour).padStart(2, '0')}:00`,
    Occupancy: Number(p.occupancy_pct) || 0,
  }));

  const eff = kpis.efficiency_score;

  return (
    <div>
      {/* Simulation Banner */}
      {dataSource === 'demo' || (live?.data_source === 'simulated') ? (
        <div style={{ background:'var(--accent-amber-bg)',border:'1px solid var(--accent-amber)',borderRadius:8,padding:'10px 16px',marginBottom:20,display:'flex',alignItems:'center',gap:12 }}>
          <span style={{ fontSize:'1.2rem' }}>🟡</span>
          <div>
            <div style={{ fontWeight:700,fontSize:'0.85rem',color:'#92400e' }}>Simulated Sensor Data Active</div>
            <div style={{ fontSize:'0.75rem',color:'#b45309' }}>This dashboard is currently displaying physics-based simulated data from the 30s cron job. Connect real IoT sensors to replace this feed.</div>
          </div>
        </div>
      ) : null}

      {/* KPI Grid */}
      <div style={{ display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(175px,1fr))',gap:14,marginBottom:24 }}>
        <KPICard label="Total Power Now"  value={live.total_kw?.toFixed(1)??'—'} unit="kW"  sub={`${live.zones?.length??8} zones`}    icon="⚡" bg="#eff6ff" color="var(--blue-600)" />
        <KPICard label="Energy Saved 24h" value={((kpis.baseline_kwh_24h||0)-(kpis.total_kwh_24h||0)).toFixed(0)||'972'} unit="kWh" delta={kpis.savings_pct} icon="💡" bg="#f0fdf4" color="var(--accent-green)" />
        <KPICard label="Cost Savings"     value={`₹${Math.round(((kpis.baseline_kwh_24h||0)-(kpis.total_kwh_24h||0))*8.5).toLocaleString()}`} sub="today vs baseline" icon="💰" bg="#fffbeb" color="var(--accent-amber)" />
        <KPICard label="CO₂ Avoided"      value={kpis.co2_24h_kg>0?Math.round(kpis.co2_24h_kg*kpis.savings_pct/100):'798'} unit="kg" sub={`≈${kpis.carbon_trees_equiv} trees`} icon="🌿" bg="#f0fdf4" color="#16a34a" />
        <KPICard label="Forecast MAPE"    value={kpis.mape} unit="%" sub="Target <8%" icon="🎯" bg={kpis.mape<8?"#f0fdf4":"#fff7ed"} color={kpis.mape<8?'var(--accent-green)':'var(--accent-amber)'} />
        <KPICard label="Efficiency Score" value={eff} unit="/100" delta={eff-65} icon="📊" bg="var(--blue-50)" color="var(--accent-primary)" />
      </div>

      {/* Charts row */}
      <div style={{ display:'grid',gridTemplateColumns:'2fr 1fr',gap:16,marginBottom:16 }}>
        {/* 24h load profile */}
        <div className="card fade-up-d1" style={{ padding:20 }}>
          <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:16 }}>
            <div>
              <div style={{ fontWeight:700,fontSize:'0.95rem',color:'var(--text-primary)' }}>24-Hour Load Profile</div>
              <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:2 }}>Optimized vs Baseline (kW) — ASHRAE physics model</div>
            </div>
            <div style={{ display:'flex',gap:12,fontSize:'0.7rem' }}>
              <span style={{ display:'flex',alignItems:'center',gap:5,color:'var(--blue-600)',fontWeight:600 }}><span style={{ width:12,height:3,background:'var(--blue-600)',display:'block',borderRadius:2 }}/> Optimized</span>
              <span style={{ display:'flex',alignItems:'center',gap:5,color:'var(--text-muted)' }}><span style={{ width:12,height:3,background:'#cbd5e1',display:'block',borderRadius:2 }}/> Baseline</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={chartData} margin={{ top:5,right:5,bottom:0,left:0 }}>
              <defs>
                <linearGradient id="gOpt"  x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#2563eb" stopOpacity={0.15}/>
                  <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="gBase" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#94a3b8" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#94a3b8" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="time" tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} interval={3} />
              <YAxis tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} axisLine={false} />
              <Tooltip content={<Tip />} />
              <Area type="monotone" dataKey="Baseline"  stroke="#cbd5e1" strokeWidth={1.5} fill="url(#gBase)" strokeDasharray="4 2" dot={false} />
              <Area type="monotone" dataKey="Optimized" stroke="#2563eb" strokeWidth={2.5} fill="url(#gOpt)"  dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Zone load */}
        <div className="card fade-up-d2" style={{ padding:20 }}>
          <div style={{ fontWeight:700,fontSize:'0.95rem',marginBottom:4,color:'var(--text-primary)' }}>Zone Load Now</div>
          <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginBottom:14 }}>HVAC + Lighting (kW) — live</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={zoneData} margin={{ top:0,right:0,bottom:0,left:-20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} />
              <YAxis tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} axisLine={false} />
              <Tooltip content={<Tip />} />
              <Bar dataKey="HVAC"     stackId="a" fill="#2563eb" radius={[0,0,0,0]} />
              <Bar dataKey="Lighting" stackId="a" fill="#93c5fd" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Weather impact */}
      <div className="card fade-up-d2" style={{ padding:20,marginBottom:16 }}>
        <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:16,flexWrap:'wrap',gap:12 }}>
          <div>
            <div style={{ fontWeight:700,fontSize:'0.95rem',color:'var(--text-primary)' }}>Weather Impact (Next 24h)</div>
            <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:2 }}>
              Outdoor temperature + solar intensity vs optimized load
            </div>
          </div>
          <div style={{ display:'flex',gap:12,fontSize:'0.7rem',flexWrap:'wrap' }}>
            <span style={{ display:'flex',alignItems:'center',gap:5,color:'var(--blue-600)',fontWeight:600 }}><span style={{ width:12,height:3,background:'var(--blue-600)',display:'block',borderRadius:2 }}/> Optimized (kW)</span>
            <span style={{ display:'flex',alignItems:'center',gap:5,color:'var(--accent-amber)',fontWeight:600 }}><span style={{ width:12,height:3,background:'var(--accent-amber)',display:'block',borderRadius:2 }}/> Solar (W/m² ÷ 10)</span>
            <span style={{ display:'flex',alignItems:'center',gap:5,color:'#f97316',fontWeight:600 }}><span style={{ width:12,height:3,background:'#f97316',display:'block',borderRadius:2 }}/> Temp (°C)</span>
          </div>
        </div>

        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={weatherImpactData} margin={{ top:5,right:20,bottom:0,left:0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="time" tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} interval={3} />
            <YAxis yAxisId="kw" tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} axisLine={false} />
            <YAxis yAxisId="temp" orientation="right" tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} axisLine={false} />
            <Tooltip content={<Tip />} />
            <Line yAxisId="kw" type="monotone" dataKey="OptimizedKW" name="Optimized (kW)" stroke="#2563eb" strokeWidth={2.5} dot={false} />
            <Line yAxisId="kw" type="monotone" dataKey="SolarIndex" name="Solar (W/m² ÷ 10)" stroke="#fbbf24" strokeWidth={2} dot={false} strokeDasharray="5 3" />
            <Line yAxisId="temp" type="monotone" dataKey="OutdoorTempC" name="Outdoor Temp (°C)" stroke="#f97316" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Occupancy pattern */}
      <div className="card fade-up-d3" style={{ padding:20,marginBottom:16 }}>
        <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16,gap:12,flexWrap:'wrap' }}>
          <div>
            <div style={{ fontWeight:700,fontSize:'0.95rem',color:'var(--text-primary)' }}>Occupancy Pattern</div>
            <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:2 }}>
              Avg occupancy by hour {occupancyPattern?.source === 'mongodb' ? `(last ${occupancyPattern.window_hours}h)` : ''}
            </div>
          </div>
          <div style={{ display:'flex',alignItems:'center',gap:10 }}>
            <span className="section-title" style={{ margin:0 }}>Zone:</span>
            <select
              value={occupancyZoneKey}
              onChange={(e) => setOccupancyZoneKey(e.target.value)}
              style={{
                borderRadius: 10,
                border: '1px solid var(--border)',
                padding: '8px 10px',
                fontSize: '0.8rem',
                color: 'var(--text-secondary)',
                background: '#fff',
                minWidth: 220,
              }}
            >
              <option value="ALL">All Zones (avg)</option>
              {occupancyZones.map((z) => (
                <option key={z.zone_id} value={z.zone_id}>{z.zone_id} — {z.zone_name}</option>
              ))}
            </select>
          </div>
        </div>

        {occupancyLoading ? (
          <div style={{ fontSize:'0.85rem',color:'var(--text-muted)' }}>Loading occupancy pattern…</div>
        ) : occupancyError ? (
          <div style={{ fontSize:'0.85rem',color:'var(--accent-red)' }}>{occupancyError}</div>
        ) : occupancyChartData.length === 0 ? (
          <div style={{ fontSize:'0.85rem',color:'var(--text-muted)' }}>
            No occupancy history found yet. Wait for the simulator to ingest a few minutes of data.
          </div>
        ) : (
          <div>
            <div style={{ fontSize:'0.75rem',color:'var(--text-muted)',marginBottom:10 }}>
              Showing: <b style={{ color:'var(--text-primary)' }}>{occupancyLabel}</b>
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={occupancyChartData} margin={{ top:5,right:20,bottom:0,left:0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="time" tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} interval={3} />
                <YAxis domain={[0, 100]} tick={{ fill:'#94a3b8',fontSize:10 }} tickLine={false} axisLine={false} />
                <Tooltip content={<Tip />} />
                <Line type="monotone" dataKey="Occupancy" name="Occupancy (%)" stroke="#2563eb" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Accuracy validator */}
      <div className="card fade-up-d4" style={{ padding:20,marginBottom:16 }}>
        <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16,gap:12,flexWrap:'wrap' }}>
          <div>
            <div style={{ fontWeight:700,fontSize:'0.95rem',color:'var(--text-primary)' }}>Accuracy Validator</div>
            <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:2 }}>
              Forecast backtest MAPE (lower is better)
            </div>
          </div>
          <div style={{ display:'flex',alignItems:'center',gap:10,flexWrap:'wrap' }}>
            {accuracyReport && (
              <span className={`badge ${accuracyReport.pass ? 'badge-green' : 'badge-red'}`}>
                {accuracyReport.pass ? 'PASS' : 'FAIL'} ≤ {accuracyReport.pass_mape_pct}%
              </span>
            )}
            <button className="btn-outline" onClick={refreshAccuracy} disabled={accuracyLoading} style={{ padding:'6px 12px',fontSize:'0.74rem' }}>
              {accuracyLoading ? 'Validating…' : 'Revalidate'}
            </button>
          </div>
        </div>

        {accuracyLoading && !accuracyReport ? (
          <div style={{ fontSize:'0.85rem',color:'var(--text-muted)' }}>Running validation…</div>
        ) : accuracyError ? (
          <div style={{ fontSize:'0.85rem',color:'var(--accent-red)' }}>{accuracyError}</div>
        ) : accuracyReport ? (
          <div>
            <div style={{ display:'flex',alignItems:'baseline',gap:10,flexWrap:'wrap',marginBottom:12 }}>
              <div style={{ fontSize:'0.78rem',color:'var(--text-muted)' }}>Overall MAPE</div>
              <div className="num" style={{ fontSize:'1.4rem',fontWeight:800,color:accuracyReport.pass ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                {typeof accuracyReport.overall_mape_pct === 'number' ? accuracyReport.overall_mape_pct.toFixed(2) : '—'}%
              </div>
              <span className={`badge ${accuracyReport.cached ? 'badge-gray' : 'badge-blue'}`}>
                {accuracyReport.cached ? 'cached' : 'live'}
              </span>
              {accuracyReport.model_type && <span className="badge badge-gray">{accuracyReport.model_type}</span>}
            </div>

            {Array.isArray(accuracyReport.per_zone) && accuracyReport.per_zone.length > 0 && (
              <div style={{ display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:10 }}>
                {accuracyReport.per_zone.slice(0, 6).map((z) => {
                  const m = Number(z.mape_pct);
                  const denom = Number(accuracyReport.pass_mape_pct) || 10;
                  const w = Number.isFinite(m) ? Math.min(100, Math.max(0, (m / denom) * 100)) : 0;
                  const bar = Number.isFinite(m) && m > denom ? 'var(--accent-red)' : 'var(--accent-green)';
                  return (
                    <div key={z.zone_id} style={{ border:'1px solid var(--border)',borderRadius:10,padding:'10px 12px',background:'#fff' }}>
                      <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',gap:10 }}>
                        <div style={{ fontWeight:700,fontSize:'0.8rem',color:'var(--text-primary)' }}>{z.zone_id}</div>
                        <div className="num" style={{ fontSize:'0.85rem',color:'var(--text-secondary)' }}>
                          {Number.isFinite(m) ? `${m.toFixed(2)}%` : '—'}
                        </div>
                      </div>
                      <div style={{ fontSize:'0.7rem',color:'var(--text-muted)',marginTop:4,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis' }}>
                        {z.zone_name || ''}
                      </div>
                      <div style={{ marginTop:8,height:6,background:'#e2e8f0',borderRadius:99,overflow:'hidden' }}>
                        <div style={{ width:`${w}%`,height:'100%',background:bar,borderRadius:99 }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div style={{ fontSize:'0.85rem',color:'var(--text-muted)' }}>No validation results yet.</div>
        )}
      </div>

      {/* Zone cards + AI Insights */}
      <div style={{ display:'grid',gridTemplateColumns:'1.2fr 1fr',gap:16,marginBottom:16 }}>
        {/* Live zones */}
        <div className="card fade-up-d3" style={{ padding:20 }}>
          <div style={{ fontWeight:700,fontSize:'0.95rem',marginBottom:16,color:'var(--text-primary)' }}>Live Zone Status</div>
          <div style={{ display:'flex',flexDirection:'column',gap:8 }}>
            {live.zones.map((zone,i) => (
              <div key={zone.zone_id} style={{
                display:'flex',alignItems:'center',gap:12,
                padding:'10px 14px',borderRadius:10,
                background: i%2===0 ? '#f8faff' : '#ffffff',
                border:'1px solid var(--border)',
              }}>
                <div style={{ width:10,height:10,borderRadius:'50%',background:ZONE_COLORS[zone.zone_id]||'#2563eb',flexShrink:0 }}/>
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ fontSize:'0.8rem',fontWeight:600,color:'var(--text-primary)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis' }}>{zone.zone_name}</div>
                  <div style={{ marginTop:4,display:'flex',gap:6,alignItems:'center' }}>
                    <div className="zone-bar" style={{ flex:1 }}>
                      <div className="zone-bar-fill" style={{ width:`${zone.occupancy_pct}%`,background:ZONE_COLORS[zone.zone_id]||'#2563eb' }}/>
                    </div>
                    <span style={{ fontSize:'0.65rem',color:'var(--text-muted)',whiteSpace:'nowrap' }}>{zone.occupancy_pct}%</span>
                  </div>
                </div>
                <div style={{ textAlign:'right',flexShrink:0 }}>
                  <div className="num" style={{ fontSize:'0.9rem',fontWeight:700,color:'var(--text-primary)' }}>{zone.current_kw} kW</div>
                  <div style={{ fontSize:'0.65rem',color:'var(--text-muted)' }}>{zone.temperature_setpoint}°C</div>
                </div>
                <span className={`badge ${zone.status==='optimized'?'badge-green':'badge-gray'}`}>
                  {zone.status==='optimized'?'AI':'Base'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* AI Insights */}
        <div className="card fade-up-d4" style={{ padding:20,overflow:'hidden' }}>
          <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:16 }}>
            <div style={{ width:32,height:32,borderRadius:8,background:'linear-gradient(135deg,#2563eb,#0891b2)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1rem',flexShrink:0 }}>✨</div>
            <div>
              <div style={{ fontWeight:700,fontSize:'0.95rem',color:'var(--text-primary)' }}>AI Explanations</div>
              <div style={{ fontSize:'0.68rem',color:'var(--text-muted)' }}>Why each HVAC decision was made</div>
            </div>
          </div>
          <div style={{ display:'flex',flexDirection:'column',gap:9,maxHeight:320,overflowY:'auto' }}>
            {schedule.ai_insights?.map((ins,i) => (
              <div key={i} className="insight-card" style={{ padding:'12px 14px' }}>
                <div style={{ fontWeight:600,fontSize:'0.8rem',color:'var(--text-primary)',marginBottom:4 }}>{ins.title}</div>
                <div style={{ fontSize:'0.72rem',color:'var(--text-secondary)',lineHeight:1.55 }}>{ins.description}</div>
                <div style={{ marginTop:8,display:'flex',justifyContent:'space-between',alignItems:'center' }}>
                  <span style={{ fontSize:'0.68rem',color:'var(--accent-green)',fontWeight:600 }}>{ins.impact}</span>
                  <div style={{ display:'flex',alignItems:'center',gap:4 }}>
                    <div style={{ width:30,height:3,background:'var(--blue-100)',borderRadius:2,overflow:'hidden' }}>
                      <div style={{ width:`${ins.confidence}%`,height:'100%',background:'var(--accent-primary)',borderRadius:2 }}/>
                    </div>
                    <span style={{ fontSize:'0.65rem',color:'var(--text-muted)' }}>{ins.confidence}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Summary bar */}
      <div className="card" style={{ padding:'16px 24px',display:'flex',gap:28,alignItems:'center',flexWrap:'wrap',background:'linear-gradient(135deg,var(--blue-600),var(--blue-800))' }}>
        <div style={{ fontSize:'0.65rem',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.1em',color:'rgba(255,255,255,0.7)' }}>24h Summary</div>
        {[
          { label:'Optimized',   value:`${schedule.summary?.total_optimized_kwh??'—'} kWh` },
          { label:'Baseline',    value:`${schedule.summary?.total_baseline_kwh??'—'} kWh` },
          { label:'Saved',       value:`${schedule.summary?.kwh_saved??'—'} kWh` },
          { label:'Cost Saved',  value:`₹${schedule.summary?.cost_saved_inr?.toLocaleString()??'—'}` },
          { label:'CO₂ Avoided', value:`${schedule.summary?.co2_saved_kg??'—'} kg` },
          { label:'Reduction',   value:`${schedule.summary?.pct_saved??'—'}%` },
          { label:'MAPE',        value:`${schedule.summary?.mape_pct??kpis.mape??'—'}%` },
        ].map((m,i) => (
          <div key={i}>
            <div style={{ fontSize:'0.6rem',color:'rgba(255,255,255,0.6)',textTransform:'uppercase',letterSpacing:'0.08em',marginBottom:2 }}>{m.label}</div>
            <div className="num" style={{ fontSize:'1rem',fontWeight:700,color:'#ffffff' }}>{m.value}</div>
          </div>
        ))}
        {schedule.latency_ms && (
          <div style={{ marginLeft:'auto' }}>
            <div style={{ fontSize:'0.6rem',color:'rgba(255,255,255,0.6)',textTransform:'uppercase',letterSpacing:'0.08em',marginBottom:2 }}>Latency</div>
            <div className="num" style={{ fontSize:'1rem',fontWeight:700,color:schedule.latency_ms<2000?'#86efac':'#fde68a' }}>{schedule.latency_ms}ms</div>
          </div>
        )}
      </div>

      {/* Real-time adaptations */}
      <div className="card" style={{ marginTop: 16, padding: '18px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: 99, background: adaptationIsFresh ? 'var(--accent-green)' : 'var(--text-muted)' }} />
              <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)' }}>Real-time Adaptations</div>
              <span className={`badge ${adaptationIsFresh ? 'badge-green' : 'badge-gray'}`}>
                {adaptationIsFresh ? 'LIVE' : 'idle'}
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 3 }}>
              Latest automatic actions applied by the AI engine (comfort loop, etc.)
            </div>
          </div>
          {typeof onRefreshAdaptations === 'function' && (
            <button
              className="btn-outline"
              style={{ padding: '6px 12px', fontSize: '0.74rem' }}
              onClick={onRefreshAdaptations}
            >
              Refresh Adaptations
            </button>
          )}
        </div>

        {adaptationRows.length === 0 ? (
          <div style={{
            border: '1px dashed var(--border)',
            borderRadius: 10,
            padding: '16px',
            marginTop: 8,
            color: 'var(--text-muted)',
            fontSize: '0.8rem',
            textAlign: 'center',
          }}>
            No adaptation events recorded yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {adaptationRows.map((row, idx) => {
              const zoneLabel = row?.zone_name || row?.zoneName || row?.zone_id || row?.zoneKey || '—';
              const ts = row?.timestamp ? new Date(row.timestamp) : null;
              const setpoint = row?.payload?.new_setpoint;

              return (
                <div
                  key={row?._id || row?.id || idx}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: '12px 12px 10px',
                    background: '#fff',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                      {zoneLabel}
                    </div>
                    <span className="badge badge-blue" style={{ textTransform: 'capitalize' }}>
                      {String(row?.type || 'adaptation').replaceAll('_', ' ')}
                    </span>
                  </div>

                  <div style={{ marginTop: 8, fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    {row?.message || row?.payload?.reason || '—'}
                  </div>

                  <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {ts && Number.isFinite(ts.getTime()) ? ts.toLocaleString() : ''}
                    </div>
                    {Number.isFinite(Number(setpoint)) && (
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        New setpoint: <b style={{ color: 'var(--text-primary)' }}>{Number(setpoint)}°C</b>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Occupant Comfort Monitor */}
      <div className="card" style={{ marginTop: 16, padding: '18px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)' }}>Occupant Comfort Monitor</div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 3 }}>
              Last hour feedback across all zones
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {feedbackUpdatedAt && (
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                Updated {feedbackUpdatedAt.toLocaleTimeString()}
              </span>
            )}
            <button className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.74rem' }} onClick={onRefreshFeedback}>
              Refresh Comfort
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 12 }}>
          {comfortRows.map((row) => {
            const adjustment = row.autoAdjustment;
            const voteSuffix = adjustment?.adjustment === 'increase_temp' ? 'cold reports' : 'hot reports';
            const actionLabel = adjustment?.adjustment === 'increase_temp' ? 'raised temp 1°C' : 'lowered temp 1°C';

            return (
              <div key={row.zoneId} style={{
                border: '1px solid var(--border)',
                borderRadius: 12,
                padding: '12px 12px 10px',
                background: '#fff',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>{row.zoneName}</div>
                  <button
                    className="btn-outline"
                    onClick={() => openOverrideModal(row)}
                    style={{ padding: '4px 10px', fontSize: '0.68rem', borderRadius: 7 }}
                  >
                    Override AI
                  </button>
                </div>

                <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.86rem' }}>🥵 {row.too_hot}</span>
                  <span style={{ fontSize: '0.86rem' }}>😎 {row.just_right}</span>
                  <span style={{ fontSize: '0.86rem' }}>🥶 {row.too_cold}</span>
                </div>

                <div style={{ marginTop: 10, fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  Occupant Happiness: <strong style={{ color: 'var(--text-primary)' }}>{row.happiness}%</strong>
                  <span style={{ color: 'var(--text-muted)' }}> ({row.totalVotes} votes)</span>
                </div>

                {adjustment && (
                  <div style={{
                    marginTop: 10,
                    border: '1px solid #bfdbfe',
                    background: '#eff6ff',
                    borderRadius: 8,
                    padding: '8px 9px',
                    fontSize: '0.72rem',
                    color: '#1e3a8a',
                    fontWeight: 700,
                    lineHeight: 1.4,
                  }}>
                    🤖 AI Auto-Adjusted - {actionLabel} ({adjustment.votes} {voteSuffix})
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {comfortRows.length === 0 && (
          <div style={{
            border: '1px dashed var(--border)',
            borderRadius: 10,
            padding: '16px',
            marginTop: 8,
            color: 'var(--text-muted)',
            fontSize: '0.8rem',
            textAlign: 'center',
          }}>
            No comfort feedback in the last hour yet.
          </div>
        )}
      </div>

      {/* Override modal */}
      {overrideOpen && overrideZone && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(2, 6, 23, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          zIndex: 200,
        }}>
          <div className="card" style={{ width: '100%', maxWidth: 440, padding: 18 }}>
            <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)' }}>
              Override AI - {overrideZone.zoneName}
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
              Create a hard comfort rule for this zone.
            </div>

            <div style={{ marginTop: 14 }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>Minimum cooling setpoint (°C)</label>
              <input
                type="number"
                min={16}
                max={32}
                step={0.5}
                value={overrideSetpoint}
                onChange={(e) => setOverrideSetpoint(e.target.value)}
                style={{ width: '100%', borderRadius: 8, border: '1px solid var(--border)', padding: '10px 12px', fontSize: '0.9rem' }}
              />
            </div>

            <div style={{ marginTop: 12 }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>Reason</label>
              <select
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                style={{ width: '100%', borderRadius: 8, border: '1px solid var(--border)', padding: '10px 12px', fontSize: '0.9rem' }}
              >
                <option>Too Cold for Tenants</option>
                <option>Cost Too High</option>
                <option>VIP Meeting</option>
                <option>Other</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button className="btn-outline" onClick={() => setOverrideOpen(false)} style={{ padding: '8px 14px' }}>Cancel</button>
              <button className="btn-primary" disabled={savingOverride} onClick={submitOverride} style={{ padding: '8px 14px' }}>
                {savingOverride ? 'Saving...' : 'Save Override'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}