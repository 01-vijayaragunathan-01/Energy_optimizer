import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';

import StatusBadge from '../components/ui/StatusBadge.jsx';
import { api } from '../utils/api.js';

const OPTIONS = [
  { key: 'too_hot', label: 'Too Hot', emoji: '🔥', tone: 'danger' },
  { key: 'just_right', label: 'Just Right', emoji: '✓', tone: 'success' },
  { key: 'too_cold', label: 'Too Cold', emoji: '❄', tone: 'info' },
];

export default function FeedbackPage() {
  const [zones, setZones] = useState([]);
  const [zoneId, setZoneId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    api.getZones()
      .then((rows) => {
        if (!active) return;
        const next = Array.isArray(rows) ? rows : [];
        setZones(next);
        if (next[0]?._id) setZoneId(next[0]._id);
      })
      .catch((error) => {
        if (active) toast.error(error?.message || 'Failed to load zones');
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedZone = useMemo(
    () => zones.find((zone) => zone._id === zoneId),
    [zoneId, zones],
  );

  const submitVote = async (feedback) => {
    if (!zoneId || submitting) return;
    setSubmitting(true);
    try {
      await api.submitFeedback({
        zoneId,
        feedback,
        timestamp: new Date().toISOString(),
      });
      setSubmitted(true);
      toast.success('Feedback received');
    } catch (error) {
      toast.error(error?.message || 'Could not submit feedback');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background:
          'radial-gradient(circle at top right, rgba(61, 80, 128, 0.18), transparent 24%), radial-gradient(circle at bottom left, rgba(20, 184, 166, 0.08), transparent 32%), var(--bg-base)',
      }}
    >
      <div className="card section-card" style={{ width: '100%', maxWidth: 560, padding: 28 }}>
        <div className="stack stack--lg">
          <div style={{ textAlign: 'center' }}>
            <StatusBadge tone="info">Anonymous comfort vote</StatusBadge>
            <h1 className="nav-font" style={{ marginTop: 16, fontSize: '2rem' }}>How does your zone feel right now?</h1>
            <p className="text-secondary" style={{ marginTop: 12, lineHeight: 1.7 }}>
              Your feedback is anonymous. It helps the system tune comfort without identifying you.
            </p>
          </div>

          {submitted ? (
            <div className="card" style={{ padding: 22, textAlign: 'center', background: 'var(--bg-surface)' }}>
              <div className="nav-font" style={{ fontSize: '1.1rem' }}>Thank you.</div>
              <div className="text-secondary" style={{ marginTop: 8 }}>Your comfort vote has been recorded for {selectedZone?.name || 'this zone'}.</div>
              <button type="button" className="btn-primary" style={{ marginTop: 16 }} onClick={() => setSubmitted(false)}>
                Submit another response
              </button>
            </div>
          ) : (
            <>
              <label className="stack stack--sm">
                <span className="text-secondary">Select your zone</span>
                <select value={zoneId} onChange={(event) => setZoneId(event.target.value)} disabled={!zones.length || submitting}>
                  {zones.map((zone) => (
                    <option key={zone._id} value={zone._id}>
                      {zone.name} ({zone.zone_id})
                    </option>
                  ))}
                </select>
              </label>

              {selectedZone ? (
                <div className="inline inline--wrap">
                  <StatusBadge tone="neutral">Floor {selectedZone.floor}</StatusBadge>
                  <StatusBadge tone="neutral">{selectedZone.zone_type}</StatusBadge>
                </div>
              ) : null}

              <div className="stack">
                {OPTIONS.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    className={`btn-${option.tone === 'danger' ? 'danger' : option.tone === 'success' ? 'primary' : 'secondary'}`}
                    style={{ minHeight: 72, fontSize: '1rem' }}
                    disabled={!zoneId || submitting}
                    onClick={() => submitVote(option.key)}
                  >
                    <span style={{ fontSize: '1.25rem' }}>{option.emoji}</span>
                    {option.label}
                  </button>
                ))}
              </div>

              <div className="text-secondary" style={{ fontSize: '0.78rem', textAlign: 'center' }}>
                Rate limit: max 3 submissions per IP per zone every 10 minutes.
              </div>
            </>
          )}

          <div className="split" style={{ flexWrap: 'wrap' }}>
            <StatusBadge tone="neutral">Public route: /feedback</StatusBadge>
            <Link to="/" className="btn-ghost">Back to landing</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
