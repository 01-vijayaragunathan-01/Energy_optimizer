import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { io } from 'socket.io-client';
import { Toaster, toast } from 'react-hot-toast';

import Dashboard from './pages/Dashboard.jsx';
import SchedulePage from './pages/SchedulePage.jsx';
import ZonesPage from './pages/ZonesPage.jsx';
import AnomaliesPage from './pages/AnomaliesPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import SimulatePage from './pages/SimulatePage.jsx';
import ComfortPage from './pages/ComfortPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import FeedbackPage from './pages/FeedbackPage.jsx';
import LandingPage from './pages/LandingPage.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import AppShell from './components/layout/AppShell.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { api, mockAnomalies, mockHistory, mockKPIs, mockLive, mockSchedule } from './utils/api.js';

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === '1';

async function safeFetch(apiFn, mockFn) {
  try {
    const data = await apiFn();
    return { data, source: 'live' };
  } catch (error) {
    if (DEMO_MODE && typeof mockFn === 'function') {
      return { data: mockFn(), source: 'demo', error };
    }
    throw error;
  }
}

function Spinner() {
  return (
    <div className="card section-card" style={{ display: 'grid', placeItems: 'center', minHeight: 320 }}>
      <div className="stack" style={{ alignItems: 'center' }}>
        <div style={{ width: 42, height: 42, borderRadius: '50%', border: '3px solid rgba(61, 80, 128, 0.45)', borderTopColor: 'var(--accent-green)', animation: 'spin 0.9s linear infinite' }} />
        <div className="text-secondary">Loading live building context…</div>
      </div>
      <style>{'@keyframes spin{to{transform:rotate(360deg)}}'}</style>
    </div>
  );
}

function AuthSpinner() {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
      <Spinner />
    </div>
  );
}

function ProtectedRoute({ authenticated, authLoading, children }) {
  if (authLoading) {
    return <AuthSpinner />;
  }

  if (!authenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function PublicRoute({ authenticated, authLoading, children }) {
  if (authLoading) {
    return <AuthSpinner />;
  }

  if (authenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function PrivateApp({ state }) {
  const {
    live,
    kpis,
    schedule,
    anomalies,
    history,
    analytics,
    feedbackSummary,
    adaptations,
    eventFeed,
    healthStatus,
    lastRefresh,
    dataSource,
    loadError,
    loading,
    refreshing,
    handleRefresh,
    handleReoptimize,
    handleLogout,
    user,
    systemConfig,
  } = state;

  const anomalyCount = anomalies?.summary?.active ?? anomalies?.anomalies?.filter((item) => item.status !== 'resolved').length ?? 0;

  return (
    <AppShell
      anomalyCount={anomalyCount}
      dataSource={dataSource}
      lastRefresh={lastRefresh}
      onRefresh={handleRefresh}
      refreshing={refreshing}
      currentUser={user}
      onLogout={handleLogout}
      buildingName={systemConfig?.buildingName || 'HQ Tower 01'}
    >
      {loadError ? (
        <section className="card section-card" style={{ marginBottom: 18 }}>
          <div className="section-heading__eyebrow">Data warning</div>
          <h2 className="section-heading__title">Live data issue detected</h2>
          <div className="section-heading__description">{loadError}</div>
        </section>
      ) : null}

      <Routes>
        <Route
          path="/dashboard"
          element={
            loading ? (
              <Spinner />
            ) : (
              <Dashboard
                live={live}
                kpis={kpis}
                schedule={schedule}
                history={history}
                analytics={analytics}
                dataSource={dataSource}
                feedbackSummary={feedbackSummary}
                adaptations={adaptations}
                eventFeed={eventFeed}
              />
            )
          }
        />
        <Route
          path="/schedule"
          element={loading ? <Spinner /> : <SchedulePage schedule={schedule} onReoptimize={handleReoptimize} optimizing={refreshing} />}
        />
        <Route path="/zones" element={loading ? <Spinner /> : <ZonesPage live={live} />} />
        <Route path="/anomalies" element={loading ? <Spinner /> : <AnomaliesPage anomalies={anomalies} live={live} dataSource={dataSource} />} />
        <Route path="/analytics" element={loading ? <Spinner /> : <AnalyticsPage dataSource={dataSource} analytics={analytics} />} />
        <Route path="/simulate" element={loading ? <Spinner /> : <SimulatePage loadData={handleRefresh} />} />
        <Route path="/comfort" element={<ComfortPage healthStatus={healthStatus} />} />
        <Route path="/admin" element={<AdminPage healthStatus={healthStatus} />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [live, setLive] = useState(null);
  const [kpis, setKpis] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [anomalies, setAnomalies] = useState(null);
  const [history, setHistory] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [feedbackSummary, setFeedbackSummary] = useState([]);
  const [adaptations, setAdaptations] = useState([]);
  const [eventFeed, setEventFeed] = useState([]);
  const [healthStatus, setHealthStatus] = useState(null);
  const [systemConfig, setSystemConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(null);
  const [dataSource, setDataSource] = useState(DEMO_MODE ? 'demo' : 'live');
  const [loadError, setLoadError] = useState(null);

  const refreshSession = useCallback(async () => {
    setAuthLoading(true);

    try {
      const session = await api.getSession();
      setAuthenticated(true);
      setUser(session?.user || null);
    } catch {
      setAuthenticated(false);
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
    window.addEventListener('storage', refreshSession);
    window.addEventListener('auth_changed', refreshSession);

    return () => {
      window.removeEventListener('storage', refreshSession);
      window.removeEventListener('auth_changed', refreshSession);
    };
  }, [refreshSession]);

  const loadData = useCallback(async () => {
    if (authLoading) {
      return;
    }

    if (!authenticated && !DEMO_MODE) {
      setLoading(false);
      return;
    }

    setLoadError(null);
    setLoading((previous) => previous || !refreshing);

    try {
      const tasks = await Promise.allSettled([
        safeFetch(api.getLive, mockLive),
        safeFetch(api.getKPIs, mockKPIs),
        safeFetch(api.getLatestSchedule, mockSchedule),
        safeFetch(api.getAnomalies, mockAnomalies),
        safeFetch(() => api.getHistory('all', 168), mockHistory),
      ]);

      const nextSource = tasks.some((task) => task.status === 'fulfilled' && task.value.source === 'demo') ? 'demo' : 'live';
      setDataSource(nextSource);

      if (tasks[0].status === 'fulfilled') setLive(tasks[0].value.data);
      if (tasks[1].status === 'fulfilled') setKpis(tasks[1].value.data);
      if (tasks[2].status === 'fulfilled') setSchedule(tasks[2].value.data);
      if (tasks[3].status === 'fulfilled') setAnomalies(tasks[3].value.data);
      if (tasks[4].status === 'fulfilled') setHistory(tasks[4].value.data);

      try {
        const [dbStats, kpiHistory, anomalyHistory, scheduleHistory, dbHistory] = await Promise.all([
          api.getDbStats(),
          api.getKpiHistory(7),
          api.getAnomalyHistory(7),
          api.getScheduleHistory(12),
          api.getDbHistory(168),
        ]);

        const normalizedKpiHistory = Array.isArray(kpiHistory)
          ? kpiHistory
          : Array.isArray(kpiHistory?.snapshots)
            ? kpiHistory.snapshots
            : [];
        const normalizedAnomalyHistory = Array.isArray(anomalyHistory)
          ? anomalyHistory
          : Array.isArray(anomalyHistory?.records)
            ? anomalyHistory.records
            : [];
        const normalizedScheduleHistory = Array.isArray(scheduleHistory)
          ? scheduleHistory
          : Array.isArray(scheduleHistory?.records)
            ? scheduleHistory.records
            : [];
        const normalizedDbHistory = Array.isArray(dbHistory)
          ? dbHistory
          : Array.isArray(dbHistory?.records)
            ? dbHistory.records
            : [];

        setAnalytics({
          dbStats,
          kpiHistory: normalizedKpiHistory,
          anomalyHistory: normalizedAnomalyHistory,
          scheduleHistory: normalizedScheduleHistory,
          dbHistory: normalizedDbHistory,
        });
      } catch {
        setAnalytics(null);
      }

      try {
        const [feedbackRows, adaptationRows, health, config] = await Promise.all([
          api.getFeedbackSummary(),
          api.getAdaptations(50),
          api.getHealth(),
          api.getSystemConfig().catch(() => null),
        ]);
        setFeedbackSummary(Array.isArray(feedbackRows) ? feedbackRows : []);
        setAdaptations(Array.isArray(adaptationRows?.records) ? adaptationRows.records : Array.isArray(adaptationRows) ? adaptationRows : []);
        setHealthStatus(health);
        setSystemConfig(config?.config || null);
      } catch {
        setFeedbackSummary([]);
        setAdaptations([]);
        setHealthStatus(null);
        setSystemConfig(null);
      }

      setLastRefresh(new Date().toISOString());
    } catch (error) {
      setLoadError(error?.message || 'Failed to load live application data.');
      setDataSource(DEMO_MODE ? 'demo' : 'degraded');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [authLoading, authenticated, refreshing]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!authenticated) {
      return undefined;
    }

    const socketUrl = import.meta.env.VITE_SOCKET_URL || (import.meta.env.DEV ? 'http://localhost:3001' : window.location.origin);
    const socket = io(socketUrl, {
      withCredentials: true,
      transports: ['websocket'],
    });

    socket.on('connect_error', (error) => {
      setDataSource((previous) => (previous === 'live' ? 'degraded' : previous));
      toast.error(error?.message || 'Realtime connection failed');
    });

    const pushEvent = (type, payload, zone, description) => {
      setEventFeed((previous) => [
        {
          id: `${type}:${payload?.timestamp || Date.now()}`,
          type,
          zone,
          description,
          timestamp: payload?.timestamp || new Date().toISOString(),
        },
        ...(previous || []),
      ].slice(0, 50));
    };

    socket.on('energy_update', (payload) => {
      setLive((previous) => ({ ...(previous || {}), ...payload }));
      setLastRefresh(new Date().toISOString());
    });

    socket.on('new_reading', (payload) => {
      if (payload?.zones) {
        setLive((previous) => ({
          ...(previous || {}),
          timestamp: payload.timestamp,
          total_kw: payload.building_total_kw ?? previous?.total_kw,
          zones: payload.zones,
        }));
      }
    });

    socket.on('anomaly_alert', (payload) => {
      setAnomalies((previous) => {
        const items = previous?.anomalies || [];
        return {
          ...(previous || {}),
          anomalies: [payload, ...items].slice(0, 50),
        };
      });
      toast.error(`Anomaly detected in ${payload?.zone_name || payload?.zone || 'zone'}`);
    });

    socket.on('anomaly_detected', (payload) => {
      setAnomalies((previous) => {
        const items = previous?.anomalies || [];
        const nextSummary = {
          ...(previous?.summary || {}),
          active: Math.max(0, Number(previous?.summary?.active || items.filter((item) => item.status !== 'resolved').length) + 1),
        };
        return {
          ...(previous || {}),
          anomalies: [{ ...payload, status: 'active', zone_name: payload?.zone }, ...items].slice(0, 50),
          summary: nextSummary,
        };
      });
      pushEvent('anomaly_detected', payload, payload?.zone, `${payload?.type || 'Anomaly'} detected`);
    });

    socket.on('comfort_adjustment', (payload) => {
      setFeedbackSummary((previous) =>
        previous.map((row) => (String(row.zoneId) === String(payload.zoneId) ? { ...row, autoAdjustment: payload } : row)),
      );
      pushEvent('comfort_adjustment', payload, payload?.zone, payload?.trigger || 'Comfort auto-adjustment');
    });

    socket.on('adaptation_event', (payload) => {
      setAdaptations((previous) => [payload, ...(previous || [])].slice(0, 50));
      pushEvent('adaptation_event', payload, payload?.zone || payload?.zoneKey, payload?.description || payload?.message || 'Adaptation event');
    });

    socket.on('schedule_updated', (payload) => {
      pushEvent('schedule_updated', payload, 'all', `Schedule regenerated with ${payload?.est_savings || 0} kWh estimated savings`);
    });

    socket.on('health_update', (payload) => {
      setHealthStatus(payload);
    });

    return () => socket.disconnect();
  }, [authenticated]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
  }, [loadData]);

  const handleReoptimize = useCallback(async (body = {}) => {
    setRefreshing(true);
    try {
      const next = await api.generateSchedule({ force: true, ...body });
      setSchedule(next);
      toast.success('Schedule regenerated');
      setLastRefresh(new Date().toISOString());
    } catch (error) {
      toast.error(error?.message || 'Failed to regenerate schedule');
    } finally {
      setRefreshing(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setAuthenticated(false);
      setUser(null);
      window.dispatchEvent(new Event('auth_changed'));
    }
  }, []);

  const contextValue = useMemo(
    () => ({
      authenticated,
      user,
      live,
      kpis,
      schedule,
      anomalies,
      history,
      analytics,
      feedbackSummary,
      adaptations,
      eventFeed,
      healthStatus,
      systemConfig,
      lastRefresh,
      dataSource,
      loadError,
      loading,
      refreshing,
      handleRefresh,
      handleReoptimize,
      handleLogout,
    }),
    [
      authenticated,
      user,
      live,
      kpis,
      schedule,
      anomalies,
      history,
      analytics,
      feedbackSummary,
      adaptations,
      eventFeed,
      healthStatus,
      systemConfig,
      lastRefresh,
      dataSource,
      loadError,
      loading,
      refreshing,
      handleRefresh,
      handleReoptimize,
      handleLogout,
    ],
  );

  return (
    <AppProvider value={contextValue}>
      <BrowserRouter>
        <Toaster position="top-right" />
        <Routes>
          <Route path="/" element={<LandingPage live={live} kpis={kpis} dataSource={dataSource} authenticated={authenticated} />} />
          <Route path="/feedback" element={<FeedbackPage />} />
          <Route
            path="/login"
            element={
              <PublicRoute authenticated={authenticated} authLoading={authLoading}>
                <Login />
              </PublicRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicRoute authenticated={authenticated} authLoading={authLoading}>
                <Register />
              </PublicRoute>
            }
          />
          <Route
            path="/*"
            element={
              <ProtectedRoute authenticated={authenticated || DEMO_MODE} authLoading={authLoading && !DEMO_MODE}>
                <PrivateApp state={contextValue} />
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
