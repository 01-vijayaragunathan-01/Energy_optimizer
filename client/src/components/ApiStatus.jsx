import { useState, useEffect } from 'react';
import { api } from '../utils/api.js';

export default function ApiStatus() {
  const [status, setStatus] = useState({ server:'checking', db:'checking', ai:'checking', latency:null });
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const check = async () => {
      try {
        const h = await api.getHealth();
        setStatus({
          server:  'ok',
          db:      h.db || 'offline',
          ai:      h.ai_engine?.status || 'unreachable',
          latency: h.latency_ms,
          mode:    h.ai_engine?.llm_mode,
          weather: h.ai_engine?.weather_mode,
        });
      } catch {
        setStatus({ server:'down', db:'unknown', ai:'unreachable', latency:null });
      }
    };
    check();
    const id = setInterval(check, 20_000);
    return () => clearInterval(id);
  }, []);

  const allOk = status.server==='ok' && status.db==='connected' && status.ai==='ok';
  const dbOk  = status.db === 'connected';

  return (
    <div style={{ position:'fixed',bottom:20,right:20,zIndex:9999 }}>
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          display:'flex',alignItems:'center',gap:8,
          padding:'7px 14px',borderRadius:99,
          background:'#ffffff',border:'1px solid var(--border)',
          boxShadow:'var(--shadow-md)',cursor:'pointer',
          fontFamily:'Inter,sans-serif',fontSize:'0.75rem',fontWeight:600,
          color:'var(--text-secondary)',transition:'box-shadow 0.2s',
        }}
      >
        <div style={{ width:8,height:8,borderRadius:'50%',background:allOk?'var(--accent-green)':status.server==='down'?'var(--accent-red)':'var(--accent-amber)',flexShrink:0 }}/>
        <span style={{ color:allOk?'var(--accent-green)':status.server==='down'?'var(--accent-red)':'var(--accent-amber)' }}>
          {allOk ? 'All Systems OK' : status.server==='checking' ? 'Connecting…' : status.server==='down' ? 'Server Down' : 'Partial'}
        </span>
        {status.latency && <span style={{ color:'var(--text-faint)',fontFamily:'JetBrains Mono' }}>{status.latency}ms</span>}
      </button>

      {expanded && (
        <div style={{ position:'absolute',bottom:44,right:0,background:'#fff',borderRadius:12,border:'1px solid var(--border)',boxShadow:'var(--shadow-lg)',padding:'14px 18px',width:230,fontSize:'0.78rem' }}>
          <div style={{ fontWeight:700,color:'var(--text-primary)',marginBottom:10,fontSize:'0.75rem',textTransform:'uppercase',letterSpacing:'0.06em' }}>System Status</div>
          {[
            { label:'Node Gateway',   ok: status.server==='ok',    val:'Port 3001' },
            { label:'MongoDB Atlas',  ok: dbOk,                    val: dbOk ? 'energyoptimizer' : 'offline' },
            { label:'AI Engine',      ok: status.ai==='ok',        val:'Port 8000' },
            { label:'LLM Mode',       ok: true,                    val: status.mode || '—' },
            { label:'Weather Mode',   ok: true,                    val: status.weather || '—' },
          ].map((row,i) => (
            <div key={i} style={{ display:'flex',justifyContent:'space-between',alignItems:'center',padding:'5px 0',borderBottom:i<4?'1px solid var(--border)':'none' }}>
              <span style={{ color:'var(--text-secondary)',fontWeight:500 }}>{row.label}</span>
              <span style={{ display:'flex',alignItems:'center',gap:5,fontWeight:600 }}>
                <span style={{ width:6,height:6,borderRadius:'50%',background:row.ok?'var(--accent-green)':'var(--accent-red)',display:'inline-block' }}/>
                <span style={{ color:row.ok?'var(--accent-green)':'var(--accent-red)',fontFamily:'JetBrains Mono',fontSize:'0.72rem' }}>{row.val}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
