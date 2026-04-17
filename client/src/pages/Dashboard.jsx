import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BrainCircuit,
  CloudSun,
  LayoutGrid,
  RefreshCw,
  Wind,
} from 'lucide-react';

import AnimatedCounter from '../components/ui/AnimatedCounter.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { BUILDING_BENCHMARKS } from '../constants/buildingBenchmarks.js';
import { api } from '../utils/api.js';

const eventIcons = {
  anomaly_detected: AlertTriangle,
  comfort_adjustment: BrainCircuit,
  schedule_updated: RefreshCw,
  adaptation_event: Activity,
};

const weatherIcons = {
  Clear: '☀',
  Cloudy: '☁',
  Rain: '☂',
  'Extreme Heat': '🔥',
  'Cold Front': '❄',
};

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  const actual = payload.find((item) => item.dataKey === 'actual_kwh')?.value ?? 0;
  const baseline = payload.find((item) => item.dataKey === 'baseline_kwh')?.value ?? 0;
  const delta = baseline - actual;

  return (
    <div className="card" style={{ padding: 14, background: 'var(--bg-surface)', minWidth: 180 }}>
      <div className="text-secondary" style={{ marginBottom: 8, fontSize: '0.8rem' }}>{label}</div>
      <div className="stack stack--sm">
        <div className="split"><span>Actual</span><span className="mono">{Number(actual).toFixed(2)} kWh</span></div>
        <div className="split"><span>Baseline</span><span className="mono">{Number(baseline).toFixed(2)} kWh</span></div>
        <div className="split"><span>Savings</span><span className="mono" style={{ color: delta >= 0 ? 'var(--accent-green)' : 'var(--accent-red)' }}>{delta.toFixed(2)} kWh</span></div>
      </div>
    </div>
  );
}

function KpiCard({ label, value, suffix, tone = 'success', subtext, delta }) {
  const deltaPositive = delta >= 0;
  return (
    <section className="card section-card card-entrance">
      <div className="metric-card__label">{label}</div>
      <div className="metric-card__value">
        <AnimatedCounter value={value} decimals={suffix?.includes('%') ? 2 : 1} suffix={suffix || ''} />
      </div>
      <div className="metric-card__subtext split">
        <span>{subtext}</span>
        {typeof delta === 'number' ? (
          <StatusBadge tone={tone}>
            {deltaPositive ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
            {Math.abs(delta).toFixed(2)}%
          </StatusBadge>
        ) : null}
      </div>
    </section>
  );
}

export default function Dashboard({
  live,
  kpis,
  schedule,
  history,
  dataSource,
  feedbackSummary,
  adaptations,
  eventFeed = [],
}) {
  const [energySeries, setEnergySeries] = useState([]);
  const [occupancyPattern, setOccupancyPattern] = useState(null);
  const [weatherToday, setWeatherToday] = useState(null);
  const [selectedHeatCell, setSelectedHeatCell] = useState(null);
  const [feedVisible, setFeedVisible] = useState(50);

  useEffect(() => {
    let active = true;

    Promise.all([
      api.getEnergySeries(24, 'all').catch(() => ({ points: [] })),
      api.getOccupancyPattern(168).catch(() => null),
      api.getWeatherToday().catch(() => null),
    ]).then(([energy, occupancy, weather]) => {
      if (!active) return;
      setEnergySeries(Array.isArray(energy?.points) ? energy.points : []);
      setOccupancyPattern(occupancy);
      setWeatherToday(weather);
    });

    return () => {
      active = false;
    };
  }, []);

  const derivedEnergySeries = useMemo(() => {
    const records = Array.isArray(history?.records) ? history.records : [];
    if (!records.length) return [];

    const baselineByHour = new Map();
    for (const hourRow of schedule?.schedule || []) {
      const baseline = (hourRow.zones || []).reduce((sum, zone) => sum + Number(zone?.baseline_kw || 0), 0);
      baselineByHour.set(hourRow.hour, Number(baseline.toFixed(2)));
    }

    const last24 = records.slice(-24);
    return last24.map((record) => {
      const ts = new Date(record.timestamp);
      const hour = Number.isFinite(Number(record.hour)) ? Number(record.hour) : ts.getHours();
      const actual = Object.values(record?.zones || {}).reduce((sum, zoneData) => sum + Number(zoneData?.kw || 0), 0);
      const baseline = baselineByHour.get(hour) || 0;

      return {
        timestamp: ts.toISOString(),
        hour,
        actual_kwh: Number(actual.toFixed(2)),
        baseline_kwh: Number(baseline.toFixed(2)),
        savings_kwh: Number((baseline - actual).toFixed(2)),
      };
    });
  }, [history, schedule]);

  const energyHistory = useMemo(() => {
    const series = energySeries.length ? energySeries : derivedEnergySeries;
    return series.map((point) => ({
      ...point,
      label: new Date(point.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }));
  }, [derivedEnergySeries, energySeries]);

  const coerceFinite = (value, fallback = null) => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : fallback;
  };

  const liveZoneTotalKw = useMemo(
    () => {
      const zones = Array.isArray(live?.zones) ? live.zones : [];
      if (!zones.length) return null;
      return zones.reduce((sum, zone) => sum + Number(zone?.current_kw || 0), 0);
    },
    [live],
  );

  const history24hTotalKwh = useMemo(() => {
    const records = Array.isArray(history?.records) ? history.records : [];
    if (!records.length) return null;

    const now = Date.now();
    return records.reduce((sum, record) => {
      const ts = Date.parse(record?.timestamp || '');
      if (!Number.isFinite(ts) || now - ts > 24 * 3600_000) return sum;

      const zoneTotal = Object.values(record?.zones || {}).reduce(
        (zoneSum, zoneData) => zoneSum + Number(zoneData?.kw || 0),
        0,
      );
      return sum + zoneTotal;
    }, 0);
  }, [history]);

  const latestHistoryKw = useMemo(() => {
    const records = Array.isArray(history?.records) ? history.records : [];
    const last = records.at(-1);
    if (!last) return null;
    return Object.values(last?.zones || {}).reduce((sum, zoneData) => sum + Number(zoneData?.kw || 0), 0);
  }, [history]);

  const liveConsumption = coerceFinite(live?.total_kw)
    ?? coerceFinite(liveZoneTotalKw)
    ?? coerceFinite(latestHistoryKw)
    ?? coerceFinite(kpis?.current_power_draw_kw)
    ?? 0;
  const totalEnergy = coerceFinite(kpis?.today_energy_used_kwh)
    ?? coerceFinite(kpis?.total_kwh_24h)
    ?? coerceFinite(history24hTotalKwh)
    ?? 0;
  const savingsPct = Number(kpis?.savings_pct ?? schedule?.summary?.pct_saved ?? 0);
  const predictedSavings = Number(kpis?.predicted_savings_today_kwh ?? schedule?.summary?.kwh_saved ?? 0);
  const predictedSavingsCost = Number(kpis?.predicted_savings_today_cost_inr ?? schedule?.summary?.cost_saved_inr ?? 0);
  const mape = Number(kpis?.forecast_accuracy_mape ?? kpis?.mape ?? schedule?.summary?.mape_pct ?? 0);

  const benchmarkData = useMemo(() => {
    const annualisedKwhPerM2 = totalEnergy > 0 ? Number(((totalEnergy * 365) / 5000).toFixed(1)) : null;
    return BUILDING_BENCHMARKS.map((item) => {
      if (!item.name.includes('Your Building')) return item;
      return {
        ...item,
        annual_kwh_per_m2: annualisedKwhPerM2,
        reduction_pct: Number.isFinite(savingsPct) ? savingsPct : 0,
      };
    });
  }, [savingsPct, totalEnergy]);

  const occupancyRows = occupancyPattern?.matrix || [];
  const feedItems = [...eventFeed, ...(Array.isArray(adaptations) ? adaptations.map((item) => ({
    id: item._id,
    type: item.type || 'adaptation_event',
    zone: item.zone_id || item.zoneKey,
    description: item.message || item.payload?.reason,
    timestamp: item.timestamp,
  })) : [])]
    .filter(Boolean)
    .slice(0, feedVisible);

  const weatherForecast = weatherToday?.forecast || schedule?.schedule?.map((hourRow) => ({
    hour: hourRow.hour,
    temp: hourRow.zones?.[0]?.outdoor_temp_c,
    condition: 'Clear',
  })) || [];

  return (
    <div className="page-grid">
      <PageHeader
        eyebrow="Live command centre"
        title="Mission-critical building operations"
        description={`Realtime command view for load, savings, occupancy, and adaptive control${dataSource === 'demo' ? ' (demo fallback active)' : ''}.`}
      />

      <div className="page-grid page-grid--cards-5">
        <KpiCard label="Current Power Draw" value={liveConsumption} suffix=" kW" subtext="Live socket-driven demand" />
        <KpiCard label="Today's Energy Used" value={totalEnergy} suffix=" kWh" subtext="Cumulative across all zones" />
        <KpiCard label="Baseline Comparison" value={savingsPct} suffix="%" delta={savingsPct} tone={savingsPct >= 0 ? 'success' : 'danger'} subtext="Versus non-optimised baseline" />
        <KpiCard label="Predicted Savings Today" value={predictedSavings} suffix=" kWh" subtext={`₹${predictedSavingsCost.toFixed(0)} estimated cost saved`} />
        <KpiCard label="Forecast Accuracy" value={mape} suffix="%" tone={mape < 8 ? 'success' : mape <= 12 ? 'warning' : 'danger'} subtext="Target MAPE < 8%" />
      </div>

      <div className="page-grid page-grid--cards-2" style={{ alignItems: 'start' }}>
        <section className="card section-card">
          <PageHeader
            eyebrow="Section B"
            title="Live vs Baseline"
            description="Last 24 hours of actual energy versus the baseline schedule."
          />
          {energyHistory.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={energyHistory}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                <Tooltip content={<ChartTooltip />} />
                <Area type="monotone" dataKey="actual_kwh" stroke="var(--chart-1)" fill="rgba(0,229,160,0.2)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="baseline_kwh" stroke="var(--chart-2)" fill="rgba(59,130,246,0.08)" strokeDasharray="5 4" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="Energy history is still loading" description="The area chart will populate from `/api/energy/history?hours=24` once recent readings are available." />
          )}
        </section>

        <section className="card section-card">
          <PageHeader
            eyebrow="Section F"
            title="Real-time Adaptation Feed"
            description="Newest optimisation and anomaly events at the top."
            action={
              <button type="button" className="btn-ghost" onClick={() => setFeedVisible(0)}>
                Clear
              </button>
            }
          />
          <div className="stack scroll-panel" style={{ maxHeight: 320 }}>
            {feedItems.length ? feedItems.map((item) => {
              const Icon = eventIcons[item.type] || Activity;
              return (
                <div key={item.id || `${item.type}:${item.timestamp}`} className="card" style={{ padding: 14 }}>
                  <div className="split" style={{ alignItems: 'flex-start' }}>
                    <div className="inline">
                      <Icon size={16} color="var(--accent-green)" />
                      <div>
                        <div style={{ fontWeight: 700 }}>{item.description || 'Realtime event received'}</div>
                        <div className="text-secondary" style={{ fontSize: '0.78rem', marginTop: 4 }}>
                          {item.zone ? `Zone ${item.zone}` : 'Whole building'} • {new Date(item.timestamp).toLocaleString()}
                        </div>
                      </div>
                    </div>
                    {item.type === 'anomaly_detected' ? <span className="pulse-alert" /> : null}
                  </div>
                </div>
              );
            }) : (
              <EmptyState title="No adaptation events yet" description="Schedule updates, anomaly detections, and comfort adjustments will appear here as soon as they are emitted." />
            )}
          </div>
        </section>
      </div>

      <div className="page-grid page-grid--cards-2">
        <section className="card section-card">
          <PageHeader
            eyebrow="Section C"
            title="Simulated vs Industry Benchmarks"
            description="Judges can compare the platform’s simulated reduction profile against published smart-building benchmarks."
          />
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={benchmarkData} layout="vertical" margin={{ left: 20, right: 20 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis type="number" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={130} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
              <Tooltip content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload;
                return (
                  <div className="card" style={{ padding: 14 }}>
                    <div className="nav-font" style={{ fontSize: '0.92rem' }}>{row.name}</div>
                    <div className="text-secondary" style={{ marginTop: 6, fontSize: '0.78rem' }}>{row.source}</div>
                    <div className="mono" style={{ marginTop: 8 }}>{row.annual_kwh_per_m2 ?? '—'} kWh/m²</div>
                    <div className="mono" style={{ marginTop: 4 }}>{row.reduction_pct ?? 0}% reduction</div>
                  </div>
                );
              }} />
              <Bar dataKey="reduction_pct" radius={[0, 10, 10, 0]}>
                {benchmarkData.map((entry) => (
                  <Cell key={entry.name} fill={entry.name.includes('Your Building') ? 'var(--chart-1)' : 'var(--chart-2)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </section>

        <section className="card section-card">
          <PageHeader
            eyebrow="Section D"
            title="Occupancy Heatmap"
            description="24-hour occupancy averages across tracked zones."
          />
          {occupancyRows.length ? (
            <div className="stack stack--sm">
              <div style={{ display: 'grid', gridTemplateColumns: '120px repeat(24, minmax(0, 1fr))', gap: 4 }}>
                <div />
                {Array.from({ length: 24 }, (_, hour) => (
                  <div key={hour} className="text-secondary" style={{ fontSize: '0.7rem', textAlign: 'center' }}>
                    {hour}
                  </div>
                ))}
                {occupancyRows.map((row) => (
                  <Fragment key={row.zone_id}>
                    <div key={`${row.zone_id}-label`} className="text-secondary" style={{ fontSize: '0.75rem', paddingTop: 3 }}>{row.zone_name}</div>
                    {row.hours.map((value, hour) => (
                      <button
                        key={`${row.zone_id}-${hour}`}
                        type="button"
                        onClick={() => setSelectedHeatCell({ zone: row.zone_name, hour, value })}
                        style={{
                          height: 22,
                          borderRadius: 6,
                          border: '1px solid var(--border)',
                          background: `rgba(0, 229, 160, ${Math.max(0.08, Number(value || 0) / 100)})`,
                        }}
                      />
                    ))}
                  </Fragment>
                ))}
              </div>
              {selectedHeatCell ? (
                <StatusBadge tone="info">
                  <LayoutGrid size={14} />
                  {selectedHeatCell.zone} at {String(selectedHeatCell.hour).padStart(2, '0')}:00 — occupancy {selectedHeatCell.value}%
                </StatusBadge>
              ) : null}
            </div>
          ) : (
            <EmptyState title="Occupancy pattern unavailable" description="The heatmap reads from `/api/live/occupancy-pattern` and will populate once the reading collection has enough recent samples." />
          )}
        </section>
      </div>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section E"
          title="Weather Impact Strip"
          description="Hourly outdoor conditions and estimated HVAC pressure for the rest of the day."
        />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 10 }}>
          {weatherForecast.slice(0, 12).map((hourRow) => {
            const impactKw = Number((((Number(hourRow.temp) || 0) - 24) * 0.35).toFixed(1));
            return (
              <div key={hourRow.hour} className="card" style={{ padding: 14, background: 'var(--bg-surface)' }}>
                <div className="split">
                  <div className="nav-font" style={{ fontSize: '0.86rem' }}>{String(hourRow.hour).padStart(2, '0')}:00</div>
                  <span style={{ fontSize: '1.1rem' }}>{weatherIcons[hourRow.condition] || '☁'}</span>
                </div>
                <div className="mono" style={{ fontSize: '1rem', marginTop: 10 }}>{hourRow.temp}°C</div>
                <div className="text-secondary" style={{ marginTop: 6, fontSize: '0.76rem' }}>{hourRow.condition}</div>
                <div className="mono" style={{ marginTop: 10, color: impactKw >= 0 ? 'var(--accent-amber)' : 'var(--accent-green)' }}>
                  {impactKw >= 0 ? '+' : ''}{impactKw} kW
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Field status"
          title="Operational signals"
          description="Live cross-check of weather source, occupant feedback coverage, and current optimisation mode."
        />
        <div className="page-grid page-grid--cards-3">
          <div className="card" style={{ padding: 18 }}>
            <div className="inline"><CloudSun size={16} color="var(--accent-teal)" /><strong>Weather feed</strong></div>
            <div className="text-secondary" style={{ marginTop: 10 }}>{weatherToday?.source || live?.weather_source || 'simulated'}</div>
          </div>
          <div className="card" style={{ padding: 18 }}>
            <div className="inline"><Wind size={16} color="var(--accent-blue)" /><strong>Comfort votes</strong></div>
            <div className="text-secondary" style={{ marginTop: 10 }}>{feedbackSummary?.reduce((sum, row) => sum + Number(row.totalVotes || 0), 0) || 0} votes in last hour</div>
          </div>
          <div className="card" style={{ padding: 18 }}>
            <div className="inline"><Activity size={16} color="var(--accent-green)" /><strong>Optimisation mode</strong></div>
            <div className="text-secondary" style={{ marginTop: 10 }}>{schedule?.weather_source || dataSource || 'live'} schedule active</div>
          </div>
        </div>
      </section>
    </div>
  );
}
