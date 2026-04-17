import Feedback from '../models/Feedback.js';
import FeedbackRule from '../models/FeedbackRule.js';
import Zone from '../models/Zone.js';
import Schedule from '../models/Schedule.js';
import Anomaly from '../models/Anomaly.js';
import AdaptationLog from '../models/AdaptationLog.js';
import { postAI } from './aiClient.js';
import { getDBStatus } from '../db.js';

const thresholdEnv = Number(process.env.FEEDBACK_THRESHOLD);
const FEEDBACK_THRESHOLD = Number.isFinite(thresholdEnv) ? Math.max(1, thresholdEnv) : 1;

const cooldownEnv = Number(process.env.FEEDBACK_COOLDOWN_MS);
const FEEDBACK_COOLDOWN_MS = Number.isFinite(cooldownEnv) ? Math.max(0, cooldownEnv) : 60 * 60 * 1000;

const ONE_HOUR_MS = 60 * 60 * 1000;
const recentAdjustments = new Map();

const loadComfortSettings = async () => {
  const globalRule = await FeedbackRule.findOne({ scope: 'global' }).sort({ createdAt: -1 }).lean();
  const voteThreshold = Number(globalRule?.voteThreshold) || FEEDBACK_THRESHOLD;
  const cooldownMinutes = Number(globalRule?.cooldownMinutes) || Math.round(FEEDBACK_COOLDOWN_MS / 60_000);

  return {
    voteThreshold: Math.max(1, voteThreshold),
    cooldownMs: Math.max(0, cooldownMinutes * 60_000),
    cooldownMinutes,
  };
};

const getDominant = (tooHot, justRight, tooCold) => {
  const values = [
    { key: 'too_hot', value: tooHot },
    { key: 'just_right', value: justRight },
    { key: 'too_cold', value: tooCold },
  ];
  values.sort((a, b) => b.value - a.value);
  if (values[0].value === 0) return 'just_right';
  return values[0].key;
};

const findLatestAdjustment = (zoneId) => {
  const hit = recentAdjustments.get(zoneId);
  if (!hit) return null;
  const ageMs = Date.now() - hit.createdAt;
  if (ageMs > ONE_HOUR_MS) {
    recentAdjustments.delete(zoneId);
    return null;
  }
  return hit.payload;
};

const buildFeedbackSummaryRows = async (windowStart = new Date(Date.now() - ONE_HOUR_MS)) => {
  const zones = await Zone.find().sort({ zone_id: 1 }).lean();

  const grouped = await Feedback.aggregate([
    { $match: { timestamp: { $gte: windowStart } } },
    {
      $group: {
        _id: { zoneId: '$zoneId', feedback: '$feedback' },
        count: { $sum: 1 },
      },
    },
  ]);

  const countsByZone = new Map();
  for (const row of grouped) {
    const zoneId = String(row._id.zoneId);
    const current = countsByZone.get(zoneId) || { too_hot: 0, just_right: 0, too_cold: 0 };
    current[row._id.feedback] = row.count;
    countsByZone.set(zoneId, current);
  }

  return zones.map((zone) => {
    const zoneId = String(zone._id);
    const counts = countsByZone.get(zoneId) || { too_hot: 0, just_right: 0, too_cold: 0 };
    const totalVotes = counts.too_hot + counts.just_right + counts.too_cold;
    const happiness = totalVotes > 0 ? Math.round((counts.just_right / totalVotes) * 100) : 0;

    return {
      zoneId,
      zoneKey: zone.zone_id,
      zoneName: zone.name,
      too_hot: counts.too_hot,
      just_right: counts.just_right,
      too_cold: counts.too_cold,
      dominant: getDominant(counts.too_hot, counts.just_right, counts.too_cold),
      happiness,
      totalVotes,
      autoAdjustment: findLatestAdjustment(zoneId),
    };
  });
};

const patchLatestScheduleSetpoint = async (zoneKey, newSetpoint) => {
  const latest = await Schedule.findOne({ building_id: 'HQ-TOWER-01' }).sort({ generated_at: -1 });
  if (!latest || !Array.isArray(latest.schedule)) return false;

  const nowHour = new Date().getHours();
  const targetHours = new Set([nowHour, (nowHour + 1) % 24]);
  let changed = false;

  for (const hourRow of latest.schedule) {
    if (!targetHours.has(hourRow.hour) || !Array.isArray(hourRow.zones)) continue;
    const zone = hourRow.zones.find((z) => z.zone_id === zoneKey);
    if (!zone) continue;

    if (Number.isFinite(newSetpoint) && zone.hvac_setpoint_c !== newSetpoint) {
      zone.hvac_setpoint_c = newSetpoint;
      changed = true;
    }
  }

  if (changed) {
    // Ensure nested array mutations are persisted.
    latest.markModified('schedule');
    await latest.save();
  }
  return changed;
};

export const submitFeedback = async (req, res) => {
  if (!getDBStatus()) {
    console.warn('[FEEDBACK] Submit rejected: DB offline');
    return res.status(503).json({ error: 'DB offline' });
  }

  const { zoneId, feedback, timestamp } = req.body || {};
  console.log('[FEEDBACK] Submit received', {
    zoneId,
    feedback,
    timestamp: timestamp || null,
    ip: req.ip,
  });

  try {
    const zone = await Zone.findById(zoneId).lean();
    if (!zone) {
      console.warn('[FEEDBACK] Submit failed: Zone not found', { zoneId });
      return res.status(404).json({ error: 'Zone not found' });
    }

    const ts = timestamp ? new Date(timestamp) : new Date();
    const safeTimestamp = Number.isNaN(ts.getTime()) ? new Date() : ts;

    const doc = await Feedback.create({
      zoneId,
      feedback,
      timestamp: safeTimestamp,
    });

    console.log('[FEEDBACK] Vote stored', {
      id: String(doc._id),
      zoneId: String(zoneId),
      zoneKey: zone.zone_id,
      feedback,
      storedAt: safeTimestamp.toISOString(),
    });

    return res.status(201).json({
      message: 'Feedback received. Thank you.',
      id: doc._id,
    });
  } catch (e) {
    console.error('[FEEDBACK] Submit error', { error: e?.message || e });
    return res.status(500).json({ error: e.message });
  }
};

export const getFeedbackSummary = async (req, res) => {
  if (!getDBStatus()) {
    console.warn('[FEEDBACK] Summary rejected: DB offline');
    return res.status(503).json({ error: 'DB offline' });
  }

  const t0 = Date.now();
  console.log('[FEEDBACK] Summary requested', {
    user: req.user?.username || req.user?.id || 'unknown',
  });

  try {
    const rows = await buildFeedbackSummaryRows();
    const withVotes = rows.filter((r) => (r.totalVotes || 0) > 0).length;

    console.log('[FEEDBACK] Summary ready', {
      zones: rows.length,
      withVotes,
      elapsed_ms: Date.now() - t0,
    });

    return res.json(rows.map((row) => ({
      zoneId: row.zoneId,
      zoneKey: row.zoneKey,
      zoneName: row.zoneName,
      too_hot: row.too_hot,
      just_right: row.just_right,
      too_cold: row.too_cold,
      dominant: row.dominant,
      happiness: row.happiness,
      totalVotes: row.totalVotes,
      autoAdjustment: row.autoAdjustment,
    })));
  } catch (e) {
    console.error('[FEEDBACK] Summary error', { error: e?.message || e });
    return res.status(500).json({ error: e.message });
  }
};

export const overrideFeedbackRule = async (req, res) => {
  if (!getDBStatus()) {
    console.warn('[FEEDBACK] Override rejected: DB offline');
    return res.status(503).json({ error: 'DB offline' });
  }

  const { zoneId, setpoint, reason } = req.body || {};
  console.log('[FEEDBACK] Override requested', {
    user: req.user?.username || req.user?.id || 'unknown',
    zoneId,
    setpoint,
    reason,
  });

  try {
    const zone = await Zone.findById(zoneId).lean();
    if (!zone) {
      console.warn('[FEEDBACK] Override failed: Zone not found', { zoneId });
      return res.status(404).json({ error: 'Zone not found' });
    }

    const rounded = Math.round(Number(setpoint) * 10) / 10;
    const rule = `Never cool below ${rounded}C - ${reason}`;

    const doc = await FeedbackRule.create({
      zoneId,
      minSetpointC: rounded,
      reason,
      rule,
    });

    console.log('[FEEDBACK] Override saved', {
      id: String(doc._id),
      zoneKey: zone.zone_id,
      minSetpointC: rounded,
      reason,
    });

    return res.status(201).json({
      message: 'Override saved',
      id: doc._id,
      rule: doc.rule,
    });
  } catch (e) {
    console.error('[FEEDBACK] Override error', { error: e?.message || e });
    return res.status(500).json({ error: e.message });
  }
};

export const getFeedbackRules = async (req, res) => {
  if (!getDBStatus()) {
    console.warn('[FEEDBACK] Rules requested but DB offline; returning empty rules');
    return res.json({
      rules: [],
      global: {
        voteThreshold: FEEDBACK_THRESHOLD,
        cooldownMinutes: Math.round(FEEDBACK_COOLDOWN_MS / 60_000),
      },
      generatedAt: new Date().toISOString(),
    });
  }

  try {
    const docs = await FeedbackRule.find()
      .sort({ createdAt: -1 })
      .populate('zoneId', '_id zone_id name')
      .lean();

    const latestByZone = new Map();
    let globalRule = null;
    for (const doc of docs) {
      if (doc.scope === 'global') {
        globalRule = globalRule || doc;
        continue;
      }
      const zone = doc.zoneId;
      if (!zone) continue;
      const key = String(zone._id);
      if (latestByZone.has(key)) continue;
      latestByZone.set(key, {
        zoneId: key,
        zoneKey: zone.zone_id,
        zoneName: zone.name,
        minSetpointC: doc.minSetpointC,
        reason: doc.reason,
        rule: doc.rule,
        createdAt: doc.createdAt,
      });
    }

    const rules = Array.from(latestByZone.values());
    console.log('[FEEDBACK] Rules served', { count: rules.length });

    return res.json({
      rules,
      global: {
        voteThreshold: Number(globalRule?.voteThreshold) || FEEDBACK_THRESHOLD,
        cooldownMinutes: Number(globalRule?.cooldownMinutes) || Math.round(FEEDBACK_COOLDOWN_MS / 60_000),
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (e) {
    console.error('[FEEDBACK] Rules error', { error: e?.message || e });
    return res.status(500).json({ error: e.message });
  }
};

export const saveFeedbackRules = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const voteThreshold = Number(req.body?.voteThreshold);
    const cooldownMinutes = Number(req.body?.cooldownMinutes);
    const zoneMinimums = req.body?.zoneMinimums || req.body?.minimumSetpoints || req.body?.rules || [];

    if (Number.isFinite(voteThreshold) || Number.isFinite(cooldownMinutes)) {
      await FeedbackRule.create({
        scope: 'global',
        voteThreshold: Number.isFinite(voteThreshold) ? voteThreshold : FEEDBACK_THRESHOLD,
        cooldownMinutes: Number.isFinite(cooldownMinutes) ? cooldownMinutes : Math.round(FEEDBACK_COOLDOWN_MS / 60_000),
      });
    }

    if (Array.isArray(zoneMinimums)) {
      for (const item of zoneMinimums) {
        if (!item?.zoneId || !Number.isFinite(Number(item.minSetpointC))) continue;
        await FeedbackRule.create({
          scope: 'zone',
          zoneId: item.zoneId,
          minSetpointC: Number(item.minSetpointC),
          reason: item.reason || 'Other',
          rule: item.rule || `Never cool below ${Number(item.minSetpointC)}C`,
        });
      }
    }

    return getFeedbackRules(req, res);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const resetFeedbackRules = async (_req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    await FeedbackRule.deleteMany({});
    return res.json({ message: 'Feedback rules reset to default' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const getComfortTimeline = async (_req, res) => {
  if (!getDBStatus()) {
    return res.json({ generatedAt: new Date().toISOString(), timeline: [], perZone: [] });
  }

  try {
    const zones = await Zone.find().sort({ zone_id: 1 }).lean();
    const start = new Date();
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() - 23);

    const rows = await Feedback.aggregate([
      { $match: { timestamp: { $gte: start } } },
      {
        $group: {
          _id: {
            zoneId: '$zoneId',
            hour: {
              $dateToString: {
                format: '%Y-%m-%dT%H:00:00.000Z',
                date: '$timestamp',
              },
            },
            feedback: '$feedback',
          },
          count: { $sum: 1 },
        },
      },
    ]);

    const zoneLookup = new Map(zones.map((zone) => [String(zone._id), zone]));
    const hours = Array.from({ length: 24 }, (_, index) => {
      const date = new Date(start.getTime() + index * 3600_000);
      return {
        key: date.toISOString().slice(0, 13) + ':00:00.000Z',
        timestamp: date.toISOString(),
        label: date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
    });

    const bucketMap = new Map();
    const perZoneMap = new Map();

    for (const hour of hours) {
      bucketMap.set(hour.key, { timestamp: hour.timestamp, label: hour.label });
    }

    for (const zone of zones) {
      perZoneMap.set(zone.zone_id, {
        zoneId: String(zone._id),
        zoneKey: zone.zone_id,
        zoneName: zone.name,
        series: hours.map((hour) => ({
          timestamp: hour.timestamp,
          label: hour.label,
          too_hot: 0,
          just_right: 0,
          too_cold: 0,
          totalVotes: 0,
        })),
      });
    }

    for (const row of rows) {
      const zone = zoneLookup.get(String(row._id.zoneId));
      if (!zone) continue;
      const feedback = row._id.feedback;
      const bucket = bucketMap.get(row._id.hour);
      if (!bucket) continue;
      bucket[zone.zone_id] = (bucket[zone.zone_id] || 0) + row.count;
      bucket.totalVotes = (bucket.totalVotes || 0) + row.count;

      const zoneSeries = perZoneMap.get(zone.zone_id);
      const target = zoneSeries?.series?.find((item) => item.timestamp.slice(0, 13) === row._id.hour.slice(0, 13));
      if (!target) continue;
      target[feedback] = row.count;
      target.totalVotes += row.count;
    }

    return res.json({
      generatedAt: new Date().toISOString(),
      timeline: hours.map((hour) => bucketMap.get(hour.key)),
      perZone: Array.from(perZoneMap.values()),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const getComfortAdjustmentLog = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const records = await AdaptationLog.find({ type: 'comfort_adjustment' }).sort({ timestamp: -1 }).limit(limit).lean();
    return res.json({
      total: records.length,
      adjustments: records.map((record) => ({
        id: record._id,
        zone: record.zone_id,
        zoneName: record.zone_name,
        time: record.timestamp,
        trigger: record.payload?.trigger || record.message,
        old_setpoint: record.payload?.old_setpoint,
        new_setpoint: record.payload?.new_setpoint,
        votes: record.payload?.votes,
        adjustedBy: record.payload?.adjustedBy || 'auto',
      })),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const revertComfortAdjustment = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const adjustment = await AdaptationLog.findById(req.params.adjustmentId);
    if (!adjustment) return res.status(404).json({ error: 'Adjustment not found' });

    const zoneKey = adjustment.zone_id || adjustment.payload?.zoneKey;
    const oldSetpoint = Number(adjustment.payload?.old_setpoint);
    if (!zoneKey || !Number.isFinite(oldSetpoint)) {
      return res.status(400).json({ error: 'Adjustment cannot be reverted' });
    }

    const patched = await patchLatestScheduleSetpoint(zoneKey, oldSetpoint);
    await AdaptationLog.create({
      building_id: 'HQ-TOWER-01',
      type: 'comfort_revert',
      zone_id: zoneKey,
      zone_name: adjustment.zone_name,
      message: `Reverted comfort adjustment to ${oldSetpoint}°C`,
      payload: {
        revertedFrom: String(adjustment._id),
        old_setpoint: oldSetpoint,
        revertedBy: req.user?.username || req.user?.email || 'admin',
      },
      timestamp: new Date(),
    });

    return res.json({ message: 'Adjustment reverted', patched, zone: zoneKey, old_setpoint: oldSetpoint });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const runComfortAdjustmentCycle = async (emitEvent) => {
  if (!getDBStatus()) {
    console.warn('[CRON-FEEDBACK] Skipped cycle: DB offline');
    return;
  }

  const settings = await loadComfortSettings();
  const cycleStartedAt = Date.now();
  console.log('[CRON-FEEDBACK] Cycle start', {
    at: new Date().toISOString(),
    threshold: settings.voteThreshold,
    cooldown_ms: settings.cooldownMs,
  });

  try {
    const rows = await buildFeedbackSummaryRows();
    const withVotes = rows.filter((r) => (r.totalVotes || 0) > 0).length;
    console.log('[CRON-FEEDBACK] Loaded summary rows', { zones: rows.length, withVotes });

    const latestSchedule = await Schedule.findOne({ building_id: 'HQ-TOWER-01' }).sort({ generated_at: -1 }).lean();
    const nowHour = new Date().getHours();
    const currentHourRow = latestSchedule?.schedule?.find((row) => row.hour === nowHour);

    const currentSetpointByZone = new Map();
    if (currentHourRow?.zones) {
      currentHourRow.zones.forEach((zone) => {
        currentSetpointByZone.set(zone.zone_id, zone.hvac_setpoint_c);
      });
    } else {
      console.warn('[CRON-FEEDBACK] Missing current-hour schedule row', {
        nowHour,
        hasSchedule: Boolean(latestSchedule),
      });
    }

    let triggered = 0;

    for (const row of rows) {
      const hotVotes = Number(row.too_hot || 0);
      const coldVotes = Number(row.too_cold || 0);

      if (hotVotes < settings.voteThreshold && coldVotes < settings.voteThreshold) {
        continue;
      }

      const last = recentAdjustments.get(row.zoneId);
      if (last && (Date.now() - last.createdAt) < settings.cooldownMs) {
        console.log('[CRON-FEEDBACK] Cooldown skip', {
          zoneKey: row.zoneKey,
          zoneName: row.zoneName,
          hotVotes,
          coldVotes,
          since_ms: Date.now() - last.createdAt,
        });
        continue;
      }

      let adjustment = null;
      let votes = 0;

      if (hotVotes >= settings.voteThreshold && coldVotes >= settings.voteThreshold) {
        if (hotVotes === coldVotes) {
          console.log('[CRON-FEEDBACK] Tie skip', { zoneKey: row.zoneKey, hotVotes, coldVotes });
          continue;
        }
        if (hotVotes > coldVotes) {
          adjustment = 'decrease_temp';
          votes = hotVotes;
        } else {
          adjustment = 'increase_temp';
          votes = coldVotes;
        }
      } else if (hotVotes >= settings.voteThreshold) {
        adjustment = 'decrease_temp';
        votes = hotVotes;
      } else {
        adjustment = 'increase_temp';
        votes = coldVotes;
      }

      const currentSetpoint = Number(currentSetpointByZone.get(row.zoneKey) ?? 24);

      console.log('[CRON-FEEDBACK] Triggering adjustment', {
        zoneKey: row.zoneKey,
        zoneName: row.zoneName,
        adjustment,
        votes,
        current_setpoint: currentSetpoint,
      });

      try {
        const aiStartedAt = Date.now();
        const aiResult = await postAI('/feedback-adjust', {
          zoneId: row.zoneId,
          adjustment,
          votes,
          current_setpoint: currentSetpoint,
        });

        console.log('[CRON-FEEDBACK] AI response', {
          zoneKey: row.zoneKey,
          elapsed_ms: Date.now() - aiStartedAt,
          action: aiResult?.action,
          new_setpoint: aiResult?.new_setpoint,
        });

        const newSetpoint = Number(aiResult?.new_setpoint);
        let patched = false;
        if (Number.isFinite(newSetpoint)) {
          patched = await patchLatestScheduleSetpoint(row.zoneKey, newSetpoint);
          console.log('[CRON-FEEDBACK] Schedule patch', {
            zoneKey: row.zoneKey,
            patched,
            new_setpoint: newSetpoint,
          });
        } else {
          console.warn('[CRON-FEEDBACK] Non-numeric new_setpoint from AI', {
            zoneKey: row.zoneKey,
            value: aiResult?.new_setpoint,
          });
        }

        const complaintType = adjustment === 'increase_temp' ? 'too_cold' : 'too_hot';
        const reason = `${votes} employees reported ${complaintType}`;

        await Anomaly.create({
          zone_id: row.zoneKey,
          zone_name: row.zoneName,
          timestamp: new Date(),
          severity: 'warning',
          detection_method: 'comfort_adjustment',
          message: reason,
          acknowledged: false,
          resolved: false,
        });

        const payload = {
          zoneId: row.zoneId,
          zoneKey: row.zoneKey,
          zoneName: row.zoneName,
          action: aiResult?.action || adjustment,
          zone: row.zoneKey,
          old_setpoint: currentSetpoint,
          new_setpoint: Number.isFinite(newSetpoint) ? newSetpoint : null,
          votes,
          reason,
          trigger: reason,
          adjustment,
          timestamp: new Date().toISOString(),
          triggeredAt: new Date().toISOString(),
          schedulePatched: patched,
        };

        recentAdjustments.set(row.zoneId, { payload, createdAt: Date.now() });

        let adaptationId = null;
        try {
          const doc = await AdaptationLog.create({
            building_id: 'HQ-TOWER-01',
            type: 'comfort_adjustment',
            zone_id: row.zoneKey,
            zone_name: row.zoneName,
            message: reason,
            payload,
            timestamp: new Date(),
          });
          adaptationId = String(doc._id);
        } catch (logErr) {
          console.warn('[CRON-FEEDBACK] AdaptationLog save failed', {
            zoneKey: row.zoneKey,
            zoneName: row.zoneName,
            error: logErr?.message || logErr,
          });
        }

        const adaptationEvent = {
          id: adaptationId,
          type: 'comfort_adjustment',
          zoneKey: row.zoneKey,
          zoneName: row.zoneName,
          message: reason,
          timestamp: new Date().toISOString(),
          payload,
        };

        if (typeof emitEvent === 'function') {
          emitEvent('comfort_adjustment', payload);
          emitEvent('adaptation_event', adaptationEvent);
          console.log('[CRON-FEEDBACK] Emitted comfort_adjustment + adaptation_event', {
            zoneKey: row.zoneKey,
            zoneName: row.zoneName,
            new_setpoint: payload.new_setpoint,
          });
        } else {
          console.warn('[CRON-FEEDBACK] No emitEvent provided; socket event not sent', { zoneKey: row.zoneKey });
        }

        triggered += 1;
      } catch (zoneErr) {
        console.error('[CRON-FEEDBACK] Adjustment failed', {
          zoneKey: row.zoneKey,
          zoneName: row.zoneName,
          error: zoneErr?.message || zoneErr,
        });
      }
    }

    console.log('[CRON-FEEDBACK] Cycle done', {
      triggered,
      elapsed_ms: Date.now() - cycleStartedAt,
    });
  } catch (e) {
    console.error('[CRON-FEEDBACK] Cycle failed', { error: e?.message || e });
  }
};
