import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer } from 'recharts';

export default function AnomaliesPage({ anomalies, live }) {
  if (!anomalies) return null;

  const items = anomalies.anomalies || [];

  // Simulate consumption trend for visualization
  const trendData = Array.from({length:24}, (_,h) => ({
    time: `${String(h).padStart(2,'0')}:00`,
    // Deterministic, render-safe noise (avoid Math.random in render)
    actual: 40 + 25 * Math.sin(Math.PI*(h-6)/12) + (h===10?28:0) + (h===22?32:0) + ((Math.sin(h * 999) + 1) / 2) * 3,
    expected: 40 + 25 * Math.sin(Math.PI*(h-6)/12),
    upper: 45 + 25 * Math.sin(Math.PI*(h-6)/12) + 8,
    lower: Math.max(0, 35 + 25 * Math.sin(Math.PI*(h-6)/12) - 8),
  }));

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ margin: 0, fontSize: '1.7rem', fontWeight: 700, letterSpacing: '-0.03em' }}>
          Anomaly <span style={{ background:'linear-gradient(135deg,#ef4444,#f59e0b)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>Detection</span>
        </h1>
        <p style={{ margin:'6px 0 0', color:'var(--text-secondary)', fontSize:'0.875rem' }}>
          Z-score statistical analysis • 72-hour rolling window • Real-time alerts
        </p>
      </div>

      {/* Stats row */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:14, marginBottom:20 }}>
        {[
          { label:'Active Alerts', value: items.length, color:'var(--accent-red)', icon:'🚨' },
          { label:'Critical', value: items.filter(a=>a.severity==='critical').length, color:'var(--accent-red)', icon:'⛔' },
          { label:'Warnings', value: items.filter(a=>a.severity==='warning').length, color:'var(--accent-amber)', icon:'⚠️' },
          { label:'Zones Nominal', value: (live?.zones?.length||6) - new Set(items.map(a=>a.zone_id)).size, color:'var(--accent-green)', icon:'✅' },
        ].map((m,i) => (
          <div key={i} className="card" style={{ padding:'18px 20px' }}>
            <div style={{ fontSize:'0.68rem', color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:6 }}>{m.label}</div>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
              <span className="num" style={{ fontSize:'2rem', fontWeight:700, color:m.color }}>{m.value}</span>
              <span style={{ fontSize:'1.5rem' }}>{m.icon}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Chart + Alerts */}
      <div style={{ display:'grid', gridTemplateColumns:'1.5fr 1fr', gap:16, marginBottom:16 }}>
        {/* Consumption anomaly chart */}
        <div className="card" style={{ padding:'20px' }}>
          <div style={{ fontWeight:600, fontSize:'0.9rem', marginBottom:4 }}>Z1 Open Office — Consumption vs Expected Band</div>
          <div style={{ fontSize:'0.72rem', color:'var(--text-muted)', marginBottom:14 }}>Shaded band = ±2σ confidence interval</div>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={trendData} margin={{ top:5, right:5, bottom:0, left:-15 }}>
              <defs>
                <linearGradient id="bandGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00d4aa" stopOpacity={0.08}/>
                  <stop offset="95%" stopColor="#00d4aa" stopOpacity={0.02}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e2d3d" />
              <XAxis dataKey="time" tick={{ fill:'#475569', fontSize:9 }} tickLine={false} interval={4} />
              <YAxis tick={{ fill:'#475569', fontSize:10 }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ background:'var(--bg-card)', border:'1px solid var(--border)', borderRadius:10, fontSize:'0.78rem' }} />
              <ReferenceLine y={72.4} stroke="#ef4444" strokeDasharray="6 3" label={{ value:'Anomaly', fill:'#ef4444', fontSize:10 }} />
              <Line type="monotone" dataKey="upper" stroke="#1e2d3d" strokeWidth={1} dot={false} strokeDasharray="3 3" />
              <Line type="monotone" dataKey="lower" stroke="#1e2d3d" strokeWidth={1} dot={false} strokeDasharray="3 3" />
              <Line type="monotone" dataKey="expected" stroke="#00d4aa" strokeWidth={1.5} dot={false} strokeDasharray="5 3" opacity={0.6} />
              <Line type="monotone" dataKey="actual" stroke="#f59e0b" strokeWidth={2.5} dot={(props) => {
                if (props.payload.actual > props.payload.upper + 5) {
                  return <circle key={props.index} cx={props.cx} cy={props.cy} r={5} fill="#ef4444" stroke="#ef4444" />;
                }
                return null;
              }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Alert list */}
        <div className="card" style={{ padding:'20px', overflow:'hidden' }}>
          <div style={{ fontWeight:600, fontSize:'0.9rem', marginBottom:16 }}>Active Alerts</div>
          {items.length === 0 ? (
            <div style={{ textAlign:'center', padding:'40px 20px', color:'var(--text-muted)' }}>
              <div style={{ fontSize:'2rem', marginBottom:12 }}>✅</div>
              <div style={{ fontWeight:600 }}>All Zones Nominal</div>
              <div style={{ fontSize:'0.78rem', marginTop:4 }}>No anomalies detected in the last 72 hours</div>
            </div>
          ) : (
            <div style={{ display:'flex', flexDirection:'column', gap:10, maxHeight:350, overflowY:'auto' }}>
              {items.map((alert, i) => (
                <div key={i} style={{
                  padding:'12px 14px', borderRadius:12,
                  border:`1px solid ${alert.severity === 'critical' ? '#ef444430' : '#f59e0b30'}`,
                  background: alert.severity === 'critical' ? '#ef444408' : '#f59e0b08',
                }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:6 }}>
                    <div style={{ fontWeight:700, fontSize:'0.8rem', color:'var(--text-primary)' }}>{alert.zone_name}</div>
                    <span className={`badge ${alert.severity === 'critical' ? 'badge-red' : 'badge-amber'}`}>
                      {alert.severity === 'critical' ? '⛔ CRITICAL' : '⚠ WARNING'}
                    </span>
                  </div>
                  <div style={{ fontSize:'0.75rem', color:'var(--text-secondary)', marginBottom:8 }}>{alert.message}</div>
                  <div style={{ display:'flex', gap:16, fontSize:'0.68rem', color:'var(--text-muted)' }}>
                    <span>Z-score: <span className="num" style={{ color:alert.severity==='critical'?'var(--accent-red)':'var(--accent-amber)', fontWeight:700 }}>{alert.z_score}</span></span>
                    <span>Actual: <span className="num" style={{ color:'var(--text-secondary)', fontWeight:600 }}>{alert.value_kw} kW</span></span>
                    <span>Expected: <span className="num" style={{ color:'var(--text-secondary)' }}>{alert.expected_kw} kW</span></span>
                  </div>
                  <div style={{ marginTop:6, fontSize:'0.65rem', color:'var(--text-muted)' }}>
                    {new Date(alert.timestamp).toLocaleTimeString()} — {new Date(alert.timestamp).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Methodology card */}
      <div className="card" style={{ padding:'20px' }}>
        <div style={{ fontWeight:600, fontSize:'0.9rem', marginBottom:14 }}>Detection Methodology</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:16 }}>
          {[
            { title:'Z-Score Analysis', desc:'Statistical deviation from rolling 72-hour mean. Flags readings beyond ±2.5σ as warnings, ±3.5σ as critical.', icon:'📊' },
            { title:'Temporal Patterns', desc:'Each zone has time-of-day and day-of-week baseline models. Anomalies are detected relative to expected patterns, not absolute values.', icon:'🕐' },
            { title:'Cross-Zone Correlation', desc:'Simultaneous spikes across multiple zones indicate HVAC system fault. Isolated zone spikes suggest equipment malfunction or occupancy sensor error.', icon:'🔗' },
          ].map((m,i) => (
            <div key={i} style={{ padding:'14px 16px', borderRadius:12, background:'rgba(255,255,255,0.02)', border:'1px solid var(--border)' }}>
              <div style={{ fontSize:'1.5rem', marginBottom:8 }}>{m.icon}</div>
              <div style={{ fontWeight:600, fontSize:'0.82rem', marginBottom:6, color:'var(--text-primary)' }}>{m.title}</div>
              <div style={{ fontSize:'0.72rem', color:'var(--text-secondary)', lineHeight:1.6 }}>{m.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}