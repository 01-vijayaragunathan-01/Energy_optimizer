export default function AnomaliesPage({ anomalies, dataSource }) {
  const list = anomalies?.anomalies || [];
  const criticals = list.filter(a => a.severity === 'critical');
  const warnings  = list.filter(a => a.severity === 'warning');
  const methods   = anomalies?.detection_methods || ['z_score'];

  return (
    <div>
      {/* Summary cards */}
      <div style={{ display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:24 }}>
        {[
          { label:'Total Detected', value:list.length, color:'var(--text-primary)', bg:'var(--bg-input)',    icon:'📋' },
          { label:'Critical',       value:criticals.length, color:'var(--accent-red)',    bg:'var(--accent-red-bg)',  icon:'🔴' },
          { label:'Warnings',       value:warnings.length,  color:'var(--accent-amber)',  bg:'var(--accent-amber-bg)',icon:'⚠️' },
          { label:'Timestamp',      value:new Date().toLocaleTimeString('en-IN',{ hour:'numeric',minute:'2-digit',hour12:true }), color:'var(--text-muted)', bg:'var(--bg-input)', icon:'🕐' },
        ].map((m,i) => (
          <div key={i} className="card" style={{ padding:'16px 20px',background:m.bg }}>
            <div className="section-title" style={{ marginBottom:8 }}>{m.label}</div>
            <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center' }}>
              <span className="num" style={{ fontSize:'1.6rem',fontWeight:800,color:m.color }}>{m.value}</span>
              <span style={{ fontSize:'1.4rem' }}>{m.icon}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Detection method pills */}
      <div style={{ display:'flex',gap:8,marginBottom:18,alignItems:'center' }}>
        <span className="section-title">Detection Methods:</span>
        {methods.map(m => (
          <span key={m} className={`badge ${m==='isolation_forest'?'badge-blue':m==='combined'?'badge-green':'badge-gray'}`}>
            {m==='isolation_forest'?'🤖 Isolation Forest':m==='z_score'?'📊 Z-Score':'🔗 Combined'}
          </span>
        ))}
        {dataSource === 'demo' && <span className="badge badge-amber">⚠️ Demo data — start backend for live detection</span>}
      </div>

      {/* Alerts list */}
      {list.length === 0 ? (
        <div className="card" style={{ padding:'60px 40px',textAlign:'center' }}>
          <div style={{ fontSize:'3rem',marginBottom:16 }}>✅</div>
          <div style={{ fontWeight:700,fontSize:'1.1rem',color:'var(--accent-green)',marginBottom:8 }}>No Anomalies Detected</div>
          <div style={{ fontSize:'0.85rem',color:'var(--text-secondary)' }}>
            All zones operating within normal ranges. Z-score threshold: ±2.5σ
          </div>
        </div>
      ) : (
        <div style={{ display:'flex',flexDirection:'column',gap:10,marginBottom:24 }}>
          {list.map((a,i) => (
            <div key={a._id||i} className="card" style={{
              padding:'16px 20px',
              borderLeft: `4px solid ${a.severity==='critical'?'var(--accent-red)':'var(--accent-amber)'}`,
            }}>
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12,flexWrap:'wrap' }}>
                <div style={{ flex:1 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:9,marginBottom:6 }}>
                    <span style={{ fontSize:'1.1rem' }}>{a.severity==='critical'?'🔴':'⚠️'}</span>
                    <span style={{ fontWeight:700,fontSize:'0.9rem',color:'var(--text-primary)' }}>{a.zone_name}</span>
                    <span className={`badge ${a.severity==='critical'?'badge-red':'badge-amber'}`}>
                      {a.severity.toUpperCase()}
                    </span>
                    <span className={`badge ${a.detection_method==='combined'?'badge-blue':a.detection_method==='isolation_forest'?'badge-green':'badge-gray'}`}>
                      {a.detection_method==='combined'?'Combined':a.detection_method==='isolation_forest'?'IF':'Z-Score'}
                    </span>
                  </div>
                  <div style={{ fontSize:'0.82rem',color:'var(--text-secondary)',lineHeight:1.5 }}>{a.message}</div>
                  <div style={{ fontSize:'0.7rem',color:'var(--text-muted)',marginTop:6 }}>
                    {new Date(a.timestamp).toLocaleString('en-IN',{ dateStyle:'medium',timeStyle:'short' })}
                  </div>
                </div>
                <div style={{ display:'flex',gap:20,flexShrink:0 }}>
                  <div style={{ textAlign:'right' }}>
                    <div className="section-title" style={{ marginBottom:3 }}>Actual</div>
                    <div className="num" style={{ fontSize:'1.1rem',fontWeight:800,color:a.severity==='critical'?'var(--accent-red)':'var(--accent-amber)' }}>{a.value_kw} kW</div>
                  </div>
                  <div style={{ textAlign:'right' }}>
                    <div className="section-title" style={{ marginBottom:3 }}>Expected</div>
                    <div className="num" style={{ fontSize:'1.1rem',fontWeight:800,color:'var(--text-muted)' }}>{a.expected_kw} kW</div>
                  </div>
                  <div style={{ textAlign:'right' }}>
                    <div className="section-title" style={{ marginBottom:3 }}>Z-Score</div>
                    <div className="num" style={{ fontSize:'1.1rem',fontWeight:800,color:'var(--accent-primary)' }}>{a.z_score}</div>
                  </div>
                  {a.isolation_score != null && (
                    <div style={{ textAlign:'right' }}>
                      <div className="section-title" style={{ marginBottom:3 }}>IF Score</div>
                      <div className="num" style={{ fontSize:'1.1rem',fontWeight:800,color:'#7c3aed' }}>{a.isolation_score?.toFixed(3)}</div>
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, justifyContent: 'center' }}>
                    <button className="btn-primary" style={{ padding: '6px 14px', fontSize: '0.75rem', whiteSpace: 'nowrap' }} onClick={() => alert('Anomaly Resolved!')}>
                      Resolve
                    </button>
                    {a.acknowledged ? null : (
                      <button className="btn-outline" style={{ padding: '6px 14px', fontSize: '0.75rem', whiteSpace: 'nowrap' }} onClick={() => alert('Anomaly Acknowledged')}>
                        Acknowledge
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Methodology */}
      <div className="card" style={{ padding:20,borderTop:'3px solid var(--blue-200)' }}>
        <div style={{ fontWeight:700,fontSize:'0.9rem',marginBottom:14,color:'var(--text-primary)' }}>📐 Detection Methodology</div>
        <div style={{ display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))',gap:14 }}>
          {[
            { title:'Z-Score Statistical', icon:'📊', items:[
              'Uses 72-hour historical baseline',
              'Flags readings >2.5σ from mean',
              'Zone-specific variance tracking',
              'Salem, TN temperature calibrated',
            ]},
            { title:'Isolation Forest (ML)', icon:'🤖', items:[
              'scikit-learn IsolationForest(contamination=0.05)',
              'Trained on 48-hour rolling window',
              'Random partitioning hyperplane',
              'Decision score: lower = more anomalous',
            ]},
            { title:'Combined Mode', icon:'🔗', items:[
              'Both methods run simultaneously',
              'De-duplicated by zone_id + timestamp',
              'Stored in MongoDB with both scores',
              'Confidence boosted when both agree',
            ]},
          ].map((m,i) => (
            <div key={i} style={{ padding:'14px 16px',borderRadius:10,background:'var(--bg-input)',border:'1px solid var(--border)' }}>
              <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:10 }}>
                <span style={{ fontSize:'1.2rem' }}>{m.icon}</span>
                <span style={{ fontWeight:700,fontSize:'0.82rem',color:'var(--text-primary)' }}>{m.title}</span>
              </div>
              <ul style={{ paddingLeft:14,fontSize:'0.75rem',color:'var(--text-secondary)',lineHeight:1.8 }}>
                {m.items.map((it,j) => <li key={j}>{it}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}