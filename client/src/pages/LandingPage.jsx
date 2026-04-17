import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Cpu, Radar, ShieldCheck, SunMedium } from 'lucide-react';

import StatusBadge from '../components/ui/StatusBadge.jsx';

export default function LandingPage({ live, kpis, dataSource, authenticated }) {
  const navigate = useNavigate();

  if (authenticated) return <Navigate to="/dashboard" replace />;

  const metrics = [
    { value: Number(kpis?.forecast_accuracy_mape ?? 6.4).toFixed(1), suffix: '%', label: 'MAPE target < 8%' },
    { value: Number(kpis?.savings_pct ?? 18.2).toFixed(1), suffix: '%', label: 'Simulated savings vs baseline' },
    { value: Number(kpis?.efficiency_score ?? 84).toFixed(0), suffix: '/100', label: 'Efficiency score' },
  ];

  const features = [
    { icon: Cpu, title: 'Physics-based optimizer', description: 'The AI engine produces a baseline and an optimized schedule, then computes savings, cost impact, and MAPE from real generated readings.' },
    { icon: Radar, title: 'Realtime operational visibility', description: 'Dashboard, schedule, anomalies, and comfort all update from live APIs plus standardized Socket.IO events.' },
    { icon: ShieldCheck, title: 'Production controls', description: 'Role-based access, audit logging, rate limiting, httpOnly JWT cookies, and admin-safe system actions are wired end to end.' },
    { icon: SunMedium, title: 'Scenario and weather awareness', description: 'Weather, tariff, occupancy, and HVAC efficiency all influence both schedule generation and the what-if simulator.' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)', color: 'var(--text-primary)' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '28px 24px 56px' }}>
        <header className="split" style={{ alignItems: 'center', marginBottom: 42, flexWrap: 'wrap' }}>
          <div className="inline">
            <div className="sidebar__building-mark">
              <Cpu size={20} color="var(--accent-green)" />
            </div>
            <div>
              <div className="nav-font" style={{ fontSize: '1.05rem' }}>TENSOR ’26 PS09</div>
              <div className="text-secondary" style={{ fontSize: '0.82rem' }}>Industrial energy optimisation control room</div>
            </div>
          </div>
          <div className="inline inline--wrap">
            <Link to="/feedback" className="btn-ghost">Public feedback</Link>
            <button type="button" className="btn-ghost" onClick={() => navigate('/login')}>Log in</button>
            <button type="button" className="btn-primary" onClick={() => navigate('/register')}>Create account</button>
          </div>
        </header>

        <section className="page-grid" style={{ gridTemplateColumns: '1.3fr 0.9fr', alignItems: 'stretch' }}>
          <div className="card section-card" style={{ padding: 28 }}>
            <div className="stack stack--lg">
              <StatusBadge tone={dataSource === 'live' ? 'success' : 'warning'}>
                {dataSource === 'live' ? 'Live system connected' : 'Demo fallback active'}
              </StatusBadge>
              <div>
                <div className="text-muted" style={{ fontSize: '0.78rem', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                  Smart Building Energy Optimisation Platform
                </div>
                <h1 className="nav-font" style={{ fontSize: 'clamp(2.8rem, 6vw, 4.6rem)', lineHeight: 1, marginTop: 12 }}>
                  Mission-critical control for a smarter building.
                </h1>
                <p className="text-secondary" style={{ marginTop: 16, maxWidth: 720, fontSize: '1rem', lineHeight: 1.7 }}>
                  Operate live zones, generate AI-backed schedules, validate forecast accuracy, triage anomalies,
                  and run what-if simulations from one industrial dark-mode command centre.
                </p>
              </div>
              <div className="inline inline--wrap">
                <button type="button" className="btn-primary" onClick={() => navigate('/register')}>
                  Enter platform
                  <ArrowRight size={16} />
                </button>
                <button type="button" className="btn-secondary" onClick={() => navigate('/login')}>Operator login</button>
              </div>
            </div>
          </div>

          <div className="page-grid">
            {metrics.map((metric) => (
              <div key={metric.label} className="card section-card" style={{ padding: 22 }}>
                <div className="metric-card__label">{metric.label}</div>
                <div className="metric-card__value mono" style={{ marginTop: 10 }}>
                  {metric.value}{metric.suffix}
                </div>
              </div>
            ))}
          </div>
        </section>

        {live ? (
          <section className="card section-card" style={{ marginTop: 24 }}>
            <div className="page-grid page-grid--cards-4">
              <div>
                <div className="metric-card__label">Outdoor temperature</div>
                <div className="metric-card__value mono">{Number(live.outdoor_temp_c || 0).toFixed(1)}°C</div>
              </div>
              <div>
                <div className="metric-card__label">Current power draw</div>
                <div className="metric-card__value mono">{Number(live.total_kw || 0).toFixed(1)} kW</div>
              </div>
              <div>
                <div className="metric-card__label">Weather source</div>
                <div className="metric-card__value" style={{ fontSize: '1.1rem' }}>{live.weather_source || 'simulated'}</div>
              </div>
              <div>
                <div className="metric-card__label">Tracked zones</div>
                <div className="metric-card__value mono">{Number(kpis?.zone_count || live?.zones?.length || 0)}</div>
              </div>
            </div>
          </section>
        ) : null}

        <section className="page-grid page-grid--cards-2" style={{ marginTop: 24 }}>
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className="card section-card" style={{ padding: 22 }}>
                <div className="inline">
                  <Icon size={18} color="var(--accent-green)" />
                  <div className="nav-font" style={{ fontSize: '0.98rem' }}>{feature.title}</div>
                </div>
                <div className="text-secondary" style={{ marginTop: 12, lineHeight: 1.7 }}>{feature.description}</div>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
