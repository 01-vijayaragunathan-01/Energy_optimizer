import User from '../models/User.js';
import jwt from 'jsonwebtoken';
import { getDBStatus } from '../db.js';

const JWT_SECRET = process.env.JWT_SECRET;

export const register = async (req, res) => {
  if (!JWT_SECRET) return res.status(500).json({ error: 'Server misconfigured (JWT_SECRET missing)' });
  if (!getDBStatus()) return res.status(503).json({ error: 'Database is offline' });
  const { username, email, password } = req.body;

  try {
    // Check if user already exists
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }

    // Create new user
    const newUser = new User({ username, email, password });
    await newUser.save();

    // Create JWT
    const token = jwt.sign({ id: newUser._id, username: newUser.username }, JWT_SECRET, { expiresIn: '1d' });
    
    res.status(201).json({
      message: 'Registration successful',
      token,
      user: { id: newUser._id, username: newUser.username, email: newUser.email }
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

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    // Create JWT
    const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: '1d' });
    
    res.json({
      message: 'Login successful',
      token,
      user: { id: user._id, username: user.username, email: user.email }
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
