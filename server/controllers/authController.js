import User from '../models/User.js';
import jwt from 'jsonwebtoken';
import { getDBStatus } from '../db.js';

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const getCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: JWT_MAX_AGE_MS,
});

const serializeUser = (user) => ({
  id: user._id,
  username: user.username,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  lastLogin: user.lastLogin,
});

const issueToken = (user) =>
  jwt.sign(
    {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: '1d' },
  );

const getOptionalRequester = (req) => {
  const token = req.cookies?.token;
  if (!token || !JWT_SECRET) return null;

  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
};

export const register = async (req, res) => {
  if (!JWT_SECRET) return res.status(500).json({ error: 'Server misconfigured (JWT_SECRET missing)' });
  if (!getDBStatus()) return res.status(503).json({ error: 'Database is offline' });
  const { username, email, password, role, adminCreate } = req.body;

  try {
    // Check if user already exists
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }

    const existingUsersCount = await User.countDocuments();
    const requestedRole = ['admin', 'operator', 'viewer'].includes(role) ? role : null;
    const requester = getOptionalRequester(req);

    if (adminCreate) {
      if (requester?.role !== 'admin') {
        return res.status(403).json({ error: 'Admin authentication required to create users without logging in' });
      }
    }

    const assignedRole = existingUsersCount === 0 ? 'admin' : requestedRole || 'viewer';

    // Create new user
    const newUser = new User({ username, email, password, role: assignedRole });
    await newUser.save();

    if (!adminCreate) {
      const token = issueToken(newUser);
      res.cookie('token', token, getCookieOptions());
    }

    res.status(201).json({
      message: adminCreate ? 'User created successfully' : 'Registration successful',
      user: serializeUser(newUser),
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

export const login = async (req, res) => {
  if (!JWT_SECRET) return res.status(500).json({ error: 'Server misconfigured (JWT_SECRET missing)' });
  if (!getDBStatus()) return res.status(503).json({ error: 'Database is offline' });
  const { email, password } = req.body;

  try {
    // Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'This account has been deactivated' });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    user.lastLogin = new Date();
    await user.save();

    const token = issueToken(user);
    res.cookie('token', token, getCookieOptions());

    res.json({
      message: 'Login successful',
      user: serializeUser(user),
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

export const logout = async (_req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
  });

  return res.json({ message: 'Logged out' });
};

export const getCurrentSession = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'Database is offline' });

  try {
    const user = await User.findById(req.user?.id).lean();
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Session not found' });
    }

    return res.json({ user: serializeUser(user) });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
