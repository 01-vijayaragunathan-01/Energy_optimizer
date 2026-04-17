import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Gauge, Power, SlidersHorizontal, Thermometer, Users } from 'lucide-react';
import toast from 'react-hot-toast';

import EmptyState from '../components/ui/EmptyState.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useAppContext } from '../context/AppContext.jsx';
import { api } from '../utils/api.js';

const zonePalette = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--accent-teal)'];
const HVAC_MODES = ['Cooling', 'Heating', 'Standby', 'Off'];
const comfortEmoji = {
  hot: '🔥',
  neutral: '✓',
  cold: '❄',
};

function inferHvacMode(zone, liveZone) {
  if (zone?.activeOverride?.hvacMode) return zone.activeOverride.hvacMode;
  const temp = Number(liveZone?.current_temp ?? 0);
  const setpoint = Number(liveZone?.temperature_setpoint ?? 0);
  const occupancy = Number(liveZone?.occupancy_pct ?? 0);

  if (occupancy < 5 && temp === 0 && setpoint === 0) return 'Off';
  if (occupancy < 8) return 'Standby';
  if (temp > setpoint + 0.4) return 'Cooling';
  if (temp < setpoint - 0.4) return 'Heating';
  return 'Standby';
}

function statusToneForMode(mode) {
  if (mode === 'Cooling') return 'info';
  if (mode === 'Heating') return 'warning';
  if (mode === 'Off') return 'danger';
  return 'neutral';
}

function healthStatus(delta) {
  const absolute = Math.abs(Number(delta || 0));
  if (absolute <= 0.7) return { label: 'Optimal', tone: 'success' };
  if (absolute <= 1.8) return { label: 'Drifting', tone: 'warning' };
  return { label: 'Critical', tone: 'danger' };
}

function formatOverride(zone) {
  const override = zone?.activeOverride;
  if (!override) return 'None';
  if (override.durationType === 'permanent') return 'Permanent';
  if (override.expiresAt) return new Date(override.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (override.durationHours) return `${override.durationHours}h`;
  return 'Next event';
}

function ZoneTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="card" style={{ padding: 14, minWidth: 180 }}>
      <div className="text-secondary" style={{ marginBottom: 8, fontSize: '0.78rem' }}>{label}</div>
      <div className="stack stack--sm">
        {payload.map((item) => (
          <div key={item.dataKey} className="split">
            <span>{item.name}</span>
            <span className="mono" style={{ color: item.color }}>{Number(item.value || 0).toFixed(1)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ZoneOverrideModal({ zone, form, onChange, onClose, onSubmit, submitting }) {
  if (!zone) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(10, 13, 18, 0.82)',
        backdropFilter: 'blur(6px)',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        zIndex: 40,
      }}
    >
      <div className="card section-card" style={{ width: '100%', maxWidth: 520 }}>
        <PageHeader
          eyebrow="Admin override"
          title={`${zone.name}`}
          description="Patch the active schedule immediately and broadcast the override to the live system."
          action={<button type="button" className="btn-ghost" onClick={onClose}>Close</button>}
        />

        <div className="stack">
          <label className="stack stack--sm">
            <span className="text-secondary">HVAC mode</span>
            <select value={form.hvacMode} onChange={(event) => onChange('hvacMode', event.target.value)}>
              {HVAC_MODES.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
            </select>
          </label>

          <label className="stack stack--sm">
            <span className="text-secondary">Setpoint (°C)</span>
            <input type="number" min="16" max="32" step="0.5" value={form.setpoint} onChange={(event) => onChange('setpoint', event.target.value)} />
          </label>

          <label className="stack stack--sm">
            <span className="text-secondary">Lighting level ({form.lightingLevel}%)</span>
            <input type="range" min="0" max="100" value={form.lightingLevel} onChange={(event) => onChange('lightingLevel', event.target.value)} />
          </label>

          <label className="stack stack--sm">
            <span className="text-secondary">Duration</span>
            <select value={form.durationType} onChange={(event) => onChange('durationType', event.target.value)}>
              <option value="next_event">Until next scheduled event</option>
              <option value="hours">N hours</option>
              <option value="permanent">Permanent</option>
            </select>
          </label>

          {form.durationType === 'hours' ? (
            <label className="stack stack--sm">
              <span className="text-secondary">Hours</span>
              <input type="number" min="1" max="24" value={form.hours} onChange={(event) => onChange('hours', event.target.value)} />
            </label>
          ) : null}

          <div className="split">
            <StatusBadge tone="warning">Applies instantly via `PATCH /api/zones/:id/override`</StatusBadge>
            <button type="button" className="btn-primary" disabled={submitting} onClick={onSubmit}>
              {submitting ? 'Applying…' : 'Confirm override'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ZonesPage({ live }) {
  const { feedbackSummary, schedule, handleRefresh, user } = useAppContext();
  const [zones, setZones] = useState([]);
  const [historyRows, setHistoryRows] = useState([]);
  const [viewMode, setViewMode] = useState('grid');
  const [metricMode, setMetricMode] = useState('temp');
  const [sortConfig, setSortConfig] = useState({ key: 'zone_id', direction: 'asc' });
  const [overrideTarget, setOverrideTarget] = useState(null);
  const [overrideSubmitting, setOverrideSubmitting] = useState(false);
  const [overrideForm, setOverrideForm] = useState({
    hvacMode: 'Cooling',
    setpoint: 24,
    lightingLevel: 65,
    durationType: 'next_event',
    hours: 2,
  });

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    let active = true;

    Promise.all([
      api.getZones().catch(() => []),
      api.getHistory('all', 6).catch(() => ({ records: [] })),
    ]).then(([zoneRows, zoneHistory]) => {
      if (!active) return;
      setZones(Array.isArray(zoneRows) ? zoneRows : []);
      setHistoryRows(Array.isArray(zoneHistory?.records) ? zoneHistory.records : []);
    });

    return () => {
      active = false;
    };
  }, []);

  const comfortByZone = useMemo(
    () => Object.fromEntries((feedbackSummary || []).map((row) => [row.zoneKey, row])),
    [feedbackSummary],
  );

  const liveByZone = useMemo(
    () => Object.fromEntries((live?.zones || []).map((zone) => [zone.zone_id, zone])),
    [live],
  );

  const scheduleByZone = useMemo(() => {
    const map = {};
    for (const hourRow of schedule?.schedule || []) {
      for (const zone of hourRow.zones || []) {
        if (!map[zone.zone_id]) {
          map[zone.zone_id] = {
            optimized: 0,
            baseline: 0,
            currentSetpoint: zone.hvac_setpoint_c,
          };
        }
        map[zone.zone_id].optimized += Number(zone.optimized_kw || 0);
        map[zone.zone_id].baseline += Number(zone.baseline_kw || 0);
      }
    }
    return map;
  }, [schedule]);

  const enrichedZones = useMemo(() => zones.map((zone) => {
    const liveZone = liveByZone[zone.zone_id] || {};
    const feedback = comfortByZone[zone.zone_id];
    const summary = scheduleByZone[zone.zone_id] || {};
    const delta = Number((Number(liveZone.current_temp || 0) - Number(liveZone.temperature_setpoint || summary.currentSetpoint || 0)).toFixed(1));
    const mode = inferHvacMode(zone, liveZone);
    const zoneSavingsPct = summary.baseline ? Number((((summary.baseline - summary.optimized) / summary.baseline) * 100).toFixed(1)) : 0;
    const happiness = Number(feedback?.happiness || 0);
    const comfortScore = Number(((happiness / 100) * 9 + 1).toFixed(1));
    const dominant = feedback?.dominant === 'too_hot' ? 'hot' : feedback?.dominant === 'too_cold' ? 'cold' : 'neutral';
    return {
      ...zone,
      liveZone,
      mode,
      delta,
      status: healthStatus(delta),
      zoneSavingsPct,
      comfortScore,
      comfortLabel: feedback?.totalVotes ? `${comfortEmoji[dominant]} ${comfortScore}` : '—',
      votes: feedback?.totalVotes || 0,
      overrideLabel: formatOverride(zone),
    };
  }), [comfortByZone, liveByZone, scheduleByZone, zones]);

  const chartData = useMemo(() => {
    const records = historyRows.slice(-24);
    return records.map((record, index) => {
      const timestamp = record.timestamp || new Date(Date.now() - (records.length - index) * 15 * 60 * 1000).toISOString();
      const row = {
        timestamp,
        label: new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      enrichedZones.forEach((zone) => {
        const historyZone = record?.zones?.[zone.zone_id] || {};
        if (metricMode === 'temp') {
          row[zone.zone_id] = Number(historyZone.temp_c ?? zone.liveZone.current_temp ?? 0);
          row[`${zone.zone_id}_setpoint`] = Number(zone.liveZone.temperature_setpoint ?? scheduleByZone[zone.zone_id]?.currentSetpoint ?? 0);
        } else if (metricMode === 'power') {
          row[zone.zone_id] = Number(historyZone.kw ?? zone.liveZone.current_kw ?? 0);
        } else {
          row[zone.zone_id] = Number(historyZone.occupancy_pct ?? zone.liveZone.occupancy_pct ?? 0);
        }
      });

      return row;
    });
  }, [enrichedZones, historyRows, metricMode, scheduleByZone]);

  const sortedZones = useMemo(() => {
    const rows = [...enrichedZones];
    rows.sort((a, b) => {
      const direction = sortConfig.direction === 'asc' ? 1 : -1;
      const left = sortConfig.key === 'status'
        ? a.status.label
        : sortConfig.key === 'comfortScore'
          ? a.comfortScore
          : sortConfig.key === 'override'
            ? a.overrideLabel
            : a[sortConfig.key] ?? a.liveZone?.[sortConfig.key] ?? '';
      const right = sortConfig.key === 'status'
        ? b.status.label
        : sortConfig.key === 'comfortScore'
          ? b.comfortScore
          : sortConfig.key === 'override'
            ? b.overrideLabel
            : b[sortConfig.key] ?? b.liveZone?.[sortConfig.key] ?? '';

      if (typeof left === 'number' && typeof right === 'number') return (left - right) * direction;
      return String(left).localeCompare(String(right)) * direction;
    });
    return rows;
  }, [enrichedZones, sortConfig]);

  const openOverride = (zone) => {
    setOverrideTarget(zone);
    setOverrideForm({
      hvacMode: zone.activeOverride?.hvacMode || inferHvacMode(zone, zone.liveZone),
      setpoint: zone.activeOverride?.setpoint ?? zone.liveZone.temperature_setpoint ?? 24,
      lightingLevel: zone.activeOverride?.lightingLevel ?? 65,
      durationType: zone.activeOverride?.durationType || 'next_event',
      hours: zone.activeOverride?.durationHours || 2,
    });
  };

  const submitOverride = async () => {
    if (!overrideTarget) return;
    setOverrideSubmitting(true);
    try {
      const response = await api.overrideZone(overrideTarget._id, {
        hvacMode: overrideForm.hvacMode,
        setpoint: Number(overrideForm.setpoint),
        lightingLevel: Number(overrideForm.lightingLevel),
        durationType: overrideForm.durationType,
        hours: Number(overrideForm.hours),
      });

      setZones((current) => current.map((zone) => (zone._id === response?.zone?._id ? response.zone : zone)));
      toast.success(`Override applied to ${overrideTarget.name}`);
      setOverrideTarget(null);
      await handleRefresh?.();
    } catch (error) {
      toast.error(error?.message || 'Failed to apply override');
    } finally {
      setOverrideSubmitting(false);
    }
  };

  const totalSavings = enrichedZones.reduce((sum, zone) => sum + Number(zone.zoneSavingsPct || 0), 0) / Math.max(1, enrichedZones.length);

  return (
    <div className="page-grid">
      <PageHeader
        eyebrow="Zone operations"
        title="Zone Control Panel"
        description="Live temperature, occupancy, comfort, and admin override controls for every tracked zone."
        action={
          <div className="inline inline--wrap">
            <StatusBadge tone={totalSavings >= 10 ? 'success' : 'warning'}>Avg savings {totalSavings.toFixed(1)}%</StatusBadge>
            <StatusBadge tone={isAdmin ? 'info' : 'neutral'}>{user?.role || 'viewer'}</StatusBadge>
          </div>
        }
      />

      <section className="card section-card">
        <PageHeader
          eyebrow="Section A"
          title="Live zone grid"
          description="Each zone card shows operational state, comfort score, and override status."
          action={
            <div className="inline inline--wrap">
              <button type="button" className={`btn-ghost ${viewMode === 'grid' ? 'is-active' : ''}`} onClick={() => setViewMode('grid')}>Grid View</button>
              <button type="button" className={`btn-ghost ${viewMode === 'table' ? 'is-active' : ''}`} onClick={() => setViewMode('table')}>Table View</button>
            </div>
          }
        />

        {viewMode === 'grid' ? (
          <div className="page-grid page-grid--cards-3">
            {enrichedZones.map((zone) => (
              <div key={zone._id} className="card" style={{ padding: 18 }}>
                {zone.activeOverride ? (
                  <div style={{ marginBottom: 12, padding: 10, borderRadius: 10, background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.24)' }}>
                    <div className="nav-font" style={{ fontSize: '0.84rem', color: 'var(--accent-amber)' }}>Admin override active</div>
                    <div className="text-secondary" style={{ marginTop: 4, fontSize: '0.76rem' }}>
                      Expires {zone.activeOverride.expiresAt ? new Date(zone.activeOverride.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'with current policy'}
                    </div>
                  </div>
                ) : null}

                <div className="split" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <div className="nav-font" style={{ fontSize: '1rem' }}>{zone.name}</div>
                    <div className="text-secondary" style={{ marginTop: 4, fontSize: '0.78rem' }}>
                      {zone.zone_id} • Floor {zone.floor}
                    </div>
                  </div>
                  <StatusBadge tone={zone.status.tone}>{zone.status.label}</StatusBadge>
                </div>

                <div className="page-grid page-grid--cards-2" style={{ marginTop: 16, gap: 12 }}>
                  <div className="card" style={{ padding: 12, background: 'var(--bg-surface)' }}>
                    <div className="inline"><Thermometer size={14} color="var(--accent-teal)" /><span className="text-secondary">Current temp</span></div>
                    <div className="mono" style={{ marginTop: 8, fontSize: '1.1rem' }}>{Number(zone.liveZone.current_temp || 0).toFixed(1)}°C</div>
                  </div>
                  <div className="card" style={{ padding: 12, background: 'var(--bg-surface)' }}>
                    <div className="inline"><Users size={14} color="var(--accent-blue)" /><span className="text-secondary">Occupancy</span></div>
                    <div className="mono" style={{ marginTop: 8, fontSize: '1.1rem' }}>{Number(zone.liveZone.occupancy_pct || 0).toFixed(0)}%</div>
                  </div>
                  <div className="card" style={{ padding: 12, background: 'var(--bg-surface)' }}>
                    <div className="inline"><Power size={14} color="var(--accent-green)" /><span className="text-secondary">Power draw</span></div>
                    <div className="mono" style={{ marginTop: 8, fontSize: '1.1rem' }}>{Number(zone.liveZone.current_kw || 0).toFixed(1)} kW</div>
                  </div>
                  <div className="card" style={{ padding: 12, background: 'var(--bg-surface)' }}>
                    <div className="inline"><Gauge size={14} color="var(--accent-purple)" /><span className="text-secondary">Comfort</span></div>
                    <div className="mono" style={{ marginTop: 8, fontSize: '1.1rem' }}>{zone.comfortLabel}</div>
                  </div>
                </div>

                <div className="stack stack--sm" style={{ marginTop: 16 }}>
                  <div className="split"><span className="text-secondary">HVAC mode</span><StatusBadge tone={statusToneForMode(zone.mode)}>{zone.mode}</StatusBadge></div>
                  <div className="split"><span className="text-secondary">Current setpoint</span><span className="mono">{Number(zone.liveZone.temperature_setpoint || scheduleByZone[zone.zone_id]?.currentSetpoint || 0).toFixed(1)}°C</span></div>
                  <div className="split"><span className="text-secondary">Savings vs baseline</span><span className="mono" style={{ color: 'var(--accent-green)' }}>{zone.zoneSavingsPct.toFixed(1)}%</span></div>
                </div>

                {isAdmin ? (
                  <button type="button" className="btn-primary" style={{ marginTop: 16, width: '100%' }} onClick={() => openOverride(zone)}>
                    <SlidersHorizontal size={16} />
                    Override
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {[
                    ['zone_id', 'Zone'],
                    ['temp', 'Temp'],
                    ['setpoint', 'Setpoint'],
                    ['delta', 'Δ'],
                    ['occupancy', 'Occupancy'],
                    ['power', 'Power'],
                    ['mode', 'Mode'],
                    ['comfortScore', 'Comfort'],
                    ['override', 'Last Override'],
                    ['status', 'Status'],
                  ].map(([key, label]) => (
                    <th key={key}>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ minHeight: 'unset', padding: 0, border: 'none' }}
                        onClick={() => setSortConfig((current) => ({
                          key,
                          direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
                        }))}
                      >
                        {label}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedZones.map((zone) => (
                  <tr key={zone._id}>
                    <td>{zone.name}</td>
                    <td className="mono">{Number(zone.liveZone.current_temp || 0).toFixed(1)}°C</td>
                    <td className="mono">{Number(zone.liveZone.temperature_setpoint || scheduleByZone[zone.zone_id]?.currentSetpoint || 0).toFixed(1)}°C</td>
                    <td className="mono">{zone.delta.toFixed(1)}°C</td>
                    <td className="mono">{Number(zone.liveZone.occupancy_pct || 0).toFixed(0)}%</td>
                    <td className="mono">{Number(zone.liveZone.current_kw || 0).toFixed(1)} kW</td>
                    <td><StatusBadge tone={statusToneForMode(zone.mode)}>{zone.mode}</StatusBadge></td>
                    <td className="mono">{zone.comfortScore ? zone.comfortScore.toFixed(1) : '—'}</td>
                    <td>{zone.overrideLabel}</td>
                    <td><StatusBadge tone={zone.status.tone}>{zone.status.label}</StatusBadge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section B"
          title="Zone comparison chart"
          description="Compare the last six hours of temperature, power draw, or occupancy to spot drift before it becomes an anomaly."
          action={
            <div className="inline inline--wrap">
              <button type="button" className={`btn-ghost ${metricMode === 'temp' ? 'is-active' : ''}`} onClick={() => setMetricMode('temp')}>Show temp</button>
              <button type="button" className={`btn-ghost ${metricMode === 'power' ? 'is-active' : ''}`} onClick={() => setMetricMode('power')}>Show power draw</button>
              <button type="button" className={`btn-ghost ${metricMode === 'occupancy' ? 'is-active' : ''}`} onClick={() => setMetricMode('occupancy')}>Show occupancy</button>
            </div>
          }
        />
        {chartData.length ? (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={chartData}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
              <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
              <Tooltip content={<ZoneTooltip />} />
              <Legend />
              {enrichedZones.map((zone, index) => (
                <Line
                  key={zone.zone_id}
                  type="monotone"
                  dataKey={zone.zone_id}
                  name={zone.zone_id}
                  stroke={zonePalette[index % zonePalette.length]}
                  strokeWidth={2}
                  dot={false}
                />
              ))}
              {metricMode === 'temp' ? enrichedZones.map((zone, index) => (
                <Line
                  key={`${zone.zone_id}-setpoint`}
                  type="monotone"
                  dataKey={`${zone.zone_id}_setpoint`}
                  name={`${zone.zone_id} setpoint`}
                  stroke={zonePalette[index % zonePalette.length]}
                  strokeDasharray="4 4"
                  strokeWidth={1.4}
                  dot={false}
                />
              )) : null}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <EmptyState title="Zone trend history is still loading" description="The comparison chart reads from the AI history endpoint and becomes more useful as the simulated building runs." />
        )}
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section C"
          title="Zone health matrix"
          description="Sortable operational table for operators who prefer scan-speed over cards."
        />
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Zone</th>
                <th>Temp</th>
                <th>Setpoint</th>
                <th>Δ</th>
                <th>Occupancy</th>
                <th>Power</th>
                <th>Mode</th>
                <th>Comfort</th>
                <th>Last Override</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {sortedZones.map((zone) => (
                <tr key={`${zone._id}-matrix`}>
                  <td>{zone.zone_id} • {zone.name}</td>
                  <td className="mono">{Number(zone.liveZone.current_temp || 0).toFixed(1)}°C</td>
                  <td className="mono">{Number(zone.liveZone.temperature_setpoint || scheduleByZone[zone.zone_id]?.currentSetpoint || 0).toFixed(1)}°C</td>
                  <td className="mono">{zone.delta.toFixed(1)}°C</td>
                  <td className="mono">{Number(zone.liveZone.occupancy_pct || 0).toFixed(0)}%</td>
                  <td className="mono">{Number(zone.liveZone.current_kw || 0).toFixed(1)} kW</td>
                  <td><StatusBadge tone={statusToneForMode(zone.mode)}>{zone.mode}</StatusBadge></td>
                  <td className="mono">{zone.comfortScore ? zone.comfortScore.toFixed(1) : '—'}</td>
                  <td>{zone.overrideLabel}</td>
                  <td><StatusBadge tone={zone.status.tone}>{zone.status.label}</StatusBadge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ZoneOverrideModal
        zone={overrideTarget}
        form={overrideForm}
        onChange={(key, value) => setOverrideForm((current) => ({ ...current, [key]: value }))}
        onClose={() => setOverrideTarget(null)}
        onSubmit={submitOverride}
        submitting={overrideSubmitting}
      />
    </div>
  );
}
