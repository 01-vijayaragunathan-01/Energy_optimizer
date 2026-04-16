export default function Footer() {
  return (
    <footer style={{ borderTop:'1px solid var(--border)',background:'#ffffff',padding:'32px 48px' }}>
      <div style={{ maxWidth:1200,margin:'0 auto',display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:16 }}>
        <div style={{ display:'flex',alignItems:'center',gap:10 }}>
          <div style={{ width:30,height:30,borderRadius:8,background:'linear-gradient(135deg,#2563eb,#1d4ed8)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:14 }}>⚡</div>
          <div>
            <div style={{ fontWeight:800,fontSize:'0.875rem',color:'var(--text-primary)',letterSpacing:'-0.02em' }}>EcoSmart AI Optimizer</div>
            <div style={{ fontSize:'0.65rem',color:'var(--text-muted)' }}>PS09 GreenTech | Industry — Otto's Hut</div>
          </div>
        </div>
        <div style={{ display:'flex',gap:24,fontSize:'0.78rem',color:'var(--text-muted)' }}>
          <span>MERN + FastAPI + MongoDB Atlas</span>
          <span>•</span>
          <span>ASHRAE Thermal Models</span>
          <span>•</span>
          <span>Salem, Tamil Nadu 🇮🇳</span>
        </div>
        <div style={{ fontSize:'0.72rem',color:'var(--text-faint)' }}>
          {new Date().getFullYear()} — Hackathon Project
        </div>
      </div>
    </footer>
  );
}
