import { useState, useEffect } from 'react';
import { api } from '../utils/api';

const Z_COLORS = { Z1:'#2563eb',Z2:'#0891b2',Z3:'#dc2626',Z4:'#7c3aed',Z5:'#16a34a',Z6:'#d97706', Z7:'#0284c7', Z8:'#475569' };
const Z_ICONS  = { office:'🏢', seminar:'🎓', server:'💻', executive:'👔', cafeteria:'🍽️', reception:'🛎️', restroom:'🚾', parking:'🚗' };

export default function ZonesPage({ live }) {
  const [zones, setZones] = useState([]);

  useEffect(() => {
    api.getZones().then(z => {
      // Sort to ensure Z1-Z8 order
      setZones(z.sort((a,b) => a.zone_id.localeCompare(b.zone_id)));
    }).catch(e => console.error("Failed to load zones", e));
  }, []);

  return (
    <div>
      <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20 }}>
        <div>
          <h2 style={{ margin:0,fontSize:'1.3rem',fontWeight:700,color:'var(--text-primary)' }}>Building Zones</h2>
          <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:2 }}>Company HQ Configuration & Sensor Directory</div>
        </div>
        <div style={{ fontSize:'0.8rem',fontWeight:600,color:'var(--text-secondary)' }}>
          {zones.length} Registered Zones
        </div>
      </div>

      <div style={{ display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:16 }}>
        {zones.map(z => {
          // Find live stats if available
          const liveStat = live?.zones?.find(lz => lz.zone_id === z.zone_id);
          
          return (
            <div key={z.zone_id} className="card" style={{ padding:0,overflow:'hidden' }}>
              <div style={{ height:4,background:Z_COLORS[z.zone_id]||'#ccc' }} />
              <div style={{ padding:'16px 20px' }}>
                <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between' }}>
                  <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:12 }}>
                    <span style={{ fontSize:'1.4rem' }}>{Z_ICONS[z.zone_type]||'🏢'}</span>
                    <div>
                      <div style={{ fontWeight:700,fontSize:'0.9rem',color:'var(--text-primary)' }}>{z.name}</div>
                      <div style={{ fontSize:'0.65rem',color:'var(--text-muted)' }}>{z.zone_id} • Floor {z.floor} • {z.zone_type}</div>
                    </div>
                  </div>
                  <span className="badge badge-gray">{z.area_sqft} sqft</span>
                </div>
                
                <div style={{ background:'var(--bg-input)',padding:'12px 14px',borderRadius:8,marginBottom:12 }}>
                  <div style={{ display:'flex',justifyContent:'space-between',fontSize:'0.75rem',marginBottom:5 }}>
                    <span style={{ color:'var(--text-muted)' }}>Live Load:</span>
                    <strong className="num">{liveStat ? liveStat.current_kw?.toFixed(1) : '--'} kW</strong>
                  </div>
                  <div style={{ display:'flex',justifyContent:'space-between',fontSize:'0.75rem',marginBottom:5 }}>
                    <span style={{ color:'var(--text-muted)' }}>Current Temp:</span>
                    <strong className="num">{liveStat ? liveStat.current_temp?.toFixed(1) : '--'} °C</strong>
                  </div>
                  <div style={{ display:'flex',justifyContent:'space-between',fontSize:'0.75rem' }}>
                    <span style={{ color:'var(--text-muted)' }}>Occupancy:</span>
                    <strong className="num" style={{ color:liveStat?.occupancy_pct>50?'var(--accent-amber)':'' }}>
                      {liveStat ? liveStat.occupancy_pct : 0}% 
                      ({Math.round(((liveStat?.occupancy_pct||0)/100)*z.max_occupancy)}/{z.max_occupancy})
                    </strong>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize:'0.65rem',color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:4 }}>Assigned Sensors</div>
                  <div style={{ display:'flex',gap:6,flexWrap:'wrap' }}>
                    {z.sensors?.map((s,i) => (
                      <span key={i} style={{ fontSize:'0.6rem',fontFamily:'JetBrains Mono',background:'var(--blue-50)',color:'var(--blue-600)',padding:'2px 6px',borderRadius:4,border:'1px solid var(--blue-100)' }}>
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
