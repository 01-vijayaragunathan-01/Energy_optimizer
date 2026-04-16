export default function Navbar({ page, setPage, anomalyCount }) {
  return (
    <nav style={{
      position:'fixed',top:0,left:0,right:0,zIndex:200,height:64,
      background:'rgba(255,255,255,0.95)',backdropFilter:'blur(12px)',
      borderBottom:'1px solid var(--border)',
      display:'flex',alignItems:'center',padding:'0 32px',gap:24,
      boxShadow:'0 1px 4px rgba(0,0,0,0.06)',
    }}>
      {/* Logo */}
      <button onClick={() => setPage('home')} style={{ display:'flex',alignItems:'center',gap:10,background:'none',border:'none',cursor:'pointer',padding:0 }}>
        <div style={{ width:36,height:36,borderRadius:9,background:'linear-gradient(135deg,#2563eb,#1d4ed8)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:17,boxShadow:'0 3px 10px rgba(37,99,235,0.35)' }}>⚡</div>
        <div>
          <div style={{ fontWeight:800,fontSize:'1rem',color:'var(--text-primary)',letterSpacing:'-0.02em' }}>EcoSmart AI</div>
          <div style={{ fontSize:'0.6rem',color:'var(--text-muted)',fontWeight:600,letterSpacing:'0.08em',textTransform:'uppercase' }}>Energy Optimizer</div>
        </div>
      </button>

      {/* Pills */}
      <div style={{ flex:1 }}/>
      {[
        { id:'home',      label:'Home' },
        { id:'dashboard', label:'Dashboard' },
        { id:'zones',     label:'Zones' },
        { id:'schedule',  label:'Schedule' },
        { id:'anomalies', label:'Anomalies' },
        { id:'simulate',  label:'Simulate' },
      ].map(item => (
        <button key={item.id} onClick={() => setPage(item.id)} style={{
          padding:'6px 16px',borderRadius:8,border:'none',cursor:'pointer',
          background: page===item.id ? 'var(--blue-600)' : 'transparent',
          color:       page===item.id ? '#ffffff'         : 'var(--text-secondary)',
          fontFamily: 'Inter,sans-serif',fontWeight:600,fontSize:'0.875rem',
          transition:'all 0.15s',position:'relative',
        }}>
          {item.label}
          {item.id==='anomalies' && anomalyCount>0 && (
            <span style={{ position:'absolute',top:-4,right:-4,background:'var(--accent-red)',color:'#fff',borderRadius:99,fontSize:'0.6rem',padding:'1px 6px',fontWeight:700 }}>
              {anomalyCount}
            </span>
          )}
        </button>
      ))}

      {/* CTA */}
      <button className="btn-primary" onClick={() => setPage('dashboard')} style={{ padding:'8px 18px',fontSize:'0.8rem' }}>
        Open Dashboard →
      </button>
    </nav>
  );
}
