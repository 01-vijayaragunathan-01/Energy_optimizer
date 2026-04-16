import { useState } from 'react';
import { api } from '../utils/api';
import toast from 'react-hot-toast';

export default function SimulatePage({ loadData }) {
  const [optimizing, setOptimizing] = useState(false);
  const [latency, setLatency] = useState(0);
  const [lastResult, setLastResult] = useState(null);

  const runOptimization = async () => {
    setOptimizing(true);
    setLatency(0);
    setLastResult(null);

    const start = Date.now();
    const interval = setInterval(() => setLatency(Date.now() - start), 50);

    try {
      const result = await api.generateSchedule({ force: true });
      clearInterval(interval);
      setLatency(result.latency_ms || (Date.now() - start));
      setLastResult(result);
      toast.success(`Optimization complete in ${result.latency_ms}ms`);
      // Reload main app data if available
      if (loadData) loadData();
    } catch (e) {
      clearInterval(interval);
      toast.error('Optimization failed: ' + e.message);
    }
    setOptimizing(false);
  };

  const injectSpike = async () => {
    try {
      // In a real app we'd trigger a spike endpoint, but for hackathon demo
      // the simulator chron does it, or we can trigger the AI engine check directly
      toast.success('Triggering Anomaly Check...');
      const d = await api.checkAnomalies();
      if (d?.anomalies?.length > 0) {
        toast.error(`Detected ${d.anomalies.length} anomaly spikes!`);
      } else {
        toast.success("No anomalies detected right now.");
      }
    } catch (e) {
      toast.error('Anomaly check failed: ' + e.message);
    }
  };

  return (
    <div style={{ maxWidth: 800, margin: '0 auto' }}>
      <div style={{ marginBottom: 30 }}>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>System Simulation & Operations</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Manually trigger AI optimization tasks and inject events to demonstrate system responsiveness and latency.</p>
      </div>

      <div className="card" style={{ padding: 24, marginBottom: 20 }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: 12 }}>Run Full 24-Hour Optimization</h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 20 }}>
          Triggers the AI engine to generate a fully optimized 24-hour HVAC and lighting schedule for all 8 zones using current simulated occupancies and weather patterns.
        </p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <button 
            className="btn-primary" 
            onClick={runOptimization} 
            disabled={optimizing}
            style={{ padding: '12px 24px', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 10 }}
          >
            {optimizing ? (
              <><span style={{ width:16,height:16, border:'2px solid rgba(255,255,255,0.4)',borderTop:'2px solid #fff',borderRadius:'50%',animation:'spin 0.7s linear infinite' }}/> Processing...</>
            ) : '⚡ Generate Schedule'}
          </button>
          
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Round-trip Latency</span>
            <span className="num" style={{ fontSize: '1.4rem', fontWeight: 800, color: optimizing || latency === 0 ? 'var(--text-primary)' : latency < 3000 ? 'var(--accent-green)' : 'var(--accent-amber)' }}>
              {latency > 0 ? `${latency} ms` : '--'}
            </span>
          </div>
        </div>

        {lastResult && (
          <div style={{ marginTop: 24, padding: 16, background: 'var(--blue-50)', borderRadius: 8, border: '1px solid var(--blue-100)' }}>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: 10, color: 'var(--blue-800)' }}>Latest Result Summary</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Energy Saved</div>
                <div className="num" style={{ fontWeight: 700, color: 'var(--accent-green)' }}>{lastResult.summary?.kwh_saved} kWh</div>
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Reduction</div>
                <div className="num" style={{ fontWeight: 700, color: 'var(--accent-green)' }}>{lastResult.summary?.pct_saved}%</div>
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Cost Savings</div>
                <div className="num" style={{ fontWeight: 700, color: 'var(--accent-amber)' }}>₹{lastResult.summary?.cost_saved_inr?.toLocaleString()}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>AI Insights</div>
                <div className="num" style={{ fontWeight: 700 }}>{lastResult.ai_insights?.length} Generated</div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 24, borderLeft: '4px solid var(--accent-amber)' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: 12 }}>Inject Anomaly</h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 20 }}>
          Manually trigger the Isolation Forest / Z-Score anomaly detection pipeline. Simulates a sudden spike in a zone's equipment load.
        </p>
        <button className="btn-outline" onClick={injectSpike} style={{ background: '#fffbeb', borderColor: '#fcd34d', color: '#b45309' }}>
          ⚠️ Check for Anomalies Now
        </button>
      </div>

    </div>
  );
}
