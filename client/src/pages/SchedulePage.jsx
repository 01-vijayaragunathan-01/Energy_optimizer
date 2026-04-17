import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  Bar,
  ComposedChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, ChevronUp, LoaderCircle } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { api } from '../utils/api.js';

const zonePalette = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)'];

function latencyTone(latencyMs) {
  if (latencyMs < 5000) return 'success';
  if (latencyMs <= 8000) return 'warning';
  return 'danger';
}

export default function SchedulePage({ schedule, onReoptimize, optimizing }) {
  const [zoneFilter, setZoneFilter] = useState('all');
  const [scheduleForm, setScheduleForm] = useState({
    target_temp_min: 22,
    target_temp_max: 25,
    occupancy_override: 70,
    tariff: 8.5,
    prioritize_comfort: false,
  });
  const [customLoading, setCustomLoading] = useState(false);
  const [latencyMs, setLatencyMs] = useState(Number(schedule?.latency_ms || 0));
  const [drawerHour, setDrawerHour] = useState(null);
  const [lightingPlan, setLightingPlan] = useState([]);
  const [history, setHistory] = useState([]);
  const [compareSchedule, setCompareSchedule] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [expandedExplainer, setExpandedExplainer] = useState('key_decisions');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getLightingPlan().catch(() => ({ plan: [] })),
      api.getScheduleHistory(12).catch(() => ({ schedules: [] })),
    ]).then(([lighting, scheduleHistory]) => {
      if (!active) return;
      setLightingPlan(Array.isArray(lighting?.plan) ? lighting.plan : []);
      setHistory(Array.isArray(scheduleHistory?.schedules) ? scheduleHistory.schedules : []);
    });
    return () => {
      active = false;
    };
  }, [schedule?.generated_at]);

  useEffect(() => {
    if (!schedule?.parameters) return;
    setScheduleForm((current) => ({
      ...current,
      target_temp_min: schedule.parameters.target_temp_min ?? current.target_temp_min,
      target_temp_max: schedule.parameters.target_temp_max ?? current.target_temp_max,
      occupancy_override: schedule.parameters.occupancy_override_pct ?? current.occupancy_override,
      tariff: schedule.parameters.tariff ?? current.tariff,
      prioritize_comfort: schedule.parameters.prioritize_comfort ?? current.prioritize_comfort,
    }));
    setLatencyMs(Number(schedule?.latency_ms || 0));
  }, [schedule]);

  const zoneList = useMemo(() => {
    const firstHour = schedule?.schedule?.[0]?.zones || [];
    return firstHour.map((zone) => ({ id: zone.zone_id, name: zone.zone_name }));
  }, [schedule]);

  const chartData = useMemo(() => {
    const rows = (schedule?.schedule || []).map((hourRow) => {
      const zones = zoneFilter === 'all'
        ? hourRow.zones || []
        : (hourRow.zones || []).filter((zone) => zone.zone_id === zoneFilter);
      const occupancy = zones.reduce((sum, zone) => sum + Number(zone.occupancy_pct || 0), 0) / Math.max(1, zones.length);
      const energy = zones.reduce((sum, zone) => sum + Number(zone.optimized_kw || 0), 0);
      const compareRow = compareSchedule?.schedule?.find((item) => item.hour === hourRow.hour);
      const compareEnergy = compareRow
        ? (compareRow.zones || [])
            .filter((zone) => zoneFilter === 'all' || zone.zone_id === zoneFilter)
            .reduce((sum, zone) => sum + Number(zone.optimized_kw || 0), 0)
        : null;

      const row = {
        hour: hourRow.hour,
        label: hourRow.time_label,
        predicted_energy: Number(energy.toFixed(2)),
        occupancy_pct: Number(occupancy.toFixed(2)),
      };

      zones.forEach((zone, index) => {
        row[`zone_${zone.zone_id}`] = zone.hvac_setpoint_c;
        row[`zone_color_${zone.zone_id}`] = zonePalette[index % zonePalette.length];
      });

      if (compareEnergy !== null) {
        row.compare_energy = Number(compareEnergy.toFixed(2));
      }

      return row;
    });
    return rows;
  }, [compareSchedule, schedule, zoneFilter]);

  const explanationSections = useMemo(() => {
    const explanation = schedule?.explanation || {};
    return [
      { id: 'key_decisions', title: 'Key decisions this schedule made', content: explanation.key_decisions || [] },
      { id: 'energy_savings_reasoning', title: 'Energy savings reasoning', content: explanation.energy_savings_reasoning || '' },
      { id: 'weather_impact_considered', title: 'Weather impact considered', content: explanation.weather_impact_considered || '' },
      { id: 'occupancy_patterns_used', title: 'Occupancy patterns used', content: explanation.occupancy_patterns_used || '' },
    ];
  }, [schedule]);

  const selectedHourDetail = useMemo(
    () => schedule?.schedule?.find((row) => row.hour === drawerHour) || null,
    [drawerHour, schedule],
  );

  const handleGenerate = async (custom = false) => {
    const payload = custom
      ? {
          ...scheduleForm,
          occupancy_override: Number(scheduleForm.occupancy_override),
          tariff: Number(scheduleForm.tariff),
          target_temp_min: Number(scheduleForm.target_temp_min),
          target_temp_max: Number(scheduleForm.target_temp_max),
        }
      : {};

    const startedAt = Date.now();
    setCustomLoading(true);
    try {
      await onReoptimize(payload);
      setLatencyMs(Date.now() - startedAt);
    } catch (error) {
      toast.error(error?.message || 'Failed to generate schedule');
    } finally {
      setCustomLoading(false);
    }
  };

  const applyLighting = async (zoneId, lighting_pct) => {
    try {
      await api.applyLightingPlan(zoneId, { lighting_pct });
      toast.success(`Lighting plan applied for ${zoneId}`);
    } catch (error) {
      toast.error(error?.message || 'Failed to apply lighting plan');
    }
  };

  const loadHistoricSchedule = async (item) => {
    setScheduleForm((current) => ({
      ...current,
      target_temp_min: item.parameters?.target_temp_min ?? current.target_temp_min,
      target_temp_max: item.parameters?.target_temp_max ?? current.target_temp_max,
      occupancy_override: item.parameters?.occupancy_override_pct ?? current.occupancy_override,
      tariff: item.parameters?.tariff ?? current.tariff,
      prioritize_comfort: item.parameters?.prioritize_comfort ?? current.prioritize_comfort,
    }));
    toast.success('Schedule parameters restored to the form');
  };

  if (!schedule?.schedule?.length) {
    return <div className="card section-card">No schedule available.</div>;
  }

  const totalLightingSavings = lightingPlan.reduce((sum, hourRow) => sum + (hourRow.zones || []).reduce((zoneSum, zone) => zoneSum + Math.max(0, (zone.baseline_lighting_kw || zone.lighting_pct || 0) * 0.1), 0), 0);

  return (
    <div className="page-grid">
      <PageHeader
        eyebrow="Schedule generation"
        title="24h Optimisation Schedule"
        description={`Latest schedule generated ${new Date(schedule.generated_at).toLocaleString()} with live MAPE ${Number(schedule.summary?.mape_pct || 0).toFixed(2)}%.`}
        action={
          <StatusBadge tone={latencyTone(latencyMs || Number(schedule?.latency_ms || 0))}>
            Generated in {((latencyMs || Number(schedule?.latency_ms || 0)) / 1000).toFixed(1)}s
          </StatusBadge>
        }
      />

      <section className="card section-card">
        <PageHeader
          eyebrow="Section A"
          title="Schedule generation controls"
          description={`Last generated at ${new Date(schedule.generated_at).toLocaleString()}`}
          action={
            <button type="button" className="btn-primary" onClick={() => handleGenerate(false)} disabled={optimizing || customLoading}>
              {(optimizing || customLoading) ? <LoaderCircle size={16} className="spin" /> : null}
              Generate New Schedule
            </button>
          }
        />

        <div className="page-grid page-grid--cards-2">
          <label className="stack">
            <span className="text-secondary">Target indoor minimum (°C)</span>
            <input type="number" value={scheduleForm.target_temp_min} onChange={(event) => setScheduleForm((current) => ({ ...current, target_temp_min: event.target.value }))} />
          </label>
          <label className="stack">
            <span className="text-secondary">Target indoor maximum (°C)</span>
            <input type="number" value={scheduleForm.target_temp_max} onChange={(event) => setScheduleForm((current) => ({ ...current, target_temp_max: event.target.value }))} />
          </label>
          <label className="stack">
            <span className="text-secondary">Occupancy override (%)</span>
            <input type="range" min="0" max="100" value={scheduleForm.occupancy_override} onChange={(event) => setScheduleForm((current) => ({ ...current, occupancy_override: event.target.value }))} />
            <span className="mono">{scheduleForm.occupancy_override}%</span>
          </label>
          <label className="stack">
            <span className="text-secondary">Electricity tariff (₹/kWh)</span>
            <input type="number" value={scheduleForm.tariff} onChange={(event) => setScheduleForm((current) => ({ ...current, tariff: event.target.value }))} />
          </label>
        </div>

        <div className="split" style={{ marginTop: 18, flexWrap: 'wrap' }}>
          <label className="inline">
            <input
              type="checkbox"
              checked={scheduleForm.prioritize_comfort}
              onChange={(event) => setScheduleForm((current) => ({ ...current, prioritize_comfort: event.target.checked }))}
              style={{ width: 16 }}
            />
            <span>Prioritise comfort over savings</span>
          </label>
          <button type="button" className="btn-secondary" disabled={customLoading} onClick={() => handleGenerate(true)}>
            Run with custom parameters
          </button>
        </div>
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section B"
          title="24-hour schedule visualisation"
          description="Grouped zone setpoints with predicted draw and occupancy overlays."
        />
        <div className="inline inline--wrap" style={{ marginBottom: 16 }}>
          <StatusBadge tone={Number(schedule.summary?.mape_pct || 0) < 8 ? 'success' : Number(schedule.summary?.mape_pct || 0) <= 12 ? 'warning' : 'danger'}>
            Live MAPE {Number(schedule.summary?.mape_pct || 0).toFixed(2)}%
          </StatusBadge>
          <div className="inline inline--wrap">
            <button type="button" className={`btn-ghost ${zoneFilter === 'all' ? 'is-active' : ''}`} onClick={() => setZoneFilter('all')}>All zones</button>
            {zoneList.map((zone) => (
              <button key={zone.id} type="button" className={`btn-ghost ${zoneFilter === zone.id ? 'is-active' : ''}`} onClick={() => setZoneFilter(zone.id)}>
                {zone.name}
              </button>
            ))}
          </div>
        </div>

        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={chartData}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
            <YAxis yAxisId="left" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} label={{ value: 'Setpoint °C', angle: -90, position: 'insideLeft', fill: 'var(--text-secondary)' }} />
            <YAxis yAxisId="right" orientation="right" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
            <Tooltip />
            <Legend />
            {(zoneFilter === 'all' ? zoneList : zoneList.filter((zone) => zone.id === zoneFilter)).map((zone, index) => (
              <Bar key={zone.id} yAxisId="left" dataKey={`zone_${zone.id}`} fill={zonePalette[index % zonePalette.length]} barSize={14} onClick={(entry) => setDrawerHour(entry.hour)} />
            ))}
            <Area yAxisId="right" type="monotone" dataKey="occupancy_pct" fill="rgba(59,130,246,0.16)" stroke="var(--chart-2)" />
            <Line yAxisId="right" type="monotone" dataKey="predicted_energy" stroke="var(--chart-3)" strokeWidth={2.5} dot={false} />
            {compareSchedule ? <Line yAxisId="right" type="monotone" dataKey="compare_energy" stroke="var(--chart-4)" strokeWidth={2} dot={false} strokeDasharray="5 4" /> : null}
          </ComposedChart>
        </ResponsiveContainer>

        {selectedHourDetail ? (
          <div className="card" style={{ marginTop: 16, padding: 16 }}>
            <div className="split">
              <div className="nav-font">{selectedHourDetail.time_label} detail</div>
              <button type="button" className="btn-ghost" onClick={() => setDrawerHour(null)}>Close</button>
            </div>
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table>
                <thead>
                  <tr>
                    <th>Zone</th>
                    <th>Setpoint</th>
                    <th>Lighting</th>
                    <th>Occupancy</th>
                    <th>Predicted kW</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedHourDetail.zones.map((zone) => (
                    <tr key={zone.zone_id}>
                      <td>{zone.zone_name}</td>
                      <td className="mono">{zone.hvac_setpoint_c}°C</td>
                      <td className="mono">{zone.lighting_pct}%</td>
                      <td className="mono">{zone.occupancy_pct}%</td>
                      <td className="mono">{zone.optimized_kw} kW</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </section>

      <section className="card section-card" style={{ borderLeft: '4px solid var(--accent-purple)' }}>
        <PageHeader eyebrow="Section C" title="AI explainer panel" description="LLM or fallback reasoning behind the schedule." />
        <div className="stack">
          {explanationSections.map((section) => {
            const isOpen = expandedExplainer === section.id;
            return (
              <div key={section.id} className="card" style={{ padding: 14, background: 'var(--bg-surface)' }}>
                <button type="button" className="split" style={{ width: '100%', background: 'transparent', border: 'none', color: 'inherit' }} onClick={() => setExpandedExplainer(isOpen ? '' : section.id)}>
                  <span>{section.title}</span>
                  {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                {isOpen ? (
                  Array.isArray(section.content) ? (
                    <ul style={{ margin: '10px 0 0 18px', color: 'var(--text-secondary)' }}>
                      {section.content.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  ) : (
                    <p className="text-secondary" style={{ marginTop: 10 }}>{section.content}</p>
                  )
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="card section-card">
        <PageHeader eyebrow="Section D" title="Lighting optimisation plan" description="Zone-level lighting actions derived from the latest schedule." />
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Zone</th>
                <th>Current schedule</th>
                <th>Optimised schedule</th>
                <th>Savings (kWh)</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {zoneList.map((zone) => {
                const rows = lightingPlan.flatMap((hourRow) => (hourRow.zones || []).filter((item) => item.zone_id === zone.id));
                const avgLighting = rows.length ? rows.reduce((sum, item) => sum + Number(item.lighting_pct || 0), 0) / rows.length : 0;
                const estimatedSavings = Math.max(0, (100 - avgLighting) * 0.08).toFixed(2);
                return (
                  <tr key={zone.id}>
                    <td>{zone.name}</td>
                    <td className="mono">100%</td>
                    <td className="mono">{avgLighting.toFixed(1)}%</td>
                    <td className="mono">{estimatedSavings}</td>
                    <td><button type="button" className="btn-primary" onClick={() => applyLighting(zone.id, avgLighting.toFixed(0))}>Apply</button></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td />
                <td />
                <td className="mono">{totalLightingSavings.toFixed(2)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section E"
          title="Schedule history"
          description="Load previous parameter sets or compare historical schedules."
          action={
            <button type="button" className="btn-ghost" onClick={() => setHistoryOpen((open) => !open)}>
              {historyOpen ? 'Collapse' : 'Expand'}
            </button>
          }
        />
        {historyOpen ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Generated by</th>
                  <th>Est. savings</th>
                  <th>MAPE</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item._id}>
                    <td>{new Date(item.generated_at).toLocaleString()}</td>
                    <td>{item.source || 'system'}</td>
                    <td className="mono">{item.summary?.kwh_saved || item.savings_kwh || 0} kWh</td>
                    <td className="mono">{Number(item.summary?.mape_pct || 0).toFixed(2)}%</td>
                    <td className="inline">
                      <button type="button" className="btn-ghost" onClick={() => loadHistoricSchedule(item)}>Load</button>
                      <button type="button" className="btn-secondary" onClick={() => setCompareSchedule(item)}>Compare</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
