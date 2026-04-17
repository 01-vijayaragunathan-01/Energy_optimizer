import AuditLog from '../models/AuditLog.js';
import SystemConfig from '../models/SystemConfig.js';
import Zone from '../models/Zone.js';
import { getDBStatus } from '../db.js';

const getOrCreateConfig = async () => {
  const defaults = {
    buildingName: 'HQ Tower 01',
    aiEngineUrl: process.env.AI_ENGINE_URL || 'http://localhost:8000',
    liveIngestionInterval: '*/30 * * * * *',
    feedbackAutoAdjustInterval: '*/30 * * * * *',
    jwtExpiryHours: 24,
  };

  return SystemConfig.findOneAndUpdate({}, { $setOnInsert: defaults }, { upsert: true, new: true, setDefaultsOnInsert: true });
};

export const getSystemConfig = async (_req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const [config, zoneCount] = await Promise.all([
      getOrCreateConfig(),
      Zone.countDocuments(),
    ]);

    return res.json({
      config: {
        buildingName: config.buildingName,
        aiEngineUrl: config.aiEngineUrl,
        liveIngestionInterval: config.liveIngestionInterval,
        feedbackAutoAdjustInterval: config.feedbackAutoAdjustInterval,
        jwtExpiryHours: config.jwtExpiryHours,
        zoneCount,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const updateSystemConfig = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const config = await getOrCreateConfig();
    const next = await SystemConfig.findByIdAndUpdate(
      config._id,
      {
        buildingName: req.body?.buildingName ?? config.buildingName,
        aiEngineUrl: req.body?.aiEngineUrl ?? config.aiEngineUrl,
        liveIngestionInterval: req.body?.liveIngestionInterval ?? config.liveIngestionInterval,
        feedbackAutoAdjustInterval: req.body?.feedbackAutoAdjustInterval ?? config.feedbackAutoAdjustInterval,
        jwtExpiryHours: req.body?.jwtExpiryHours ?? config.jwtExpiryHours,
      },
      { new: true },
    ).lean();

    res.locals.auditResourceId = next._id;
    return res.json({ config: next });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const getAuditLogs = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));

  try {
    const [logs, total] = await Promise.all([
      AuditLog.find().sort({ timestamp: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      AuditLog.countDocuments(),
    ]);

    return res.json({ logs, total, page, pageSize });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
