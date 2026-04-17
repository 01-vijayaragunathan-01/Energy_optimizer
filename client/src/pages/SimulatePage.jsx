import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FlaskConical, Save } from 'lucide-react';
import toast from 'react-hot-toast';

import AnimatedCounter from '../components/ui/AnimatedCounter.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useAppContext } from '../context/AppContext.jsx';
import { api } from '../utils/api.js';

const STORAGE_KEY = 'tensor26-saved-scenarios';

function metricTone(before, after) {
  if (after < before) return 'success';
  if (after > before) return 'danger';
  return 'neutral';
}

function curveTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="card" style={{ padding: 14 }}>
      <div className="text-secondary" style={{ marginBottom: 8, fontSize: '0.78rem' }}>{label}</div>
      <div className="stack stack--sm">
        {payload.map((item) => (
          <div key={item.dataKey} className="split">
            <span>{item.name}</span>
            <span className="mono" style={{ color: item.color }}>{Number(item.value || 0).toFixed(2)} kW</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SimulatePage() {
  const { user, schedule, handleRefresh } = useAppContext();
  const [scenario, setScenario] = useState({
    outdoor_temp: 38,
    occupancy: 72,
    tariff: 8.5,
    hour: new Date().getHours(),
    weather_condition: 'Clear',
    hvac_efficiency: 1,
    lighting_auto: true,
    schedule_type: 'Weekday',
  });
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [savedScenarios, setSavedScenarios] = useState([]);
  const [applying, setApplying] = useState(false);

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setSavedScenarios(parsed);
        }
      }
    } catch {
      setSavedScenarios([]);
    }
  }, []);

  useEffect(() => {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(savedScenarios));
  }, [savedScenarios]);

  const comparisonCards = useMemo(() => {
    const baseline = result?.baseline || schedule?.baseline || {};
    const simulated = result?.simulated || schedule?.simulated || {};
    return [
      { label: 'Total kWh', before: Number(baseline.total_kwh || 0), after: Number(simulated.total_kwh || 0), suffix: ' kWh' },
      { label: 'HVAC kWh', before: Number(baseline.hvac_kwh || 0), after: Number(simulated.hvac_kwh || 0), suffix: ' kWh' },
      { label: 'Lighting kWh', before: Number(baseline.lighting_kwh || 0), after: Number(simulated.lighting_kwh || 0), suffix: ' kWh' },
      { label: 'Comfort score', before: 7.5, after: Number(simulated.comfort_score || result?.comfort_score || 0), suffix: '' },
      { label: 'Peak demand', before: Number(baseline.peak_demand_kw || 0), after: Number(simulated.peak_demand_kw || 0), suffix: ' kW' },
    ];
  }, [result, schedule]);

  const loadCurve = useMemo(() => {
    const baselineByHour = new Map();
    for (const hourRow of result?.schedule || []) {
      baselineByHour.set(hourRow.hour, {
        simulated: (hourRow.zones || []).reduce((sum, zone) => sum + Number(zone.optimized_kw || 0), 0),
        baseline: (hourRow.zones || []).reduce((sum, zone) => sum + Number(zone.baseline_kw || 0), 0),
      });
    }

    return Array.from({ length: 24 }, (_, hour) => ({
      hour: `${String(hour).padStart(2, '0')}:00`,
      simulated: Number((baselineByHour.get(hour)?.simulated || 0).toFixed(2)),
      baseline: Number((baselineByHour.get(hour)?.baseline || 0).toFixed(2)),
    }));
  }, [result]);

  const bestScenarioId = useMemo(() => {
    if (!savedScenarios.length) return null;
    return [...savedScenarios].sort((a, b) => Number(a.result?.predicted_kwh || Infinity) - Number(b.result?.predicted_kwh || Infinity))[0]?.id;
  }, [savedScenarios]);

  const runSimulation = async () => {
    setRunning(true);
    try {
      const simulation = await api.runSimulation({
        outdoor_temp: Number(scenario.outdoor_temp),
        occupancy: Number(scenario.occupancy),
        tariff: Number(scenario.tariff),
        hour: Number(scenario.hour),
        weather_condition: scenario.weather_condition,
        hvac_efficiency: Number(scenario.hvac_efficiency),
        lighting_auto: scenario.lighting_auto,
        schedule_type: scenario.schedule_type,
      });
      setResult(simulation);
      toast.success(`Simulation completed in ${(Number(simulation.latency_ms || 0) / 1000).toFixed(1)}s`);
    } catch (error) {
      toast.error(error?.message || 'Simulation failed');
    } finally {
      setRunning(false);
    }
  };

  const applyScenario = async () => {
    if (!result) return;
    setApplying(true);
    try {
      await api.applySimulation({ simulation: result });
      toast.success('Scenario schedule applied to live system');
      await handleRefresh?.();
    } catch (error) {
      toast.error(error?.message || 'Failed to apply simulation');
    } finally {
      setApplying(false);
    }
  };

  const saveScenario = () => {
    if (!result) {
      toast.error('Run a simulation first');
      return;
    }
    const entry = {
      id: `${Date.now()}`,
      name: `${scenario.weather_condition} • ${scenario.schedule_type} • ${scenario.outdoor_temp}°C`,
      scenario,
      result,
      savedAt: new Date().toISOString(),
    };
    setSavedScenarios((current) => [entry, ...current].slice(0, 4));
    toast.success('Scenario saved locally');
  };

  return (
    <div className="page-grid">
      <PageHeader
        eyebrow="Scenario engine"
        title="What-If Simulator"
        description="Adjust outdoor conditions, tariffs, occupancy, and equipment efficiency, then compare the optimized outcome against the baseline schedule."
        action={<StatusBadge tone="ai">{result ? `${Number(result.predicted_savings || 0).toFixed(1)} kWh simulated savings` : 'Ready for simulation'}</StatusBadge>}
      />

      <div className="page-grid" style={{ gridTemplateColumns: '340px minmax(0, 1fr)' }}>
        <section className="card section-card">
          <PageHeader
            eyebrow="Section A"
            title="Scenario builder"
            description="Free-form operating conditions for the optimizer."
          />

          <div className="stack">
            <label className="stack stack--sm">
              <span className="text-secondary">Outdoor temperature ({scenario.outdoor_temp}°C)</span>
              <input type="range" min="-5" max="50" value={scenario.outdoor_temp} onChange={(event) => setScenario((current) => ({ ...current, outdoor_temp: event.target.value }))} />
            </label>

            <label className="stack stack--sm">
              <span className="text-secondary">Occupancy level ({scenario.occupancy}%)</span>
              <input type="range" min="0" max="100" value={scenario.occupancy} onChange={(event) => setScenario((current) => ({ ...current, occupancy: event.target.value }))} />
            </label>

            <label className="stack stack--sm">
              <span className="text-secondary">Electricity tariff (₹/kWh)</span>
              <input type="number" value={scenario.tariff} onChange={(event) => setScenario((current) => ({ ...current, tariff: event.target.value }))} />
            </label>

            <label className="stack stack--sm">
              <span className="text-secondary">Time of day</span>
              <input type="number" min="0" max="23" value={scenario.hour} onChange={(event) => setScenario((current) => ({ ...current, hour: event.target.value }))} />
            </label>

            <label className="stack stack--sm">
              <span className="text-secondary">Weather condition</span>
              <select value={scenario.weather_condition} onChange={(event) => setScenario((current) => ({ ...current, weather_condition: event.target.value }))}>
                <option value="Clear">Clear</option>
                <option value="Cloudy">Cloudy</option>
                <option value="Rain">Rain</option>
                <option value="Extreme Heat">Extreme Heat</option>
                <option value="Cold Front">Cold Front</option>
              </select>
            </label>

            <label className="stack stack--sm">
              <span className="text-secondary">HVAC efficiency ({Number(scenario.hvac_efficiency).toFixed(2)}×)</span>
              <input type="range" min="0.5" max="1.5" step="0.05" value={scenario.hvac_efficiency} onChange={(event) => setScenario((current) => ({ ...current, hvac_efficiency: event.target.value }))} />
            </label>

            <label className="split">
              <span className="text-secondary">Lighting automation</span>
              <input type="checkbox" checked={scenario.lighting_auto} onChange={(event) => setScenario((current) => ({ ...current, lighting_auto: event.target.checked }))} style={{ width: 18 }} />
            </label>

            <label className="stack stack--sm">
              <span className="text-secondary">Building occupancy schedule</span>
              <select value={scenario.schedule_type} onChange={(event) => setScenario((current) => ({ ...current, schedule_type: event.target.value }))}>
                <option value="Weekday">Weekday</option>
                <option value="Weekend">Weekend</option>
                <option value="Holiday">Holiday</option>
                <option value="Emergency">Emergency</option>
              </select>
            </label>

            <button type="button" className="btn-primary" disabled={running} onClick={runSimulation}>
              <FlaskConical size={16} />
              {running ? 'Running simulation…' : 'Run Simulation'}
            </button>
          </div>
        </section>

        <section className="card section-card">
          <PageHeader
            eyebrow="Section B"
            title="Simulation results"
            description="Baseline versus scenario-optimized performance under the selected conditions."
            action={
              <div className="inline inline--wrap">
                <button type="button" className="btn-secondary" onClick={saveScenario} disabled={!result}>
                  <Save size={16} />
                  Save scenario
                </button>
                {isAdmin ? (
                  <button type="button" className="btn-primary" onClick={applyScenario} disabled={!result || applying}>
                    {applying ? 'Applying…' : 'Apply this scenario to live system'}
                  </button>
                ) : null}
              </div>
            }
          />

          {result ? (
            <div className="stack stack--lg">
              <div className="page-grid page-grid--cards-5">
                {comparisonCards.map((metric) => (
                  <div key={metric.label} className="card" style={{ padding: 16 }}>
                    <div className="metric-card__label">{metric.label}</div>
                    <div className="text-secondary" style={{ fontSize: '0.76rem' }}>Baseline</div>
                    <div className="mono" style={{ marginTop: 6 }}>{metric.before.toFixed(2)}{metric.suffix}</div>
                    <div className="text-secondary" style={{ fontSize: '0.76rem', marginTop: 12 }}>Simulated</div>
                    <div className="metric-card__value" style={{ marginTop: 4 }}>
                      <AnimatedCounter value={metric.after} decimals={2} suffix={metric.suffix} />
                    </div>
                    <div className="metric-card__subtext">
                      <StatusBadge tone={metricTone(metric.before, metric.after)}>
                        {metric.after < metric.before ? 'Improved' : metric.after > metric.before ? 'Higher than baseline' : 'No change'}
                      </StatusBadge>
                    </div>
                  </div>
                ))}
              </div>

              <div className="card" style={{ padding: 16 }}>
                <div className="nav-font" style={{ fontSize: '0.94rem', marginBottom: 12 }}>24h predicted load curve</div>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={loadCurve}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                    <XAxis dataKey="hour" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                    <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                    <Tooltip content={curveTooltip} />
                    <Legend />
                    <Area type="monotone" dataKey="simulated" name="Simulated schedule" stroke="var(--chart-1)" fill="rgba(0,229,160,0.18)" strokeWidth={2.4} />
                    <Line type="monotone" dataKey="baseline" name="Baseline schedule" stroke="var(--chart-2)" strokeWidth={2} dot={false} strokeDasharray="5 4" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="inline inline--wrap">
                <StatusBadge tone="success">Predicted kWh: {Number(result.predicted_kwh || 0).toFixed(2)}</StatusBadge>
                <StatusBadge tone="success">Predicted savings: {Number(result.predicted_savings || 0).toFixed(2)} kWh</StatusBadge>
                <StatusBadge tone="warning">Predicted savings cost: ₹{Number(result.predicted_savings_cost || 0).toFixed(2)}</StatusBadge>
                <StatusBadge tone="info">Comfort score: {Number(result.comfort_score || 0).toFixed(2)}</StatusBadge>
              </div>
            </div>
          ) : (
            <EmptyState title="No simulation has been run yet" description="Use the scenario builder to send a real what-if request to `/api/simulate/run` and render the returned schedule here." />
          )}
        </section>
      </div>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section C"
          title="Scenario comparison"
          description="Up to four locally saved scenarios, with the lowest-energy option highlighted automatically."
        />

        {savedScenarios.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Scenario</th>
                  <th>Saved</th>
                  <th>Predicted kWh</th>
                  <th>Savings</th>
                  <th>Cost savings</th>
                  <th>Comfort</th>
                </tr>
              </thead>
              <tbody>
                {savedScenarios.map((item) => (
                  <tr key={item.id} style={item.id === bestScenarioId ? { background: 'rgba(0,229,160,0.08)' } : undefined}>
                    <td>
                      <div>{item.name}</div>
                      {item.id === bestScenarioId ? <StatusBadge tone="success">Best scenario</StatusBadge> : null}
                    </td>
                    <td>{new Date(item.savedAt).toLocaleString()}</td>
                    <td className="mono">{Number(item.result?.predicted_kwh || 0).toFixed(2)}</td>
                    <td className="mono">{Number(item.result?.predicted_savings || 0).toFixed(2)} kWh</td>
                    <td className="mono">₹{Number(item.result?.predicted_savings_cost || 0).toFixed(2)}</td>
                    <td className="mono">{Number(item.result?.comfort_score || 0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No saved scenarios yet" description="After running a what-if case, use “Save scenario” to compare up to four local simulation outcomes side by side." />
        )}
      </section>
    </div>
  );
}
