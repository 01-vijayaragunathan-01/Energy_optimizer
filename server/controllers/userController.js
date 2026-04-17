import User from '../models/User.js';
import { getDBStatus } from '../db.js';

const userProjection = 'username email role lastLogin isActive createdAt updatedAt';

export const listUsers = async (_req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const users = await User.find().select(userProjection).sort({ createdAt: 1 }).lean();
    return res.json({ users });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const updateUserRole = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  const role = String(req.body?.role || '');
  if (!['admin', 'operator', 'viewer'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }

  try {
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select(userProjection).lean();
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.locals.auditResourceId = user._id;
    return res.json({ user });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export const deactivateUser = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });

  try {
    const user = await User.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true }).select(userProjection).lean();
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.locals.auditResourceId = user._id;
    return res.json({ user });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
