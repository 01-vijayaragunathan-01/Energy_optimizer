import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Search, ShieldAlert, Siren, Sparkles, Wrench } from 'lucide-react';
import toast from 'react-hot-toast';

import EmptyState from '../components/ui/EmptyState.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useAppContext } from '../context/AppContext.jsx';
import { api } from '../utils/api.js';

function severityTone(severity) {
  if (severity === 'critical') return 'danger';
  if (severity === 'warning') return 'warning';
  return 'info';
}

function explainMethodology(anomaly) {
  if (String(anomaly?.detection_method || '').includes('isolation')) {
    return `IsolationForest flagged this zone with score ${Number(anomaly?.isolation_score || 0).toFixed(3)}, indicating an unusual pattern compared with its recent behaviour.`;
  }
  if (Number.isFinite(Number(anomaly?.z_score))) {
    return `The observed value was ${Math.abs(Number(anomaly.z_score)).toFixed(2)} sigma from the expected mean, which exceeds the configured operating band.`;
  }
  return 'The gateway classified this as a threshold breach because the observed value diverged materially from the baseline expectation.';
}

function durationLabel(minutes) {
  const total = Number(minutes || 0);
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const remainder = total % 60;
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
}

function DetailTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="card" style={{ padding: 14, minWidth: 160 }}>
      <div className="text-secondary" style={{ marginBottom: 6, fontSize: '0.78rem' }}>{new Date(label).toLocaleString()}</div>
      <div className="stack stack--sm">
        {payload.map((item) => (
          <div key={item.dataKey} className="split">
            <span>{item.name}</span>
            <span className="mono" style={{ color: item.color }}>{Number(item.value || 0).toFixed(2)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OverrideModal({ zone, form, onChange, onClose, onSubmit, submitting }) {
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
        zIndex: 45,
      }}
    >
      <div className="card section-card" style={{ width: '100%', maxWidth: 460 }}>
        <PageHeader
          eyebrow="Shortcut"
          title={`Override ${zone.name}`}
          description="Apply a setpoint override straight from anomaly triage."
          action={<button type="button" className="btn-ghost" onClick={onClose}>Close</button>}
        />

        <div className="stack">
          <label className="stack stack--sm">
            <span className="text-secondary">HVAC mode</span>
            <select value={form.hvacMode} onChange={(event) => onChange('hvacMode', event.target.value)}>
              <option value="Cooling">Cooling</option>
              <option value="Heating">Heating</option>
              <option value="Standby">Standby</option>
              <option value="Off">Off</option>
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
          <div className="split">
            <StatusBadge tone="warning">Admin-only action</StatusBadge>
            <button type="button" className="btn-primary" disabled={submitting} onClick={onSubmit}>
              {submitting ? 'Applying…' : 'Override zone'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AnomaliesPage({ anomalies, dataSource }) {
  const { user, handleRefresh } = useAppContext();
  const [activeData, setActiveData] = useState(anomalies);
  const [stats, setStats] = useState(anomalies?.summary || null);
  const [resolved, setResolved] = useState({ anomalies: [], page: 1, pageSize: 8, total: 0 });
  const [selectedId, setSelectedId] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [noteById, setNoteById] = useState({});
  const [resolutionById, setResolutionById] = useState({});
  const [resolvedOpen, setResolvedOpen] = useState(true);
  const [zones, setZones] = useState([]);
  const [overrideZone, setOverrideZone] = useState(null);
  const [overrideForm, setOverrideForm] = useState({ hvacMode: 'Cooling', setpoint: 23, lightingLevel: 60 });
  const [overrideSubmitting, setOverrideSubmitting] = useState(false);

  const isAdmin = user?.role === 'admin';
  const canOperate = user?.role === 'admin' || user?.role === 'operator';

  const loadPageData = async (page = resolved.page || 1) => {
    try {
      const [liveAnomalies, liveStats, resolvedRows, zoneRows] = await Promise.all([
        api.getAnomalies(),
        api.getAnomalyStats(),
        api.getResolvedAnomalies(page, resolved.pageSize || 8),
        api.getZones().catch(() => []),
      ]);

      setActiveData(liveAnomalies);
      setStats(liveStats);
      setResolved(resolvedRows);
      setZones(Array.isArray(zoneRows) ? zoneRows : []);
    } catch (error) {
      toast.error(error?.message || 'Failed to load anomalies');
    }
  };

  useEffect(() => {
    loadPageData(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setSelectedDetail(null);
      return;
    }

    let active = true;
    api.getAnomalyDetail(selectedId)
      .then((detail) => {
        if (active) setSelectedDetail(detail);
      })
      .catch((error) => {
        if (active) toast.error(error?.message || 'Failed to load anomaly detail');
      });

    return () => {
      active = false;
    };
  }, [selectedId]);

  const activeAnomalies = useMemo(
    () => (activeData?.anomalies || []).filter((item) => item.status !== 'resolved'),
    [activeData],
  );

  const runAction = async (id, action, request) => {
    try {
      await request();
      toast.success(action);
      await loadPageData(resolved.page || 1);
      if (selectedId === id) {
        const detail = await api.getAnomalyDetail(id).catch(() => null);
        setSelectedDetail(detail);
      }
      await handleRefresh?.();
    } catch (error) {
      toast.error(error?.message || `${action} failed`);
    }
  };

  const openOverride = (anomaly) => {
    const zone = zones.find((item) => item.zone_id === anomaly.zone_id);
    if (!zone) {
      toast.error('Zone record not found for this anomaly');
      return;
    }
    setOverrideZone(zone);
    setOverrideForm({
      hvacMode: zone.activeOverride?.hvacMode || 'Cooling',
      setpoint: zone.activeOverride?.setpoint ?? 23,
      lightingLevel: zone.activeOverride?.lightingLevel ?? 60,
    });
  };

  const submitOverride = async () => {
    if (!overrideZone) return;
    setOverrideSubmitting(true);
    try {
      await api.overrideZone(overrideZone._id, {
        hvacMode: overrideForm.hvacMode,
        setpoint: Number(overrideForm.setpoint),
        lightingLevel: Number(overrideForm.lightingLevel),
        durationType: 'next_event',
        hours: 1,
      });
      toast.success(`Override applied to ${overrideZone.name}`);
      setOverrideZone(null);
      await handleRefresh?.();
    } catch (error) {
      toast.error(error?.message || 'Failed to override zone');
    } finally {
      setOverrideSubmitting(false);
    }
  };

  const statCards = [
    { label: 'Total active', value: stats?.active ?? activeAnomalies.length, tone: 'danger', icon: Siren },
    { label: 'Resolved today', value: stats?.resolvedToday ?? 0, tone: 'success', icon: ShieldAlert },
    { label: 'Mean time to resolve', value: durationLabel(stats?.meanTimeToResolveMinutes || 0), tone: 'warning', icon: Wrench },
    { label: 'Zones affected', value: stats?.zonesAffected ?? 0, tone: 'info', icon: AlertTriangle },
  ];

  return (
    <div className="page-grid">
      <PageHeader
        eyebrow="Incident response"
        title="Anomaly Management"
        description={`Active anomaly triage, rechecks, audit trail, and resolved history${dataSource === 'demo' ? ' (demo fallback available)' : ''}.`}
        action={<StatusBadge tone={activeAnomalies.length ? 'danger' : 'success'}>{activeAnomalies.length} unresolved</StatusBadge>}
      />

      <div className="page-grid page-grid--cards-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <section key={card.label} className="card section-card">
              <div className="split">
                <div className="metric-card__label">{card.label}</div>
                <Icon size={16} color="var(--text-secondary)" />
              </div>
              <div className="metric-card__value" style={{ marginTop: 10 }}>{card.value}</div>
              <div className="metric-card__subtext">
                <StatusBadge tone={card.tone}>{card.tone === 'danger' ? 'Requires attention' : 'Operational metric'}</StatusBadge>
              </div>
            </section>
          );
        })}
      </div>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section C"
          title="Anomaly frequency"
          description="Seven-day anomaly occurrence trend sourced from the database."
        />
        {(stats?.frequency || []).length ? (
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={stats.frequency}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="day" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
              <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
              <Tooltip />
              <Area type="monotone" dataKey="count" fill="rgba(239,68,68,0.16)" stroke="var(--accent-red)" strokeWidth={2.5} />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <EmptyState title="Frequency trend will appear here" description="Once the anomaly collection has multi-day history, this panel will show incident density over the last week." />
        )}
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section A"
          title="Active anomalies"
          description="Every action below hits a real backend endpoint and persists lifecycle updates."
        />

        {activeAnomalies.length ? (
          <div className="stack">
            {activeAnomalies.map((anomaly) => (
              <div
                key={anomaly._id}
                className={`card ${selectedId === anomaly._id ? 'is-active' : ''}`}
                style={{ padding: 18, cursor: 'pointer' }}
                onClick={() => setSelectedId(anomaly._id)}
              >
                <div className="split" style={{ alignItems: 'flex-start', gap: 18 }}>
                  <div className="stack" style={{ flex: 1 }}>
                    <div className="inline inline--wrap">
                      <StatusBadge tone={severityTone(anomaly.severity)}>{String(anomaly.severity || 'info').toUpperCase()}</StatusBadge>
                      <StatusBadge tone="warning">{anomaly.status || 'active'}</StatusBadge>
                      <span className="nav-font" style={{ fontSize: '0.96rem' }}>{anomaly.zone_name}</span>
                    </div>
                    <div className="text-secondary" style={{ fontSize: '0.82rem' }}>
                      {new Date(anomaly.timestamp).toLocaleString()} • {anomaly.anomaly_type || anomaly.detection_method}
                    </div>
                    <div style={{ fontSize: '0.92rem' }}>{anomaly.message}</div>
                    <div className="inline inline--wrap text-secondary" style={{ fontSize: '0.78rem' }}>
                      <span>Current: <span className="mono">{Number(anomaly.value_kw || 0).toFixed(2)} kW</span></span>
                      <span>Expected: <span className="mono">{Number(anomaly.expected_kw || 0).toFixed(2)} kW</span></span>
                      <span>3σ threshold: <span className="mono">{Number(anomaly.threshold_kw || 0).toFixed(2)} kW</span></span>
                      <span>Confidence: <span className="mono">{Number(anomaly.confidence_pct || 0).toFixed(0)}%</span></span>
                      <span>Duration: <span className="mono">{durationLabel(anomaly.duration_minutes)}</span></span>
                    </div>
                  </div>

                  <div className="stack stack--sm" style={{ width: 'min(360px, 100%)' }} onClick={(event) => event.stopPropagation()}>
                    {canOperate ? (
                      <div className="inline inline--wrap">
                        <button type="button" className="btn-secondary" onClick={() => runAction(anomaly._id, 'Anomaly acknowledged', () => api.acknowledgeAnomaly(anomaly._id))}>
                          Acknowledge
                        </button>
                        <button type="button" className="btn-secondary" onClick={() => runAction(anomaly._id, 'Anomaly rechecked', () => api.recheckAnomaly(anomaly._id))}>
                          Trigger Recheck
                        </button>
                        {isAdmin ? (
                          <button type="button" className="btn-ghost" onClick={() => openOverride(anomaly)}>
                            Override Zone Setpoint
                          </button>
                        ) : null}
                      </div>
                    ) : null}

                    <textarea
                      placeholder="Investigation note"
                      value={noteById[anomaly._id] || ''}
                      onChange={(event) => setNoteById((current) => ({ ...current, [anomaly._id]: event.target.value }))}
                    />
                    <div className="split">
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={!canOperate}
                        onClick={() => runAction(
                          anomaly._id,
                          'Investigation note saved',
                          () => api.investigateAnomaly(anomaly._id, { note: noteById[anomaly._id] || '' }),
                        )}
                      >
                        Investigate
                      </button>
                      <StatusBadge tone="ai">{explainMethodology(anomaly)}</StatusBadge>
                    </div>

                    {isAdmin ? (
                      <>
                        <textarea
                          placeholder="Required resolution note"
                          value={resolutionById[anomaly._id] || ''}
                          onChange={(event) => setResolutionById((current) => ({ ...current, [anomaly._id]: event.target.value }))}
                        />
                        <button
                          type="button"
                          className="btn-danger"
                          disabled={!resolutionById[anomaly._id]?.trim()}
                          onClick={() => runAction(
                            anomaly._id,
                            'Anomaly resolved',
                            () => api.resolveAnomaly(anomaly._id, { resolutionNote: resolutionById[anomaly._id] }),
                          )}
                        >
                          Resolve
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No active anomalies right now" description="The control room is quiet. New anomaly detections will appear here in realtime and sync into the badge count in the sidebar." />
        )}
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section D"
          title="Resolved anomalies"
          description="Paginated audit history of resolved events."
          action={
            <div className="inline inline--wrap">
              {isAdmin ? (
                <button type="button" className="btn-danger" onClick={() => runAction('resolved', 'Resolved history cleared', () => api.clearResolvedAnomalies())}>
                  Clear history
                </button>
              ) : null}
              <button type="button" className="btn-ghost" onClick={() => setResolvedOpen((open) => !open)}>
                {resolvedOpen ? 'Collapse' : 'Expand'}
              </button>
            </div>
          }
        />

        {resolvedOpen ? (
          <div className="stack">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Resolved</th>
                    <th>Zone</th>
                    <th>Severity</th>
                    <th>Resolved by</th>
                    <th>Resolution note</th>
                  </tr>
                </thead>
                <tbody>
                  {(resolved.anomalies || []).map((anomaly) => (
                    <tr key={anomaly._id}>
                      <td>{anomaly.resolvedAt ? new Date(anomaly.resolvedAt).toLocaleString() : '—'}</td>
                      <td>{anomaly.zone_name}</td>
                      <td><StatusBadge tone={severityTone(anomaly.severity)}>{anomaly.severity}</StatusBadge></td>
                      <td>{anomaly.resolvedBy || 'system'}</td>
                      <td>{anomaly.resolutionNote || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="split">
              <StatusBadge tone="neutral">Page {resolved.page || 1} of {Math.max(1, Math.ceil((resolved.total || 0) / (resolved.pageSize || 8)))}</StatusBadge>
              <div className="inline">
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={(resolved.page || 1) <= 1}
                  onClick={() => loadPageData((resolved.page || 1) - 1)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={(resolved.page || 1) >= Math.ceil((resolved.total || 0) / (resolved.pageSize || 8))}
                  onClick={() => loadPageData((resolved.page || 1) + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {selectedId ? (
        <aside
          style={{
            position: 'fixed',
            right: 0,
            top: 0,
            bottom: 0,
            width: 'min(540px, 100%)',
            background: 'rgba(17, 22, 32, 0.98)',
            borderLeft: '1px solid var(--border)',
            padding: 20,
            overflow: 'auto',
            zIndex: 35,
            boxShadow: '-20px 0 40px rgba(0,0,0,0.24)',
          }}
        >
          <PageHeader
            eyebrow="Section B"
            title={selectedDetail?.zone_name || 'Anomaly detail'}
            description={selectedDetail?.message || 'Detailed readings, methodology, and audit trail.'}
            action={<button type="button" className="btn-ghost" onClick={() => setSelectedId(null)}>Close</button>}
          />

          {selectedDetail ? (
            <div className="stack">
              <div className="card" style={{ padding: 14, background: 'var(--bg-surface)' }}>
                <div className="inline inline--wrap">
                  <StatusBadge tone={severityTone(selectedDetail.severity)}>{selectedDetail.severity}</StatusBadge>
                  <StatusBadge tone="warning">{selectedDetail.status}</StatusBadge>
                  <StatusBadge tone="ai">{selectedDetail.anomaly_type}</StatusBadge>
                </div>
                <div className="text-secondary" style={{ marginTop: 10, fontSize: '0.82rem' }}>{explainMethodology(selectedDetail)}</div>
              </div>

              <div className="card" style={{ padding: 14 }}>
                <div className="nav-font" style={{ marginBottom: 12, fontSize: '0.92rem' }}>Timeline of readings</div>
                {(selectedDetail.sparkline || []).length ? (
                  <ResponsiveContainer width="100%" height={180}>
                    <LineChart data={selectedDetail.sparkline}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                      <XAxis dataKey="timestamp" hide />
                      <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                      <Tooltip content={<DetailTooltip />} />
                      <Line type="monotone" dataKey="value_kw" name="Observed" stroke="var(--accent-red)" strokeWidth={2.2} dot={false} />
                      <Line type="monotone" dataKey="expected_kw" name="Expected" stroke="var(--accent-blue)" strokeWidth={1.8} dot={false} strokeDasharray="4 4" />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState title="No sparkline data yet" description="Recent zone readings will appear here once more live samples have been persisted." />
                )}
              </div>

              <div className="card" style={{ padding: 14 }}>
                <div className="nav-font" style={{ marginBottom: 12, fontSize: '0.92rem' }}>Audit trail</div>
                <div className="stack stack--sm text-secondary">
                  <div>Created: {new Date(selectedDetail.timestamp).toLocaleString()}</div>
                  <div>Acknowledged by: {selectedDetail.acknowledgedBy || '—'} {selectedDetail.acknowledgedAt ? `at ${new Date(selectedDetail.acknowledgedAt).toLocaleString()}` : ''}</div>
                  <div>Resolved by: {selectedDetail.resolvedBy || '—'} {selectedDetail.resolvedAt ? `at ${new Date(selectedDetail.resolvedAt).toLocaleString()}` : ''}</div>
                  <div>Resolution note: {selectedDetail.resolutionNote || '—'}</div>
                </div>
              </div>

              <div className="card" style={{ padding: 14 }}>
                <div className="nav-font" style={{ marginBottom: 12, fontSize: '0.92rem' }}>Investigation notes</div>
                {(selectedDetail.investigationNotes || []).length ? (
                  <div className="stack stack--sm">
                    {selectedDetail.investigationNotes.map((note, index) => (
                      <div key={`${note.at}-${index}`} className="card" style={{ padding: 12, background: 'var(--bg-surface)' }}>
                        <div className="text-secondary" style={{ fontSize: '0.78rem' }}>{note.by} • {new Date(note.at).toLocaleString()}</div>
                        <div style={{ marginTop: 6 }}>{note.note}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState title="No investigation notes yet" description="Operator notes recorded through the Investigate action will appear here." />
                )}
              </div>

              <div className="card" style={{ padding: 14 }}>
                <div className="nav-font" style={{ marginBottom: 12, fontSize: '0.92rem' }}>Related anomalies in this zone</div>
                {(selectedDetail.relatedAnomalies || []).length ? (
                  <div className="stack stack--sm">
                    {selectedDetail.relatedAnomalies.map((item) => (
                      <button
                        key={item._id}
                        type="button"
                        className="card"
                        style={{ padding: 12, background: 'var(--bg-surface)', textAlign: 'left' }}
                        onClick={() => setSelectedId(item._id)}
                      >
                        <div className="split">
                          <span>{item.anomaly_type}</span>
                          <StatusBadge tone={severityTone(item.severity)}>{item.severity}</StatusBadge>
                        </div>
                        <div className="text-secondary" style={{ marginTop: 6, fontSize: '0.78rem' }}>{new Date(item.timestamp).toLocaleString()}</div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <EmptyState title="No related anomalies found" description="The last seven days of this zone are currently clear beyond the selected event." />
                )}
              </div>
            </div>
          ) : (
            <EmptyState title="Loading anomaly detail" description="Pulling sparkline history, audit trail, and related anomalies from the backend." />
          )}
        </aside>
      ) : null}

      <OverrideModal
        zone={overrideZone}
        form={overrideForm}
        onChange={(key, value) => setOverrideForm((current) => ({ ...current, [key]: value }))}
        onClose={() => setOverrideZone(null)}
        onSubmit={submitOverride}
        submitting={overrideSubmitting}
      />
    </div>
  );
}
