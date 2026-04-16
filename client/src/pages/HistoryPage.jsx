import { useState, useEffect, useCallback } from 'react';
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { api } from '../utils/api.js';

const ZONE_COLORS = { Z1:'#00d4aa',Z2:'#3b82f6',Z3:'#f59e0b',Z4:'#a78bfa',Z5:'#34d399',Z6:'#fb923c' };

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:'var(--bg-card)',border:'1px solid var(--border)',borderRadius:10,padding:'10px 14px',fontSize:'0.78rem' }}>
      <div style={{ color:'var(--text-muted)',marginBottom:6 }}>{label}</div>
      {payload.map((p,i) => (
        <div key={i} style={{ color:p.color,fontFamily:'JetBrains Mono',fontWeight:500 }}>
          {p.name}: {typeof p.value==='number'?p.value.toFixed(1):p.value}
        </div>
      ))}
    </div>
  );
};

export default function HistoryPage({ dataSource }) {
  const [dbStats, setDbStats]            = useState(null);
  const [kpiHistory, setKpiHistory]      = useState([]);
  const [anomalyHistory, setAnomalyHistory] = useState([]);
  const [scheduleHistory, setScheduleHistory] = useState([]);
  const [dbHistory, setDbHistory]        = useState([]);
  const [loading, setLoading]            = useState(true);
  const [activeTab, setActiveTab]        = useState('kpis'); // 'kpis' | 'anomalies' | 'schedules' | 'readings'
  const [days, setDays]                  = useState(7);

  const loadAll = useCallback(async () => {
    setLoading(true);

    const [stats, kpis, anomalies, schedules, readings] = await Promise.allSettled([
      api.getDbStats(),
      api.getKpiHistory(days),
      api.getAnomalyHistory(days),
      api.getScheduleHistory(20),
      api.getDbHistory(168),
    ]);

    if (stats.status      === 'fulfilled') setDbStats(stats.value);
    if (kpis.status       === 'fulfilled') setKpiHistory(kpis.value.snapshots || []);
    if (anomalies.status  === 'fulfilled') setAnomalyHistory(anomalies.value.anomalies || []);
    if (schedules.status  === 'fulfilled') setScheduleHistory(schedules.value.schedules || []);
    if (readings.status   === 'fulfilled') setDbHistory(readings.value.records || []);

    setLoading(false);
  }, [days]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAll();
  }, [loadAll]);

  // Build KPI trend chart data
  const kpiChartData = kpiHistory.slice(-48).map(k => ({
    time:     new Date(k.timestamp).toLocaleString('en-IN',{month:'short',day:'numeric',hour:'numeric',hour12:true}),
    Savings:  k.savings_pct,
    MAPE:     k.mape,
    Score:    k.efficiency_score,
    'kWh/24h': k.total_kwh_24h,
  }));

  // Build live readings trend
  const readingsChart = dbHistory.slice(-48).map(r => ({
    time:     new Date(r.timestamp).toLocaleString('en-IN',{hour:'numeric',hour12:true,month:'short',day:'numeric'}),
    'Total kW': r.total_kw,
    'Outdoor °C': r.outdoor_temp_c,
  }));

  // Anomaly severity breakdown
  const criticalCount = anomalyHistory.filter(a => a.severity === 'critical').length;
  const warningCount  = anomalyHistory.filter(a => a.severity === 'warning').length;
  const ifCount       = anomalyHistory.filter(a => a.detection_method?.includes('isolation_forest')).length;

  const tabs = [
    { id:'kpis',      label:'KPI Trends',     icon:'📊' },
    { id:'anomalies', label:`Anomaly History`, icon:'🚨' },
    { id:'schedules', label:'Saved Schedules', icon:'📅' },
    { id:'readings',  label:'Energy Readings', icon:'⚡' },
  ];

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom:28 }}>
        <h1 style={{ margin:0,fontSize:'1.7rem',fontWeight:700,letterSpacing:'-0.03em' }}>
          History &{' '}
          <span style={{ background:'linear-gradient(135deg,#a78bfa,#3b82f6)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent' }}>
            Atlas Storage
          </span>
        </h1>
        <p style={{ margin:'6px 0 0',color:'var(--text-secondary)',fontSize:'0.875rem' }}>
          Persistent data from MongoDB Atlas — builds over time as the system runs
          {dataSource==='live' && <span style={{ color:'var(--accent-green)',marginLeft:8 }}>• Live Data</span>}
          {dataSource==='demo' && <span style={{ color:'#f59e0b',marginLeft:8 }}>• Demo Mode — Start backend + DB to populate</span>}
        </p>
      </div>

      {/* DB Stats cards */}
      <div style={{ display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:12,marginBottom:20 }}>
        {[
          { label:'DB Status',       value: dbStats?.connected ? 'Connected' : 'Offline', color: dbStats?.connected ? 'var(--accent-green)' : 'var(--accent-red)', icon:'🗄️' },
          { label:'Schedules Saved', value: dbStats?.scheduleCount ?? '—', color:'#a78bfa', icon:'📅' },
          { label:'Anomalies Stored',value: dbStats?.anomalyCount  ?? '—', color:'var(--accent-amber)', icon:'🚨' },
          { label:'Energy Readings', value: dbStats?.readingCount  ?? '—', color:'var(--accent-green)', icon:'⚡' },
          { label:'KPI Snapshots',   value: dbStats?.kpiCount      ?? '—', color:'#3b82f6', icon:'📊' },
        ].map((m,i) => (
          <div key={i} className="card" style={{ padding:'16px 18px' }}>
            <div style={{ fontSize:'0.65rem',color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:'0.08em',marginBottom:6 }}>{m.label}</div>
            <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between' }}>
              <span className="num" style={{ fontSize:'1.4rem',fontWeight:800,color:m.color }}>{m.value}</span>
              <span style={{ fontSize:'1.3rem' }}>{m.icon}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Day filter + tab toggle */}
      <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16,flexWrap:'wrap',gap:10 }}>
        <div style={{ display:'flex',gap:6 }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
              padding:'7px 14px',borderRadius:8,border:'1px solid',fontFamily:'Space Grotesk',
              borderColor: activeTab===t.id ? 'var(--accent-green)':'var(--border)',
              background:  activeTab===t.id ? 'var(--accent-green-dim)':'transparent',
              color:        activeTab===t.id ? 'var(--accent-green)':'var(--text-secondary)',
              fontSize:'0.8rem',fontWeight:600,cursor:'pointer',transition:'all 0.15s',
            }}>{t.icon} {t.label}</button>
          ))}
        </div>
        <div style={{ display:'flex',gap:6,alignItems:'center' }}>
          <span style={{ fontSize:'0.75rem',color:'var(--text-muted)' }}>Range:</span>
          {[1,3,7,14].map(d => (
            <button key={d} onClick={() => setDays(d)} style={{
              padding:'5px 12px',borderRadius:6,border:'1px solid',fontFamily:'Space Grotesk',
              borderColor: days===d?'var(--accent-green)':'var(--border)',
              background:  days===d?'var(--accent-green-dim)':'transparent',
              color:        days===d?'var(--accent-green)':'var(--text-secondary)',
              fontSize:'0.75rem',fontWeight:600,cursor:'pointer',
            }}>{d}d</button>
          ))}
        </div>
      </div>

      {loading ? (
        <div style={{ display:'flex',alignItems:'center',justifyContent:'center',height:300,flexDirection:'column',gap:12 }}>
          <div style={{ width:40,height:40,border:'3px solid var(--border)',borderTop:'3px solid var(--accent-green)',borderRadius:'50%',animation:'spin 1s linear infinite' }}/>
          <div style={{ color:'var(--text-secondary)',fontSize:'0.85rem' }}>
            {dbStats?.connected ? 'Loading from Atlas…' : 'Checking Atlas connection…'}
          </div>
          <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
        </div>
      ) : (
        <>
          {/* ── KPI Trends ──────────────────────────────────── */}
          {activeTab === 'kpis' && (
            <div style={{ display:'flex',flexDirection:'column',gap:16 }}>
              {kpiChartData.length === 0 ? (
                <EmptyState msg="No KPI snapshots in Atlas yet — they are saved every hour automatically." />
              ) : (
                <>
                  <div className="card" style={{ padding:20 }}>
                    <div style={{ fontWeight:600,fontSize:'0.9rem',marginBottom:4 }}>Savings % & Efficiency Score — Last {days} Days</div>
                    <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginBottom:14 }}>Stored hourly in MongoDB Atlas</div>
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={kpiChartData} margin={{ top:5,right:5,bottom:0,left:-15 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e2d3d" />
                        <XAxis dataKey="time" tick={{ fill:'#475569',fontSize:9 }} tickLine={false} interval={Math.max(1,Math.floor(kpiChartData.length/8))} />
                        <YAxis tick={{ fill:'#475569',fontSize:10 }} tickLine={false} axisLine={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Line type="monotone" dataKey="Savings"  stroke="#00d4aa" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="Score"    stroke="#a78bfa" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="MAPE"     stroke="#f59e0b" strokeWidth={1.5} dot={false} strokeDasharray="4 2" />
                        <Legend wrapperStyle={{ fontSize:'0.75rem',color:'var(--text-muted)',paddingTop:8 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="card" style={{ padding:20 }}>
                    <div style={{ fontWeight:600,fontSize:'0.9rem',marginBottom:14 }}>Total kWh / 24h — Trend</div>
                    <ResponsiveContainer width="100%" height={180}>
                      <AreaChart data={kpiChartData}>
                        <defs>
                          <linearGradient id="kwhGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%"  stopColor="#3b82f6" stopOpacity={0.2} />
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e2d3d" />
                        <XAxis dataKey="time" tick={{ fill:'#475569',fontSize:9 }} tickLine={false} interval={Math.max(1,Math.floor(kpiChartData.length/8))} />
                        <YAxis tick={{ fill:'#475569',fontSize:10 }} tickLine={false} axisLine={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Area type="monotone" dataKey="kWh/24h" stroke="#3b82f6" strokeWidth={2} fill="url(#kwhGrad)" dot={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── Anomaly History ──────────────────────────────── */}
          {activeTab === 'anomalies' && (
            <div style={{ display:'flex',flexDirection:'column',gap:16 }}>
              {/* Summary stats */}
              <div style={{ display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12 }}>
                {[
                  { label:'Total (DB)',         value:anomalyHistory.length,  color:'var(--text-primary)',  icon:'📋' },
                  { label:'Critical',           value:criticalCount,          color:'var(--accent-red)',    icon:'⛔' },
                  { label:'Warnings',           value:warningCount,           color:'var(--accent-amber)',  icon:'⚠️' },
                  { label:'Isolation Forest',   value:ifCount,                color:'#a78bfa',              icon:'🤖' },
                ].map((m,i) => (
                  <div key={i} className="card" style={{ padding:'14px 18px' }}>
                    <div style={{ fontSize:'0.65rem',color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:'0.08em',marginBottom:4 }}>{m.label}</div>
                    <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center' }}>
                      <span className="num" style={{ fontSize:'1.6rem',fontWeight:800,color:m.color }}>{m.value}</span>
                      <span style={{ fontSize:'1.2rem' }}>{m.icon}</span>
                    </div>
                  </div>
                ))}
              </div>

              {anomalyHistory.length === 0 ? (
                <EmptyState msg="No anomalies stored in Atlas yet — they are detected every 5 minutes and saved automatically." />
              ) : (
                <div className="card" style={{ padding:20 }}>
                  <div style={{ fontWeight:600,fontSize:'0.9rem',marginBottom:14 }}>Stored Anomalies — Last {days} Days ({anomalyHistory.length} records)</div>
                  <div style={{ overflowX:'auto' }}>
                    <table style={{ width:'100%',borderCollapse:'collapse',fontSize:'0.78rem' }}>
                      <thead>
                        <tr>
                          {['Time','Zone','kW','Expected','Z-Score','IF Score','Method','Severity'].map(h => (
                            <th key={h} style={{ textAlign:'left',padding:'8px 12px',color:'var(--text-muted)',fontWeight:600,fontSize:'0.65rem',textTransform:'uppercase',letterSpacing:'0.06em',borderBottom:'1px solid var(--border)' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {anomalyHistory.map((a,i) => (
                          <tr key={a._id||i} style={{ borderBottom:'1px solid var(--border)',background:i%2===0?'rgba(255,255,255,0.01)':'transparent' }}>
                            <td style={{ padding:'9px 12px',color:'var(--text-muted)',fontSize:'0.72rem',whiteSpace:'nowrap',fontFamily:'JetBrains Mono' }}>{new Date(a.timestamp).toLocaleString('en-IN',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true})}</td>
                            <td style={{ padding:'9px 12px',fontWeight:600 }}>{a.zone_name}</td>
                            <td style={{ padding:'9px 12px' }}><span className="num" style={{ color:'var(--accent-amber)',fontWeight:700 }}>{a.value_kw}</span></td>
                            <td style={{ padding:'9px 12px' }}><span className="num" style={{ color:'var(--text-muted)' }}>{a.expected_kw}</span></td>
                            <td style={{ padding:'9px 12px' }}><span className="num" style={{ color:Math.abs(a.z_score)>3.5?'var(--accent-red)':'var(--accent-amber)',fontWeight:700 }}>{a.z_score}</span></td>
                            <td style={{ padding:'9px 12px' }}><span className="num" style={{ color:'#a78bfa' }}>{a.isolation_score?.toFixed(3) ?? '—'}</span></td>
                            <td style={{ padding:'9px 12px' }}>
                              <span className={`badge ${a.detection_method==='combined'?'badge-blue':a.detection_method==='isolation_forest'?'badge-amber':'badge-green'}`}>
                                {a.detection_method==='combined'?'Combined':a.detection_method==='isolation_forest'?'IF':'Z-Score'}
                              </span>
                            </td>
                            <td style={{ padding:'9px 12px' }}>
                              <span className={`badge ${a.severity==='critical'?'badge-red':'badge-amber'}`}>
                                {a.severity==='critical'?'CRIT':'WARN'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Saved Schedules ──────────────────────────────── */}
          {activeTab === 'schedules' && (
            <div>
              {scheduleHistory.length === 0 ? (
                <EmptyState msg="No schedules saved to Atlas yet — click 'Re-run Optimization' on the Schedule page to generate and save one." />
              ) : (
                <div style={{ display:'flex',flexDirection:'column',gap:10 }}>
                  {scheduleHistory.map((s,i) => (
                    <div key={s._id||i} className="card" style={{ padding:'16px 20px' }}>
                      <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:10 }}>
                        <div>
                          <div style={{ fontWeight:700,fontSize:'0.9rem',color:'var(--text-primary)',marginBottom:4 }}>
                            {new Date(s.generated_at).toLocaleString('en-IN',{ weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true })}
                          </div>
                          <div style={{ fontSize:'0.72rem',color:'var(--text-muted)' }}>
                            {s.building_id} •{' '}
                            <span style={{ color: s.weather_source==='openweathermap' ? 'var(--accent-green)' : '#475569' }}>
                              {s.weather_source==='openweathermap' ? 'Real weather' : 'Simulated weather'}
                            </span>
                          </div>
                        </div>
                        <div style={{ display:'flex',gap:16,flexWrap:'wrap' }}>
                          {s.summary && [
                            { label:'Saved',     value:`${s.summary.pct_saved}%`,                       color:'var(--accent-green)' },
                            { label:'kWh saved', value:`${s.summary.kwh_saved} kWh`,                    color:'var(--text-secondary)' },
                            { label:'Cost saved',value:`Rs${s.summary.cost_saved_inr?.toLocaleString?.()??s.summary.cost_saved_inr}`, color:'var(--accent-amber)' },
                            { label:'MAPE',      value:`${s.summary.mape_pct}%`,                        color:s.summary.mape_pct<8?'var(--accent-green)':'var(--accent-amber)' },
                            { label:'Latency',   value:`${s.latency_ms}ms`,                              color:'#475569' },
                          ].map((m,j) => (
                            <div key={j}>
                              <div style={{ fontSize:'0.6rem',color:'var(--text-muted)',textTransform:'uppercase',marginBottom:2 }}>{m.label}</div>
                              <div className="num" style={{ fontSize:'0.9rem',fontWeight:700,color:m.color }}>{m.value}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Energy Readings ──────────────────────────────── */}
          {activeTab === 'readings' && (
            <div style={{ display:'flex',flexDirection:'column',gap:16 }}>
              {dbHistory.length === 0 ? (
                <EmptyState msg="No readings stored in Atlas yet — energy readings are saved every 5 minutes automatically when the building data is active." />
              ) : (
                <>
                  <div className="card" style={{ padding:20 }}>
                    <div style={{ fontWeight:600,fontSize:'0.9rem',marginBottom:4 }}>Total Building Load — Stored Readings ({dbHistory.length} records)</div>
                    <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginBottom:14 }}>Saved from live sensor data every 5 minutes</div>
                    <ResponsiveContainer width="100%" height={220}>
                      <AreaChart data={readingsChart}>
                        <defs>
                          <linearGradient id="loadGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%"  stopColor="#00d4aa" stopOpacity={0.2}/>
                            <stop offset="95%" stopColor="#00d4aa" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e2d3d" />
                        <XAxis dataKey="time" tick={{ fill:'#475569',fontSize:9 }} tickLine={false} interval={Math.max(1,Math.floor(readingsChart.length/10))} />
                        <YAxis tick={{ fill:'#475569',fontSize:10 }} tickLine={false} axisLine={false} />
                        <Tooltip content={<CustomTooltip />} />
                        <Area type="monotone" dataKey="Total kW"    stroke="#00d4aa" strokeWidth={2} fill="url(#loadGrad)" dot={false} />
                        <Line type="monotone" dataKey="Outdoor °C"  stroke="#f59e0b" strokeWidth={1.5} dot={false} />
                        <Legend wrapperStyle={{ fontSize:'0.75rem',color:'var(--text-muted)',paddingTop:8 }} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ fontSize:'0.75rem',color:'var(--text-muted)',textAlign:'center' }}>
                    Showing last {dbHistory.length} stored readings from MongoDB Atlas • 7-day auto-expiry TTL
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function EmptyState({ msg }) {
  return (
    <div className="card" style={{ padding:'50px 30px',textAlign:'center' }}>
      <div style={{ fontSize:'2.5rem',marginBottom:14 }}>🗄️</div>
      <div style={{ fontWeight:700,fontSize:'1rem',color:'var(--text-primary)',marginBottom:8 }}>No Data in Atlas Yet</div>
      <div style={{ fontSize:'0.82rem',color:'var(--text-secondary)',maxWidth:460,margin:'0 auto',lineHeight:1.6 }}>{msg}</div>
    </div>
  );
}
