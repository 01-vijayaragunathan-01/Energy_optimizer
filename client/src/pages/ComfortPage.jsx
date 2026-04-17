import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';

import EmptyState from '../components/ui/EmptyState.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useAppContext } from '../context/AppContext.jsx';
import { api } from '../utils/api.js';

const comfortColors = {
  too_hot: 'var(--accent-red)',
  just_right: 'var(--accent-green)',
  too_cold: 'var(--accent-blue)',
};

function scoreFromHappiness(happiness) {
  return Number((((Number(happiness || 0) / 100) * 9) + 1).toFixed(1));
}

function pieTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const entry = payload[0]?.payload;
  return (
    <div className="card" style={{ padding: 12 }}>
      <div>{entry.name}</div>
      <div className="mono" style={{ marginTop: 6 }}>{entry.value} votes</div>
    </div>
  );
}

export default function ComfortPage() {
  const { feedbackSummary, user, handleRefresh } = useAppContext();
  const [summaryRows, setSummaryRows] = useState(feedbackSummary || []);
  const [timeline, setTimeline] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [rules, setRules] = useState({ rules: [], global: { voteThreshold: 1, cooldownMinutes: 30 } });
  const [zones, setZones] = useState([]);
  const [savingRules, setSavingRules] = useState(false);

  const isAdmin = user?.role === 'admin';

  const loadComfortData = async () => {
    try {
      const [summary, timelineData, adjustmentData, ruleData, zoneRows] = await Promise.all([
        api.getFeedbackSummary(),
        api.getComfortTimeline(),
        api.getComfortAdjustments(),
        api.getFeedbackRules(),
        api.getZones().catch(() => []),
      ]);

      setSummaryRows(Array.isArray(summary) ? summary : []);
      setTimeline(Array.isArray(timelineData?.timeline) ? timelineData.timeline : []);
      setAdjustments(Array.isArray(adjustmentData?.adjustments) ? adjustmentData.adjustments : []);
      setRules(ruleData || { rules: [], global: { voteThreshold: 1, cooldownMinutes: 30 } });
      setZones(Array.isArray(zoneRows) ? zoneRows : []);
    } catch (error) {
      toast.error(error?.message || 'Failed to load comfort data');
    }
  };

  useEffect(() => {
    loadComfortData();
  }, []);

  useEffect(() => {
    if (Array.isArray(feedbackSummary) && feedbackSummary.length) {
      setSummaryRows(feedbackSummary);
    }
  }, [feedbackSummary]);

  const zoneVoteSeries = useMemo(
    () => timeline.map((row) => {
      const next = { label: row.label };
      summaryRows.forEach((summary) => {
        next[summary.zoneKey] = Number(row[summary.zoneKey] || 0);
      });
      return next;
    }),
    [summaryRows, timeline],
  );

  const zoneMinimums = useMemo(() => zones.map((zone) => {
    const existing = (rules.rules || []).find((rule) => String(rule.zoneId) === String(zone._id));
    return {
      zoneId: zone._id,
      zoneKey: zone.zone_id,
      zoneName: zone.name,
      minSetpointC: existing?.minSetpointC ?? 22,
      reason: existing?.reason || 'Other',
    };
  }), [rules.rules, zones]);

  const [ruleForm, setRuleForm] = useState({
    voteThreshold: 1,
    cooldownMinutes: 30,
    zoneMinimums: [],
  });

  useEffect(() => {
    setRuleForm({
      voteThreshold: Number(rules.global?.voteThreshold || 1),
      cooldownMinutes: Number(rules.global?.cooldownMinutes || 30),
      zoneMinimums,
    });
  }, [rules, zoneMinimums]);

  const saveRules = async () => {
    setSavingRules(true);
    try {
      await api.saveComfortRules(ruleForm);
      toast.success('Comfort rules updated');
      await loadComfortData();
    } catch (error) {
      toast.error(error?.message || 'Failed to save rules');
    } finally {
      setSavingRules(false);
    }
  };

  const resetRules = async () => {
    try {
      await api.resetComfortRules();
      toast.success('Comfort rules reset to default');
      await loadComfortData();
    } catch (error) {
      toast.error(error?.message || 'Failed to reset rules');
    }
  };

  const revertAdjustment = async (id) => {
    try {
      await api.revertComfortAdjustment(id);
      toast.success('Adjustment reverted');
      await loadComfortData();
      await handleRefresh?.();
    } catch (error) {
      toast.error(error?.message || 'Failed to revert adjustment');
    }
  };

  return (
    <div className="page-grid">
      <PageHeader
        eyebrow="Occupant loop"
        title="Comfort Feedback Loop"
        description="Live comfort votes, auto-adjustments, admin guardrails, and the public QR feedback route."
        action={<StatusBadge tone="info">{summaryRows.reduce((sum, row) => sum + Number(row.totalVotes || 0), 0)} votes in last hour</StatusBadge>}
      />

      <section className="card section-card">
        <PageHeader
          eyebrow="Section A"
          title="Feedback summary dashboard"
          description="Per-zone comfort scores, vote distributions, and the last 24 hours of comfort activity."
        />

        <div className="page-grid page-grid--cards-4">
          {summaryRows.map((row) => (
            <div key={row.zoneId} className="card" style={{ padding: 16 }}>
              <div className="split">
                <div className="nav-font" style={{ fontSize: '0.9rem' }}>{row.zoneName}</div>
                <StatusBadge tone={scoreFromHappiness(row.happiness) >= 8 ? 'success' : scoreFromHappiness(row.happiness) >= 6 ? 'warning' : 'danger'}>
                  {scoreFromHappiness(row.happiness)}/10
                </StatusBadge>
              </div>
              <div className="text-secondary" style={{ marginTop: 8, fontSize: '0.78rem' }}>{row.totalVotes} votes • dominant signal: {row.dominant}</div>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie
                    data={[
                      { name: 'Too Hot', value: row.too_hot, key: 'too_hot' },
                      { name: 'Just Right', value: row.just_right, key: 'just_right' },
                      { name: 'Too Cold', value: row.too_cold, key: 'too_cold' },
                    ]}
                    dataKey="value"
                    innerRadius={36}
                    outerRadius={62}
                  >
                    <Cell fill={comfortColors.too_hot} />
                    <Cell fill={comfortColors.just_right} />
                    <Cell fill={comfortColors.too_cold} />
                  </Pie>
                  <Tooltip content={pieTooltip} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ))}
        </div>

        <div className="card" style={{ marginTop: 18, padding: 16 }}>
          <div className="nav-font" style={{ fontSize: '0.94rem', marginBottom: 12 }}>Last 24h comfort votes per zone</div>
          {zoneVoteSeries.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={zoneVoteSeries}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                <Tooltip />
                {summaryRows.map((row, index) => (
                  <Area
                    key={row.zoneKey}
                    type="monotone"
                    stackId="votes"
                    dataKey={row.zoneKey}
                    stroke={['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--accent-teal)'][index % 6]}
                    fill={['rgba(0,229,160,0.18)', 'rgba(59,130,246,0.18)', 'rgba(245,158,11,0.18)', 'rgba(139,92,246,0.18)', 'rgba(239,68,68,0.18)', 'rgba(20,184,166,0.18)'][index % 6]}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="Vote timeline is still collecting" description="Once the feedback endpoint receives more submissions, the stacked area chart will show the last 24 hours by zone." />
          )}
        </div>
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section B"
          title="Active adjustments log"
          description="Automatic and manual comfort adjustments emitted by the platform."
        />
        {adjustments.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Zone</th>
                  <th>Time</th>
                  <th>Trigger</th>
                  <th>Old Setpoint</th>
                  <th>New Setpoint</th>
                  <th>Votes</th>
                  <th>Adjusted By</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {adjustments.map((item) => (
                  <tr key={item.id}>
                    <td>{item.zoneName || item.zone}</td>
                    <td>{new Date(item.time).toLocaleString()}</td>
                    <td>{item.trigger}</td>
                    <td className="mono">{Number(item.old_setpoint || 0).toFixed(1)}°C</td>
                    <td className="mono">{Number(item.new_setpoint || 0).toFixed(1)}°C</td>
                    <td className="mono">{item.votes ?? '—'}</td>
                    <td>{item.adjustedBy || 'auto'}</td>
                    <td>
                      {isAdmin ? (
                        <button type="button" className="btn-secondary" onClick={() => revertAdjustment(item.id)}>Revert</button>
                      ) : (
                        <StatusBadge tone="neutral">Admin only</StatusBadge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No comfort adjustments recorded yet" description="Once comfort vote thresholds are met, automatic setpoint changes and admin reversions will appear here." />
        )}
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section C"
          title="Admin override rules"
          description="Minimum setpoints, vote threshold, and cooldown controls for auto-adjustment."
          action={isAdmin ? <StatusBadge tone="warning">Admin only</StatusBadge> : <StatusBadge tone="neutral">Read only</StatusBadge>}
        />

        <div className="page-grid page-grid--cards-2">
          <label className="stack stack--sm">
            <span className="text-secondary">Vote threshold required in last hour</span>
            <input type="number" min="1" value={ruleForm.voteThreshold} disabled={!isAdmin} onChange={(event) => setRuleForm((current) => ({ ...current, voteThreshold: event.target.value }))} />
          </label>
          <label className="stack stack--sm">
            <span className="text-secondary">Cooldown period (minutes)</span>
            <input type="number" min="1" value={ruleForm.cooldownMinutes} disabled={!isAdmin} onChange={(event) => setRuleForm((current) => ({ ...current, cooldownMinutes: event.target.value }))} />
          </label>
        </div>

        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table>
            <thead>
              <tr>
                <th>Zone</th>
                <th>Minimum allowed setpoint</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {ruleForm.zoneMinimums.map((item, index) => (
                <tr key={item.zoneId}>
                  <td>{item.zoneName}</td>
                  <td>
                    <input
                      type="number"
                      min="16"
                      max="32"
                      step="0.5"
                      disabled={!isAdmin}
                      value={item.minSetpointC}
                      onChange={(event) => setRuleForm((current) => ({
                        ...current,
                        zoneMinimums: current.zoneMinimums.map((row, rowIndex) => rowIndex === index ? { ...row, minSetpointC: event.target.value } : row),
                      }))}
                    />
                  </td>
                  <td>
                    <select
                      disabled={!isAdmin}
                      value={item.reason}
                      onChange={(event) => setRuleForm((current) => ({
                        ...current,
                        zoneMinimums: current.zoneMinimums.map((row, rowIndex) => rowIndex === index ? { ...row, reason: event.target.value } : row),
                      }))}
                    >
                      <option value="Too Cold for Tenants">Too Cold for Tenants</option>
                      <option value="Cost Too High">Cost Too High</option>
                      <option value="VIP Meeting">VIP Meeting</option>
                      <option value="Other">Other</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {isAdmin ? (
          <div className="inline inline--wrap" style={{ marginTop: 16 }}>
            <button type="button" className="btn-primary" disabled={savingRules} onClick={saveRules}>
              {savingRules ? 'Saving…' : 'Save rules'}
            </button>
            <button type="button" className="btn-danger" onClick={resetRules}>Reset to default</button>
          </div>
        ) : null}
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section D"
          title="QR feedback page"
          description="The anonymous public feedback route is live and rate-limited to 3 submissions per IP per zone every 10 minutes."
        />
        <div className="split" style={{ flexWrap: 'wrap' }}>
          <div className="text-secondary" style={{ maxWidth: 620 }}>
            Occupants submit anonymous “Too Hot / Just Right / Too Cold” votes through the public feedback screen. That route feeds this comfort loop, updates the comfort score cards, and can trigger automatic setpoint adjustments when thresholds are met.
          </div>
          <Link to="/feedback" className="btn-secondary">
            Open public feedback page
          </Link>
        </div>
      </section>
    </div>
  );
}
