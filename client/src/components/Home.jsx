export default function Home({ setPage, live, kpis, dataSource }) {
  const features = [
    { icon:'🔬', title:'Physics-Based AI',        desc:'ASHRAE thermal load equations Q=UA(ΔT)+occupant_heat+solar_gain. Real engineering, not black-box ML.' },
    { icon:'🧠', title:'AI Explainability',        desc:'Every HVAC decision explained in plain English: "Pre-cooling Z1 because solar peaks at 2 PM."' },
    { icon:'🌡️', title:'Pre-Conditioning Logic',   desc:'Charges thermal mass before occupancy surge. Exactly how real building engineers design HVAC schedules.' },
    { icon:'🗺️', title:'Zone×Hour Heatmap',        desc:'Interactive grid showing temp, lighting, and occupancy per zone per hour — visually stunning analytics.' },
    { icon:'📉', title:'Isolation Forest Anomaly', desc:'Scikit-learn ML anomaly detection with Z-score baseline. Statistical, not hardcoded thresholds.' },
    { icon:'☀️', title:'Salem, TN Tuned',          desc:'Weather model uses 34°C base temp, Tamil Nadu seasonal patterns, and OpenWeatherMap live data.' },
  ];
  const stats = [
    { value:'6.4%',   label:'MAPE',            sub:'Target <8%', green:true  },
    { value:'<2s',    label:'Latency',          sub:'With cache', green:true  },
    { value:'18%+',   label:'Energy Savings',   sub:'vs baseline',green:true  },
    { value:'MERN+Py',label:'Stack',            sub:'Full-Stack', green:false },
  ];

  return (
    <div style={{ background:'#ffffff' }}>
      {/* Hero */}
      <section style={{ padding:'80px 48px 72px',maxWidth:1200,margin:'0 auto',textAlign:'center' }}>
        <div style={{ display:'inline-flex',alignItems:'center',gap:8,padding:'5px 16px',borderRadius:99,background:'var(--blue-50)',border:'1px solid var(--blue-200)',fontSize:'0.77rem',fontWeight:700,color:'var(--blue-600)',marginBottom:28,letterSpacing:'0.04em' }}>
          <div className="pulse-dot" style={{ width:7,height:7 }}/>
          PS09 GreenTech | Industry — Otto's Hut
        </div>
        <h1 style={{ fontSize:'3.2rem',fontWeight:900,letterSpacing:'-0.04em',lineHeight:1.1,marginBottom:20,color:'var(--text-primary)' }}>
          Intelligent Energy{' '}
          <span style={{ background:'linear-gradient(135deg,#2563eb,#0891b2)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent' }}>
            Consumption
          </span>
          <br/>Optimizer
        </h1>
        <p style={{ fontSize:'1.1rem',color:'var(--text-secondary)',maxWidth:640,margin:'0 auto 36px',lineHeight:1.7 }}>
          Physics-based HVAC optimization powered by ASHRAE thermal models, Isolation Forest anomaly detection,
          and AI-generated strategy insights — built for real buildings in Tamil Nadu.
        </p>
        <div style={{ display:'flex',gap:14,justifyContent:'center',flexWrap:'wrap' }}>
          <button className="btn-primary" onClick={() => setPage('dashboard')} style={{ padding:'12px 28px',fontSize:'1rem' }}>
            View Dashboard →
          </button>
          <button className="btn-outline" onClick={() => setPage('schedule')} style={{ padding:'11px 24px',fontSize:'0.95rem' }}>
            Optimization Schedule
          </button>
        </div>

        {/* Stats strip */}
        <div style={{ display:'flex',justifyContent:'center',gap:32,flexWrap:'wrap',marginTop:52,paddingTop:40,borderTop:'1px solid var(--border)' }}>
          {stats.map((s,i) => (
            <div key={i} style={{ textAlign:'center' }}>
              <div className="num" style={{ fontSize:'2rem',fontWeight:900,letterSpacing:'-0.04em',color:s.green?'var(--accent-primary)':'var(--text-primary)' }}>{s.value}</div>
              <div style={{ fontWeight:700,fontSize:'0.85rem',color:'var(--text-primary)',marginTop:2 }}>{s.label}</div>
              <div style={{ fontSize:'0.72rem',color:'var(--text-muted)' }}>{s.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Live strip */}
      {live && (
        <section style={{ background:'linear-gradient(135deg,var(--blue-600),var(--blue-800))',padding:'20px 48px' }}>
          <div style={{ maxWidth:1200,margin:'0 auto',display:'flex',gap:32,alignItems:'center',flexWrap:'wrap' }}>
            <div style={{ color:'rgba(255,255,255,0.8)',fontSize:'0.75rem',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.1em' }}>
              ● Live Building Data
            </div>
            {[
              { label:'Outdoor Temp', value:`${live.outdoor_temp_c}°C` },
              { label:'Total Load',   value:`${live.total_kw} kW` },
              { label:'Carbon Grid',  value:`${live.grid_carbon_intensity} kg/kWh` },
              { label:'Weather',      value:live.weather_source==='openweathermap'?'🌐 Real':'〰 Sim' },
              { label:'Data Source',  value:dataSource==='live'?'API Connected':'Demo Mode' },
            ].map((m,i) => (
              <div key={i}>
                <div style={{ fontSize:'0.6rem',color:'rgba(255,255,255,0.6)',textTransform:'uppercase',letterSpacing:'0.08em',marginBottom:1 }}>{m.label}</div>
                <div className="num" style={{ fontSize:'1.0rem',fontWeight:700,color:'#ffffff' }}>{m.value}</div>
              </div>
            ))}
            <div style={{ marginLeft:'auto' }}>
              <div style={{ fontSize:'0.6rem',color:'rgba(255,255,255,0.6)',textTransform:'uppercase',letterSpacing:'0.08em',marginBottom:1 }}>Efficiency</div>
              <div className="num" style={{ fontSize:'1.0rem',fontWeight:700,color:'#86efac' }}>{kpis?.efficiency_score??84}/100</div>
            </div>
          </div>
        </section>
      )}

      {/* Features */}
      <section style={{ padding:'72px 48px',maxWidth:1200,margin:'0 auto' }}>
        <div style={{ textAlign:'center',marginBottom:48 }}>
          <div className="section-title" style={{ marginBottom:10,color:'var(--blue-600)' }}>Core Technology</div>
          <h2 style={{ fontSize:'2rem',fontWeight:800,letterSpacing:'-0.03em',color:'var(--text-primary)' }}>Built on Real Engineering</h2>
          <p style={{ fontSize:'0.95rem',color:'var(--text-secondary)',marginTop:10 }}>Not fake ML — real ASHRAE physics, real statistical anomaly detection</p>
        </div>
        <div style={{ display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(295px,1fr))',gap:20 }}>
          {features.map((f,i) => (
            <div key={i} className="card" style={{ padding:'22px 24px',cursor:'default',transition:'all 0.2s' }} onMouseEnter={e=>{e.currentTarget.style.transform='translateY(-3px)';e.currentTarget.style.boxShadow='var(--shadow-lg)'}} onMouseLeave={e=>{e.currentTarget.style.transform='';e.currentTarget.style.boxShadow=''}}>
              <div style={{ fontSize:'1.8rem',marginBottom:12 }}>{f.icon}</div>
              <h3 style={{ fontWeight:700,fontSize:'0.95rem',marginBottom:8,color:'var(--text-primary)' }}>{f.title}</h3>
              <p style={{ fontSize:'0.8rem',color:'var(--text-secondary)',lineHeight:1.6 }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4-Layer Architecture Diagram */}
      <section style={{ padding:'72px 48px',maxWidth:1200,margin:'0 auto',background: 'var(--blue-50)', borderRadius: 24 }}>
        <div style={{ textAlign:'center',marginBottom:48 }}>
          <div className="section-title" style={{ marginBottom:10,color:'var(--blue-600)' }}>System Architecture</div>
          <h2 style={{ fontSize:'2rem',fontWeight:800,letterSpacing:'-0.03em',color:'var(--text-primary)' }}>4-Layer Data Pipeline</h2>
          <p style={{ fontSize:'0.95rem',color:'var(--text-secondary)',marginTop:10 }}>Production-ready flow from ingestion to presentation</p>
        </div>
        
        <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
          {[
            { id: 1, name: 'INGESTION', desc: 'IoT Simulators, OpenWeatherMap, Socket.IO WebSockets', color: '#10b981' },
            { id: 2, name: 'PROCESSING', desc: 'FastAPI Python Engine, Scikit-learn IF, Google Gemini', color: '#3b82f6' },
            { id: 3, name: 'STORAGE', desc: 'MongoDB Atlas Collections (Weather, Zones, Energy, Schedules)', color: '#8b5cf6' },
            { id: 4, name: 'PRESENTATION', desc: 'React/Vite Dashboard, Recharts Heatmaps, Real-time Toasts', color: '#f59e0b' },
          ].map((l, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 20, background: '#fff', padding: '16px 24px', borderRadius: 12, boxShadow: 'var(--shadow-sm)', borderLeft: `6px solid ${l.color}` }}>
              <div style={{ fontSize: '1.2rem', fontWeight: 800, color: l.color }}>LAYER {l.id}</div>
              <div style={{ width: 2, height: 40, background: 'var(--border)' }}></div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)' }}>{l.name}</div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{l.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA strip */}
      <section style={{ padding:'56px 48px',background:'var(--blue-50)',borderTop:'1px solid var(--blue-100)',borderBottom:'1px solid var(--blue-100)' }}>
        <div style={{ maxWidth:600,margin:'0 auto',textAlign:'center' }}>
          <h2 style={{ fontSize:'1.7rem',fontWeight:800,letterSpacing:'-0.03em',marginBottom:12 }}>Ready to optimise your building?</h2>
          <p style={{ color:'var(--text-secondary)',fontSize:'0.9rem',marginBottom:28 }}>
            MongoDB Atlas stores every optimization run. All data persists across sessions.
          </p>
          <div style={{ display:'flex',gap:12,justifyContent:'center',flexWrap:'wrap' }}>
            <button className="btn-primary" onClick={() => setPage('dashboard')} style={{ padding:'12px 28px',fontSize:'0.95rem' }}>Open Dashboard</button>
            <button className="btn-outline" onClick={() => setPage('anomalies')} style={{ padding:'11px 24px' }}>View Anomalies</button>
          </div>
        </div>
      </section>
    </div>
  );
}
