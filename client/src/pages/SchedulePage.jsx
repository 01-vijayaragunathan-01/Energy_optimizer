import { useState } from 'react';

const ZONES    = ['Z1','Z2','Z3','Z4','Z5','Z6','Z7','Z8'];
const Z_NAMES  = { Z1:'Open Office',Z2:'Seminar Hall',Z3:'Server Room',Z4:'Executive Cabin',Z5:'Cafeteria',Z6:'Reception', Z7:'Restrooms', Z8:'Parking' };
const Z_COLORS = { Z1:'#2563eb',Z2:'#0891b2',Z3:'#dc2626',Z4:'#7c3aed',Z5:'#16a34a',Z6:'#d97706', Z7:'#0284c7', Z8:'#475569' };

export default function SchedulePage({ schedule, onReoptimize, optimizing }) {
  const [view, setView]   = useState('setpoint'); // setpoint | lighting | occupancy
  const [hoveredCell, setHoveredCell] = useState(null);

  if (!schedule?.schedule) return null;
  const { schedule: hs, summary, ai_insights, key_decisions } = schedule;

  const decisions = Array.isArray(key_decisions) ? key_decisions : [];

  const decisionMeta = (type) => {
    switch (type) {
      case 'pre_cooling':
        return { icon: '❄️', label: 'Pre-cooling', color: 'var(--blue-400)' };
      case 'setback':
        return { icon: '🌙', label: 'Setback', color: 'var(--text-muted)' };
      case 'daylight_harvest':
        return { icon: '☀️', label: 'Daylight harvest', color: 'var(--accent-amber)' };
      case 'cafeteria_pre_cool':
        return { icon: '🍽️', label: 'Cafeteria pre-cool', color: 'var(--accent-green)' };
      default:
        return { icon: '🧩', label: type || 'decision', color: 'var(--text-muted)' };
    }
  };

  const explainDecision = (d) => {
    const hour = Number.isFinite(d?.hour) ? d.hour : null;
    const hourLabel = hour === null ? '—' : `${String(hour).padStart(2, '0')}:00`;
    const zone = d?.zone || 'Unknown zone';

    if (d?.type === 'pre_cooling') {
      const sp = d?.setpoint ?? '—';
      const solar = d?.solar_forecast ?? '—';
      return `${zone} was pre-cooled to ${sp}°C at ${hourLabel} to absorb thermal load before peak solar/occupancy (solar forecast ${solar} W/m²).`;
    }
    if (d?.type === 'setback') {
      const sp = d?.setpoint ?? '—';
      const occ = d?.occupancy ?? '—';
      return `${zone} relaxed to ${sp}°C at ${hourLabel} due to low occupancy (${occ}%).`;
    }
    if (d?.type === 'daylight_harvest') {
      const light = d?.light_pct ?? '—';
      const solar = d?.solar ?? '—';
      return `${zone} reduced lighting to ${light}% at ${hourLabel} using daylight harvesting (solar ${solar} W/m²).`;
    }
    if (d?.type === 'cafeteria_pre_cool') {
      const sp = d?.setpoint ?? '—';
      return `${zone} was pre-cooled to ${sp}°C at ${hourLabel} ahead of the lunch rush.`;
    }

    return `${zone} decision at ${hourLabel} (${d?.type || 'unknown'}).`;
  };

  const getValue = (zone, view) => {
    if (view === 'setpoint')   return zone.hvac_setpoint_c;
    if (view === 'lighting')   return zone.lighting_pct;
    if (view === 'occupancy')  return zone.occupancy_pct;
    return 0;
  };

  const cellBg = (val, view) => {
    if (view === 'setpoint') {
      const t = (val - 20) / 10;
      const r = Math.round(59 + 197*t), g = Math.round(130 - 98*t), b = Math.round(246 - 202*t);
      return `rgb(${r},${g},${b})`;
    }
    if (view === 'lighting') {
      const t = val / 100;
      return `rgba(234,179,8,${0.15 + t*0.75})`;
    }
    const t = val / 100;
    return `rgba(37,99,235,${0.1 + t*0.8})`;
  };

  return (
    <div>
      {/* Action bar */}
      <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20,flexWrap:'wrap',gap:12 }}>
        <div>
          <div style={{ fontWeight:700,fontSize:'0.95rem',color:'var(--text-primary)' }}>
            Generated: {new Date(schedule.generated_at).toLocaleString('en-IN',{ dateStyle:'medium', timeStyle:'short' })}
            {schedule.latency_ms && <span className="badge badge-green" style={{ marginLeft: 10 }}>⏱ Latency: {schedule.latency_ms}ms</span>}
          </div>
          <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:6 }}>
            {schedule.weather_source==='openweathermap' ? '🌐 Real weather • ' : '〰 Simulated weather • '}
            {summary?.pct_saved}% reduction • MAPE {summary?.mape_pct}%
          </div>
        </div>
        <button className="btn-primary" onClick={onReoptimize} disabled={optimizing} style={{ display:'flex',alignItems:'center',gap:8 }}>
          {optimizing ? (
            <><span style={{ width:14,height:14, border:'2px solid rgba(255,255,255,0.4)',borderTop:'2px solid #fff',borderRadius:'50%',display:'inline-block',animation:'spin 0.7s linear infinite' }}/> Optimizing…</>
          ) : '⚡ Re-run AI Optimization'}
        </button>
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>

      {/* Summary cards */}
      <div style={{ display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:12,marginBottom:20 }}>
        {[
          { label:'Optimized kWh',  value:`${summary?.total_optimized_kwh??'—'}` , unit:'kWh', color:'var(--accent-primary)' },
          { label:'Baseline kWh',   value:`${summary?.total_baseline_kwh??'—'}`,   unit:'kWh', color:'var(--text-muted)' },
          { label:'Energy Saved',   value:`${summary?.kwh_saved??'—'}`,             unit:'kWh', color:'var(--accent-green)' },
          { label:'Cost Saved',     value:`₹${summary?.cost_saved_inr?.toLocaleString()??'—'}`,unit:'',color:'var(--accent-amber)' },
          { label:'CO₂ Avoided',    value:`${summary?.co2_saved_kg??'—'}`,          unit:'kg',  color:'#16a34a' },
        ].map((m,i) => (
          <div key={i} className="card" style={{ padding:'14px 16px' }}>
            <div className="section-title" style={{ marginBottom:6 }}>{m.label}</div>
            <span className="num" style={{ fontSize:'1.3rem',fontWeight:800,color:m.color }}>{m.value}</span>
            {m.unit && <span style={{ fontSize:'0.78rem',color:'var(--text-muted)',marginLeft:3 }}>{m.unit}</span>}
          </div>
        ))}
      </div>

      {/* View toggle */}
      <div style={{ display:'flex',gap:8,marginBottom:14,alignItems:'center',flexWrap:'wrap' }}>
        <span className="section-title">Heatmap View:</span>
        {[
          { id:'setpoint',  label:'HVAC Setpoint °C' },
          { id:'lighting',  label:'Lighting %' },
          { id:'occupancy', label:'Occupancy %' },
        ].map(v => (
          <button key={v.id} onClick={() => setView(v.id)} style={{
            padding:'6px 14px',borderRadius:7,border:'1.5px solid', fontFamily:'Inter,sans-serif',
            borderColor: view===v.id ? 'var(--accent-primary)':'var(--border)',
            background:  view===v.id ? 'var(--blue-50)':'#fff',
            color:        view===v.id ? 'var(--accent-primary)':'var(--text-secondary)',
            fontSize:'0.8rem',fontWeight:600,cursor:'pointer',transition:'all 0.15s',
          }}>{v.label}</button>
        ))}
      </div>

      {/* Heatmap */}
      <div className="card" style={{ padding:16,marginBottom:20,overflowX:'auto' }}>
        <div style={{ minWidth:900 }}>
          <div style={{ display:'grid',gridTemplateColumns:`60px repeat(24,1fr)`,gap:3 }}>
            <div/>
            {hs.map(h => (
              <div key={h.hour} style={{ textAlign:'center',fontSize:'0.6rem',color:'var(--text-muted)',fontWeight:600,paddingBottom:4 }}>
                {h.hour % 3 === 0 ? h.time_label : ''}
              </div>
            ))}
            {ZONES.map(zid => (
              <>
                <div key={`lbl-${zid}`} style={{ display:'flex',alignItems:'center',gap:6,paddingRight:8 }}>
                  <div style={{ width:8,height:8,borderRadius:'50%',background:Z_COLORS[zid],flexShrink:0 }}/>
                  <span style={{ fontSize:'0.68rem',fontWeight:600,color:'var(--text-secondary)',whiteSpace:'nowrap' }}>{Z_NAMES[zid]}</span>
                </div>
                {hs.map(h => {
                  const zd  = h.zones.find(z => z.zone_id===zid);
                  const val = zd ? getValue(zd, view) : 0;
                  const key = `${zid}-${h.hour}`;
                  return (
                    <div key={key}
                      className="heat-cell"
                      onMouseEnter={() => setHoveredCell({ zid, hour:h.hour, zd, val })}
                      onMouseLeave={() => setHoveredCell(null)}
                      style={{
                        height:32,borderRadius:4,
                        background: cellBg(val, view),
                        position:'relative',
                        outline: hoveredCell?.zid===zid&&hoveredCell?.hour===h.hour ? '2px solid var(--accent-primary)':'none',
                      }}
                    />
                  );
                })}
              </>
            ))}
          </div>

          {/* Tooltip */}
          {hoveredCell && (
            <div style={{ marginTop:12,padding:'10px 16px',borderRadius:8,background:'var(--blue-50)',border:'1px solid var(--blue-100)',display:'flex',gap:24,flexWrap:'wrap',fontSize:'0.8rem' }}>
              <span><b>{hoveredCell.zid}</b> {Z_NAMES[hoveredCell.zid]}</span>
              <span>🕐 {String(hoveredCell.hour).padStart(2,'0')}:00</span>
              {hoveredCell.zd && <>
                <span>🌡 {hoveredCell.zd.hvac_setpoint_c}°C</span>
                <span>💡 {hoveredCell.zd.lighting_pct}%</span>
                <span>👤 {hoveredCell.zd.occupancy_pct}%</span>
                <span>⚡ <b>{hoveredCell.zd.optimized_kw} kW</b> (Base: {hoveredCell.zd.baseline_kw})</span>
                <span>☀ {hoveredCell.zd.solar_w_m2} W/m²</span>
              </>}
            </div>
          )}

          {/* Legend */}
          <div style={{ display:'flex',gap:16,marginTop:12,fontSize:'0.68rem',color:'var(--text-muted)',flexWrap:'wrap' }}>
            {view==='setpoint' && ['20°C','22°C','24°C','26°C','28°C+'].map((v,i)=>(
              <span key={i} style={{ display:'flex',alignItems:'center',gap:5 }}>
                <span style={{ width:16,height:10,borderRadius:2,background:cellBg(20+i*2,'setpoint'),display:'inline-block' }}/>
                {v}
              </span>
            ))}
            {view==='lighting' && ['0%','25%','50%','75%','100%'].map((v,i)=>(
              <span key={i} style={{ display:'flex',alignItems:'center',gap:5 }}>
                <span style={{ width:16,height:10,borderRadius:2,background:cellBg(i*25,'lighting'),display:'inline-block' }}/>
                {v}
              </span>
            ))}
            {view==='occupancy' && ['0%','25%','50%','75%','100%'].map((v,i)=>(
              <span key={i} style={{ display:'flex',alignItems:'center',gap:5 }}>
                <span style={{ width:16,height:10,borderRadius:2,background:cellBg(i*25,'occupancy'),display:'inline-block' }}/>
                {v}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Optimization Explainer */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontWeight:700,fontSize:'0.95rem',marginBottom:12,color:'var(--text-primary)' }}>🔎 Optimization Explainer</div>

        {decisions.length === 0 ? (
          <div className="card" style={{ padding:'14px 16px' }}>
            <div style={{ fontSize:'0.85rem',color:'var(--text-muted)' }}>
              No key optimization decisions were flagged for this schedule.
            </div>
          </div>
        ) : (
          <div style={{ display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:12 }}>
            {decisions.map((d, i) => {
              const meta = decisionMeta(d?.type);
              const hourLabel = Number.isFinite(d?.hour) ? `${String(d.hour).padStart(2, '0')}:00` : '—';
              return (
                <div key={`${d?.type || 'decision'}-${d?.hour ?? 'x'}-${i}`} className="card" style={{ padding:'16px 18px',borderLeft:`3px solid ${meta.color}` }}>
                  <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,marginBottom:6 }}>
                    <div style={{ fontWeight:700,fontSize:'0.85rem',color:'var(--text-primary)' }}>
                      {meta.icon} {meta.label}
                    </div>
                    <div style={{ fontSize:'0.68rem',color:'var(--text-muted)',fontFamily:'JetBrains Mono' }}>
                      {hourLabel}
                    </div>
                  </div>

                  <div style={{ fontSize:'0.77rem',color:'var(--text-secondary)',lineHeight:1.6,marginBottom:10 }}>
                    {explainDecision(d)}
                  </div>

                  <div style={{ display:'flex',gap:8,flexWrap:'wrap' }}>
                    {d?.zone && <span className="badge badge-blue">{d.zone}</span>}
                    {d?.zone_type && <span className="badge badge-gray">{d.zone_type}</span>}
                    {typeof d?.setpoint !== 'undefined' && <span className="badge badge-green">{d.setpoint}°C</span>}
                    {typeof d?.light_pct !== 'undefined' && <span className="badge badge-amber">{d.light_pct}% light</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* AI Insights */}
      {ai_insights?.length > 0 && (
        <div>
          <div style={{ fontWeight:700,fontSize:'0.95rem',marginBottom:12,color:'var(--text-primary)' }}>🧠 AI Decision Rationale</div>
          <div style={{ display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:12 }}>
            {ai_insights.map((ins,i) => (
              <div key={i} className="card" style={{ padding:'16px 18px',borderLeft:'3px solid var(--blue-400)' }}>
                <div style={{ fontWeight:700,fontSize:'0.85rem',color:'var(--text-primary)',marginBottom:6 }}>{ins.title}</div>
                <div style={{ fontSize:'0.77rem',color:'var(--text-secondary)',lineHeight:1.6,marginBottom:8 }}>{ins.description}</div>
                <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center' }}>
                  <span style={{ fontSize:'0.7rem',fontWeight:700,color:'var(--accent-green)',background:'var(--accent-green-bg)',padding:'2px 9px',borderRadius:99 }}>{ins.impact}</span>
                  <span style={{ fontSize:'0.68rem',color:'var(--text-muted)',fontFamily:'JetBrains Mono' }}>{ins.confidence}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}