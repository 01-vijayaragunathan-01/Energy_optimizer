import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api } from '../utils/api.js';

const OPTIONS = [
  { key: 'too_hot', label: 'Too Hot', emoji: '🥵', color: '#dc2626', bg: '#fef2f2' },
  { key: 'just_right', label: 'Just Right', emoji: '😎', color: '#16a34a', bg: '#f0fdf4' },
  { key: 'too_cold', label: 'Too Cold', emoji: '🥶', color: '#2563eb', bg: '#eff6ff' },
];

export default function FeedbackPage() {
  const [zones, setZones] = useState([]);
  const [zoneId, setZoneId] = useState('');
  const [loadingZones, setLoadingZones] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;

    const loadZones = async () => {
      console.log('[FEEDBACK-PAGE] Loading zones...');
      try {
        const data = await api.getZones();
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        console.log('[FEEDBACK-PAGE] Zones loaded', { count: list.length });
        setZones(list);
        if (list[0]?._id) setZoneId(list[0]._id);
      } catch (e) {
        console.error('[FEEDBACK-PAGE] Failed to load zones', {
          message: e?.message,
          status: e?.status,
        });
        toast.error(e?.message || 'Failed to load zones');
      } finally {
        if (active) setLoadingZones(false);
      }
    };

    loadZones();

    return () => {
      active = false;
    };
  }, []);

  const selectedZone = useMemo(
    () => zones.find((z) => z._id === zoneId),
    [zones, zoneId]
  );

  const submitVote = async (feedback) => {
    if (!zoneId || submitting) return;
    setSubmitting(true);

    const payload = {
      zoneId,
      feedback,
      timestamp: new Date().toISOString(),
    };

    console.log('[FEEDBACK-PAGE] Submitting vote', payload);

    try {
      await api.submitFeedback(payload);
      console.log('[FEEDBACK-PAGE] Vote submitted');
      setSubmitted(true);
      toast.success('Thanks for your feedback!');
    } catch (e) {
      console.error('[FEEDBACK-PAGE] Vote submit failed', {
        message: e?.message,
        status: e?.status,
      });
      toast.error(e?.message || 'Could not submit feedback');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'radial-gradient(circle at 20% 0%, #dbeafe 0%, #f8fafc 42%, #ffffff 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
    }}>
      <div className="card" style={{
        width: '100%',
        maxWidth: 520,
        padding: '24px 20px',
        borderRadius: 18,
        boxShadow: '0 20px 40px rgba(2, 6, 23, 0.08)',
      }}>
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <div style={{
            margin: '0 auto 10px',
            width: 52,
            height: 52,
            borderRadius: 14,
            background: 'linear-gradient(135deg,#2563eb,#0891b2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.5rem',
          }}>
            🌡️
          </div>
          <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            How is the temperature in your zone?
          </h1>
          <p style={{ margin: '8px 0 0', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            Quick comfort check for smart HVAC tuning.
          </p>
        </div>

        {submitted ? (
          <div style={{
            textAlign: 'center',
            border: '1px solid #bbf7d0',
            background: '#f0fdf4',
            borderRadius: 12,
            padding: '20px 14px',
          }}>
            <div style={{ fontSize: '2rem', marginBottom: 8 }}>✅</div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: '#166534' }}>Thank you for your feedback!</div>
            <div style={{ fontSize: '0.82rem', color: '#166534', marginTop: 6 }}>
              Your response helps keep your zone comfortable.
            </div>
            <button
              className="btn-primary"
              onClick={() => setSubmitted(false)}
              style={{ marginTop: 14, width: '100%', padding: '11px 14px' }}
            >
              Submit Another Response
            </button>
          </div>
        ) : (
          <>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', marginBottom: 8, fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                Select your zone
              </label>
              <select
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                disabled={loadingZones || submitting}
                style={{
                  width: '100%',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  padding: '12px 10px',
                  fontSize: '0.9rem',
                  background: '#fff',
                }}
              >
                {zones.map((zone) => (
                  <option key={zone._id} value={zone._id}>
                    {zone.name} ({zone.zone_id})
                  </option>
                ))}
              </select>
              {selectedZone && (
                <div style={{ marginTop: 8, fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Floor {selectedZone.floor ?? 0} • {selectedZone.zone_type}
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gap: 10 }}>
              {OPTIONS.map((option) => (
                <button
                  key={option.key}
                  onClick={() => submitVote(option.key)}
                  disabled={!zoneId || submitting || loadingZones}
                  style={{
                    width: '100%',
                    minHeight: 58,
                    borderRadius: 12,
                    border: `1px solid ${option.color}22`,
                    background: option.bg,
                    color: option.color,
                    fontWeight: 800,
                    fontSize: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ fontSize: '1.3rem' }}>{option.emoji}</span>
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
          </>
        )}

        <div style={{
          marginTop: 16,
          paddingTop: 12,
          borderTop: '1px dashed var(--border)',
          textAlign: 'center',
          fontSize: '0.72rem',
          color: 'var(--text-muted)',
        }}>
          Opened from wall QR • EcoSmart Comfort Loop
          <div style={{ marginTop: 6 }}>
            <Link to="/" style={{ color: 'var(--blue-600)', textDecoration: 'none', fontWeight: 700 }}>
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
