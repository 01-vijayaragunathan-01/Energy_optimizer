import { useState, useEffect, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import Dashboard    from './pages/Dashboard.jsx';
import SchedulePage from './pages/SchedulePage.jsx';
import AnomaliesPage from './pages/AnomaliesPage.jsx';
import HistoryPage  from './pages/HistoryPage.jsx';
import ZonesPage    from './pages/ZonesPage.jsx';
import SimulatePage from './pages/SimulatePage.jsx';
import LandingPage  from './pages/LandingPage.jsx';
import Login        from './pages/Login.jsx';
import Register     from './pages/Register.jsx';
import FeedbackPage from './pages/FeedbackPage.jsx';
import ApiStatus    from './components/ApiStatus.jsx';
import { api, mockLive, mockKPIs, mockAnomalies, mockSchedule, mockHistory } from './utils/api.js';
import { io } from 'socket.io-client';
import { Toaster, toast } from 'react-hot-toast';
import './index.css';

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === '1';

async function safeFetch(apiFn, mockFn) {
  try {
    const data = await apiFn();
    if (data?.error) throw new Error(data.error);
    return { data, source: 'live' };
  } catch (e) {
    // Production-like behavior: surface errors instead of silently swapping data.
    if (DEMO_MODE && typeof mockFn === 'function') {
      return { data: mockFn(), source: 'demo', error: e };
    }
    throw e;
  }
}

// Protected Route Wrapper — redirects unauthenticated users to /login
function ProtectedRoute({ children }) {
  const token = localStorage.getItem('auth_token');
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

// Public Route Wrapper — redirects already-authenticated users to /dashboard
function PublicRoute({ children }) {
  const token = localStorage.getItem('auth_token');
  if (token) return <Navigate to="/dashboard" replace />;
  return children;
}

function MainLayout({ children, live, dataSource, lastRefresh, optimizing, handleRefresh, anomalyCount, loadError }) {
  const navigate = useNavigate();
  const location = useLocation();
  const page = location.pathname.replace('/', '') || 'dashboard';

  const navItems = [
    { id:'dashboard',  label:'Dashboard',  icon:'📊' },
    { id:'zones',      label:'Zones',      icon:'🏢' },
    { id:'schedule',   label:'Schedule',   icon:'🗓️' },
    { id:'anomalies',  label:'Anomalies',  icon:'⚠️' },
    { id:'history',    label:'History',    icon:'🗄️' },
    { id:'simulate',   label:'Simulate',   icon:'🎛️' },
  ];

  const doLogout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user');
    window.dispatchEvent(new Event('auth_token_changed'));
    navigate('/');
  };

  return (
    <div style={{ minHeight:'100vh',background:'var(--bg-base)',display:'flex' }}>
      <ApiStatus />

      {/* Sidebar */}
      <aside style={{
        position:'fixed',left:0,top:0,bottom:0,width:240,
        background:'var(--bg-card)',borderRight:'1px solid var(--border)',
        display:'flex',flexDirection:'column',zIndex:100,
        boxShadow:'2px 0 8px rgba(0,0,0,0.04)',
      }}>
        {/* Logo */}
        <div style={{ padding:'20px 20px 16px',borderBottom:'1px solid var(--border)' }}>
          <div style={{ display:'flex',alignItems:'center',gap:10 }}>
            <div style={{ width:38,height:38,borderRadius:10,background:'linear-gradient(135deg,#2563eb,#1d4ed8)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:18,boxShadow:'0 4px 12px rgba(37,99,235,0.3)' }}>⚡</div>
            <div style={{ textAlign:'left' }}>
              <div style={{ fontWeight:800,fontSize:'1rem',color:'var(--text-primary)',letterSpacing:'-0.02em' }}>EcoSmart</div>
              <div style={{ fontSize:'0.65rem',color:'var(--text-muted)',fontWeight:600,letterSpacing:'0.06em',textTransform:'uppercase' }}>AI Optimizer</div>
            </div>
          </div>
        </div>

        {/* Building card */}
        <div style={{ margin:'12px 12px 4px',padding:'12px 14px',borderRadius:10,background:'var(--blue-50)',border:'1px solid var(--blue-100)' }}>
          <div style={{ fontSize:'0.65rem',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.08em',color:'var(--text-muted)',marginBottom:4 }}>Active Building</div>
          <div style={{ fontWeight:700,fontSize:'0.875rem',color:'var(--text-primary)' }}>HQ Tower 01</div>
          <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:1 }}>Salem, Tamil Nadu</div>
          <div style={{ display:'flex',alignItems:'center',gap:6,marginTop:8 }}>
            <div className="pulse-dot" style={{ width:7,height:7 }}/>
            <span style={{ fontSize:'0.7rem',fontWeight:700,color:'var(--accent-green)' }}>LIVE</span>
            <span style={{ fontSize:'0.65rem',color:'var(--text-muted)',marginLeft:2 }}>
              {dataSource === 'live' ? '• API' : dataSource === 'demo' ? '• Demo' : '• Degraded'}
            </span>
          </div>
        </div>

        {/* Nav */}
        <nav style={{ padding:'8px 10px',flex:1 }}>
          <div className="section-title" style={{ padding:'8px 10px 6px' }}>Navigation</div>
          {navItems.map(item => (
            <button key={item.id} onClick={() => navigate(`/${item.id}`)} style={{
              width:'100%',display:'flex',alignItems:'center',gap:10,
              padding:'9px 12px',borderRadius:8,border:'none',marginBottom:2,
              background:  page===item.id ? 'var(--blue-600)' : 'transparent',
              color:        page===item.id ? '#ffffff'         : 'var(--text-secondary)',
              fontFamily:  'Inter,sans-serif',fontWeight: page===item.id ? 600 : 500,
              fontSize:'0.875rem',cursor:'pointer',transition:'all 0.15s',
              textAlign:'left',
            }}>
              <span style={{ fontSize:'1rem' }}>{item.icon}</span>
              <span style={{ flex:1 }}>{item.label}</span>
              {item.id === 'anomalies' && anomalyCount > 0 && (
                <span style={{ background: page==='anomalies'?'rgba(255,255,255,0.25)':'var(--accent-red)',color:'#fff',borderRadius:99,fontSize:'0.65rem',padding:'1px 7px',fontWeight:700 }}>
                  {anomalyCount}
                </span>
              )}
            </button>
          ))}
          <button onClick={doLogout} style={{
              width:'100%',display:'flex',alignItems:'center',gap:10,
              padding:'9px 12px',borderRadius:8,border:'none',marginTop:16,
              background: 'transparent', color: 'var(--text-secondary)',
              fontFamily:  'Inter,sans-serif',fontWeight: 500,
              fontSize:'0.875rem',cursor:'pointer',textAlign:'left',
            }}>
            <span style={{ fontSize:'1rem' }}>🚪</span>
            <span style={{ flex:1 }}>Logout</span>
          </button>
        </nav>

        {/* Weather widget */}
        {live && (
          <div style={{ margin:'0 12px 12px',padding:'12px 14px',borderRadius:10,background:'linear-gradient(135deg,var(--blue-600),var(--blue-800))',color:'#fff' }}>
            <div style={{ fontSize:'0.65rem',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.08em',opacity:0.75,marginBottom:4 }}>Outdoor Temp</div>
            <div className="num" style={{ fontSize:'1.6rem',fontWeight:800,letterSpacing:'-0.04em' }}>{live.outdoor_temp_c}°C</div>
            <div style={{ fontSize:'0.68rem',opacity:0.75,marginTop:3 }}>
              Grid: {live.grid_carbon_intensity} kg CO₂/kWh
            </div>
            <div style={{ fontSize:'0.65rem',opacity:0.6,marginTop:2 }}>
              {live.weather_source === 'openweathermap' ? '🌐 Real weather' : '〰 Simulated'}
            </div>
          </div>
        )}
      </aside>

      {/* Main */}
      <main style={{ marginLeft:240,flex:1,minHeight:'100vh',padding:'28px 32px' }}>
        {/* Top bar */}
        <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:24,paddingBottom:16,borderBottom:'1px solid var(--border)' }}>
          <div>
            <div style={{ fontSize:'0.7rem',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.1em',color:'var(--text-muted)',marginBottom:2 }}>
              EcoSmart AI • PS09 GreenTech
            </div>
            <h2 style={{ margin:0,fontSize:'1.3rem',fontWeight:700,color:'var(--text-primary)',letterSpacing:'-0.02em' }}>
              {navItems.find(n => n.id===page)?.icon} {navItems.find(n => n.id===page)?.label}
            </h2>
          </div>
          <div style={{ display:'flex',alignItems:'center',gap:10 }}>
            {lastRefresh && (
              <div style={{ fontSize:'0.72rem',color:'var(--text-muted)' }}>
                Updated {lastRefresh.toLocaleTimeString()}
              </div>
            )}
            {dataSource === 'live'
              ? <span className="badge badge-green">● Live API</span>
              : dataSource === 'demo'
                ? <span className="badge badge-amber">○ Demo Mode</span>
                : <span className="badge badge-red">◐ Degraded</span>
            }
            <button className="btn-primary" onClick={handleRefresh} disabled={optimizing} style={{ padding:'7px 16px',fontSize:'0.8rem' }}>
              {optimizing ? '⏳ Running…' : '↻ Refresh'}
            </button>
          </div>
        </div>

        {loadError && (
          <div className="card" style={{ padding:'14px 16px',borderLeft:'4px solid var(--accent-red)',marginBottom:16 }}>
            <div style={{ fontWeight:800,color:'var(--accent-red)',marginBottom:4 }}>Data load issue</div>
            <div style={{ fontSize:'0.85rem',color:'var(--text-secondary)' }}>{loadError}</div>
            <div style={{ fontSize:'0.72rem',color:'var(--text-muted)',marginTop:6 }}>
              Check the server/AI engine logs and confirm MongoDB is connected.
            </div>
          </div>
        )}

        {children}
      </main>
    </div>
  );
}


function AppWrapper() {
  const [live, setLive]         = useState(null);
  const [kpis, setKpis]         = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [anomalies, setAnomalies] = useState(null);
  const [history, setHistory]   = useState(null);
  const [loading, setLoading]   = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date());
  const [dataSource, setDataSource]   = useState(DEMO_MODE ? 'demo' : 'live');
  const [optimizing, setOptimizing]   = useState(false);
  const [loadError, setLoadError]     = useState(null);
  const [authToken, setAuthToken]     = useState(() => localStorage.getItem('auth_token'));
  const [feedbackSummary, setFeedbackSummary] = useState([]);
  const [comfortAdjustments, setComfortAdjustments] = useState({});
  const [feedbackUpdatedAt, setFeedbackUpdatedAt] = useState(null);
  const [adaptations, setAdaptations] = useState([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    const tasks = [
      { key: 'live',     fn: () => safeFetch(api.getLive, mockLive) },
      { key: 'kpis',     fn: () => safeFetch(api.getKPIs, mockKPIs) },
      { key: 'anomalies',fn: () => safeFetch(api.getAnomalies, mockAnomalies) },
      // Prefer latest schedule from DB; if none exists yet, generate once.
      {
        key: 'schedule',
        fn: async () => {
          try {
            return await safeFetch(api.getLatestSchedule, mockSchedule);
          } catch (e) {
            if (e?.status === 404) {
              return await safeFetch(() => api.optimize({}), mockSchedule);
            }
            throw e;
          }
        },
      },
      { key: 'history',  fn: () => safeFetch(() => api.getHistory('all', 168), mockHistory) },
    ];

    const results = await Promise.allSettled(tasks.map(t => t.fn()));

    const sources = [];
    const errors = [];
    const payload = {};

    results.forEach((r, i) => {
      const key = tasks[i].key;
      if (r.status === 'fulfilled') {
        payload[key] = r.value.data;
        sources.push(r.value.source);
      } else {
        errors.push(r.reason);
      }
    });

    if (payload.live) setLive(payload.live);
    if (payload.kpis) setKpis(payload.kpis);
    if (payload.anomalies) setAnomalies(payload.anomalies);
    if (payload.schedule) setSchedule(payload.schedule);
    if (payload.history) setHistory(payload.history);

    const hasDemo = sources.includes('demo');
    const hasErrors = errors.length > 0;
    setDataSource(hasDemo ? 'demo' : hasErrors ? 'degraded' : 'live');

    if (hasErrors) {
      const msg = errors[0]?.message || 'Failed to load data from the server.';
      setLoadError(msg);
      toast.error(msg);
    }

    setLastRefresh(new Date());
    setLoading(false);
  }, []);

  const handleRefresh = useCallback(async () => {
    setOptimizing(true);
    await loadData();
    setOptimizing(false);
  }, [loadData]);

  const handleReoptimize = useCallback(async () => {
    setOptimizing(true);
    try {
      const result = await api.optimize({ force: true, ts: Date.now() });
      setSchedule(result);
      toast.success('Schedule regenerated');
    } catch (e) {
      setDataSource((prev) => (prev === 'live' ? 'degraded' : prev));
      toast.error(e?.message || 'Schedule generation failed');
    } finally {
      setOptimizing(false);
      setLastRefresh(new Date());
    }
  }, []);

  const loadFeedbackSummary = useCallback(async () => {
    if (!authToken) {
      console.log('[FEEDBACK] Skipping summary load (not authenticated)');
      return;
    }

    const t0 = Date.now();
    console.log('[FEEDBACK] Loading summary...');

    try {
      const rows = await api.getFeedbackSummary();
      const normalized = Array.isArray(rows) ? rows : Array.isArray(rows?.zones) ? rows.zones : [];
      setFeedbackSummary(normalized);
      setFeedbackUpdatedAt(new Date());

      const updates = {};
      normalized.forEach((row) => {
        if (row?.zoneId && row?.autoAdjustment) {
          updates[row.zoneId] = row.autoAdjustment;
        }
      });
      if (Object.keys(updates).length > 0) {
        setComfortAdjustments((prev) => ({ ...prev, ...updates }));
      }

      console.log('[FEEDBACK] Summary loaded', {
        zones: normalized.length,
        withVotes: normalized.filter((r) => (r?.totalVotes || 0) > 0).length,
        withAdjustments: normalized.filter((r) => r?.autoAdjustment).length,
        elapsed_ms: Date.now() - t0,
      });
    } catch (e) {
      console.error('[FEEDBACK] Summary load failed', {
        message: e?.message || String(e),
        status: e?.status,
      });
    }
  }, [authToken]);

  const loadAdaptations = useCallback(async () => {
    if (!authToken) return;

    try {
      const data = await api.getAdaptations(50);
      const records = Array.isArray(data?.records) ? data.records : Array.isArray(data) ? data : [];
      setAdaptations(records);
    } catch (e) {
      console.warn('[ADAPT] Load failed:', e?.message || e);
    }
  }, [authToken]);

  useEffect(() => {
    const syncToken = () => setAuthToken(localStorage.getItem('auth_token'));
    window.addEventListener('storage', syncToken);
    window.addEventListener('auth_token_changed', syncToken);
    return () => {
      window.removeEventListener('storage', syncToken);
      window.removeEventListener('auth_token_changed', syncToken);
    };
  }, []);

  useEffect(() => {
    // If not authenticated, don't hit JWT-protected endpoints.
    if (!authToken) {
      setLive(null);
      setKpis(null);
      setSchedule(null);
      setAnomalies(null);
      setHistory(null);
      setFeedbackSummary([]);
      setComfortAdjustments({});
      setFeedbackUpdatedAt(null);
      setAdaptations([]);
      setLoadError(null);
      setDataSource(DEMO_MODE ? 'demo' : 'live');
      setLoading(false);

      if (DEMO_MODE) {
        loadData();
      }
      return undefined;
    }

    loadData();
    loadFeedbackSummary();
    loadAdaptations();

    // Connect Socket.IO for live updates (only when authenticated)
    const socketUrl = import.meta.env.VITE_SOCKET_URL || (import.meta.env.DEV ? 'http://localhost:3001' : window.location.origin);
    const socket = io(socketUrl, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelayMax: 5000,
      auth: { token: authToken },
    });

    socket.on('connect_error', (err) => {
      setDataSource((prev) => (prev === 'live' ? 'degraded' : prev));
      toast.error(`Realtime connection failed: ${err?.message || 'unknown error'}`);
    });

    socket.on('energy_update', (newReading) => {
      setLive((prev) => ({
        ...prev,
        ...newReading,
        outdoor_temp_c: newReading.outdoor_temp_c,
        total_kw: newReading.total_kw,
        zones: (newReading.zones || []).map((z) => ({
          ...z,
          current_temp: z.current_temp || 22.5,
        })),
      }));
      setLastRefresh(new Date());
    });

    socket.on('anomaly_alert', (anomaly) => {
      toast.error(`Anomaly in ${anomaly.zone_name}: ${anomaly.value_kw} kW detected!`);
      setAnomalies((prev) => {
        if (!prev) return { anomalies: [anomaly], total_detected: 1, detection_methods: [] };
        if (prev.anomalies.find((a) => a.timestamp === anomaly.timestamp && a.zone_id === anomaly.zone_id)) return prev;
        return { ...prev, anomalies: [anomaly, ...prev.anomalies], total_detected: prev.total_detected + 1 };
      });
    });

    socket.on('comfort_adjustment', async (payload) => {
      console.log('[FEEDBACK] Socket comfort_adjustment', {
        zoneId: payload?.zoneId,
        zoneName: payload?.zoneName,
        new_setpoint: payload?.new_setpoint,
        votes: payload?.votes,
        schedulePatched: payload?.schedulePatched,
      });

      setComfortAdjustments((prev) => ({ ...prev, [payload.zoneId]: payload }));
      setFeedbackSummary((prev) => prev.map((row) => (
        row.zoneId === payload.zoneId ? { ...row, autoAdjustment: payload } : row
      )));
      setFeedbackUpdatedAt(new Date());
      toast.success(`Comfort auto-adjusted for ${payload.zoneName}`);

      if (payload?.schedulePatched) {
        try {
          const latest = await api.getLatestSchedule();
          setSchedule(latest);
          console.log('[FEEDBACK] Schedule refreshed after comfort_adjustment', {
            generated_at: latest?.generated_at,
            source: latest?.source,
          });
        } catch (e) {
          console.warn('[FEEDBACK] Schedule refresh failed after comfort_adjustment:', e?.message || e);
        }
      }
    });

    socket.on('adaptation_event', (evt) => {
      console.log('[ADAPT] Socket adaptation_event', evt);

      if (!evt || typeof evt !== 'object') return;

      const normalized = {
        _id: evt.id || evt._id || `${evt.type || 'adaptation'}:${evt.timestamp || Date.now()}`,
        building_id: evt.building_id || 'HQ-TOWER-01',
        type: evt.type || 'adaptation',
        zone_id: evt.zoneKey || evt.zone_id,
        zone_name: evt.zoneName || evt.zone_name,
        message: evt.message || '',
        payload: evt.payload,
        timestamp: evt.timestamp || new Date().toISOString(),
      };

      setAdaptations((prev) => {
        const rows = Array.isArray(prev) ? prev : [];
        const next = [normalized, ...rows];
        const seen = new Set();
        const deduped = [];

        for (const r of next) {
          const id = r?._id ? String(r._id) : '';
          if (!id) continue;
          if (seen.has(id)) continue;
          seen.add(id);
          deduped.push(r);
        }

        return deduped.slice(0, 50);
      });
    });

    return () => socket.disconnect();
  }, [authToken, loadData, loadFeedbackSummary, loadAdaptations]);

  useEffect(() => {
    if (!authToken) return undefined;

    loadFeedbackSummary();
    const id = setInterval(() => {
      loadFeedbackSummary();
    }, 60_000);

    return () => clearInterval(id);
  }, [authToken, loadFeedbackSummary]);

  const anomalyCount = anomalies?.anomalies?.length ?? 0;

  const Spinner = () => (
    <div style={{ display:'flex',alignItems:'center',justifyContent:'center',height:'60vh',flexDirection:'column',gap:16 }}>
      <div style={{ width:40,height:40,border:'3px solid var(--blue-100)',borderTop:'3px solid var(--accent-primary)',borderRadius:'50%',animation:'spin 0.8s linear infinite' }}/>
      <div style={{ color:'var(--text-muted)',fontSize:'0.875rem',fontWeight:500 }}>Loading AI Engine…</div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  return (
    <Router>
      <Toaster position="top-right" />
      <Routes>
        <Route path="/" element={<LandingPage live={live} kpis={kpis} dataSource={dataSource} />} />
        <Route path="/feedback" element={<FeedbackPage />} />
        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
        <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
        
        {/* Protected Routes inside MainLayout */}
        <Route path="/dashboard" element={
          <ProtectedRoute>
            <MainLayout live={live} dataSource={dataSource} lastRefresh={lastRefresh} optimizing={optimizing} handleRefresh={handleRefresh} anomalyCount={anomalyCount} loadError={loadError}>
              {loading ? <Spinner /> : <Dashboard live={live} kpis={kpis} schedule={schedule} history={history} onRefresh={handleRefresh} lastRefresh={lastRefresh} optimizing={optimizing} dataSource={dataSource} feedbackSummary={feedbackSummary} comfortAdjustments={comfortAdjustments} feedbackUpdatedAt={feedbackUpdatedAt} onRefreshFeedback={loadFeedbackSummary} adaptations={adaptations} onRefreshAdaptations={loadAdaptations} />}
            </MainLayout>
          </ProtectedRoute>
        } />
        <Route path="/zones" element={
          <ProtectedRoute>
            <MainLayout live={live} dataSource={dataSource} lastRefresh={lastRefresh} optimizing={optimizing} handleRefresh={handleRefresh} anomalyCount={anomalyCount} loadError={loadError}>
              {loading ? <Spinner /> : <ZonesPage live={live} />}
            </MainLayout>
          </ProtectedRoute>
        } />
        <Route path="/schedule" element={
          <ProtectedRoute>
            <MainLayout live={live} dataSource={dataSource} lastRefresh={lastRefresh} optimizing={optimizing} handleRefresh={handleRefresh} anomalyCount={anomalyCount} loadError={loadError}>
              {loading ? <Spinner /> : <SchedulePage schedule={schedule} onReoptimize={handleReoptimize} optimizing={optimizing} dataSource={dataSource} />}
            </MainLayout>
          </ProtectedRoute>
        } />
        <Route path="/anomalies" element={
          <ProtectedRoute>
            <MainLayout live={live} dataSource={dataSource} lastRefresh={lastRefresh} optimizing={optimizing} handleRefresh={handleRefresh} anomalyCount={anomalyCount} loadError={loadError}>
              {loading ? <Spinner /> : <AnomaliesPage anomalies={anomalies} live={live} dataSource={dataSource} />}
            </MainLayout>
          </ProtectedRoute>
        } />
        <Route path="/history" element={
          <ProtectedRoute>
            <MainLayout live={live} dataSource={dataSource} lastRefresh={lastRefresh} optimizing={optimizing} handleRefresh={handleRefresh} anomalyCount={anomalyCount} loadError={loadError}>
              {loading ? <Spinner /> : <HistoryPage dataSource={dataSource} />}
            </MainLayout>
          </ProtectedRoute>
        } />
        <Route path="/simulate" element={
          <ProtectedRoute>
            <MainLayout live={live} dataSource={dataSource} lastRefresh={lastRefresh} optimizing={optimizing} handleRefresh={handleRefresh} anomalyCount={anomalyCount} loadError={loadError}>
              {loading ? <Spinner /> : <SimulatePage loadData={loadData} />}
            </MainLayout>
          </ProtectedRoute>
        } />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default AppWrapper;