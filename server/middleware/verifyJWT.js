import jwt from 'jsonwebtoken';

export const verifyJWT = (req, res, next) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(500).json({ error: 'Server misconfigured (JWT_SECRET missing)' });
  }

  const auth = req.headers.authorization || '';
  const headerToken = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const cookieToken = req.cookies?.token || '';
  const token = cookieToken || headerToken;

  if (!token) {
    return res.status(401).json({ error: 'Missing authentication token' });
  }

  try {
    req.user = jwt.verify(token, secret);
    return next();
  } catch {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
};

const roleRank = {
  viewer: 1,
  operator: 2,
  admin: 3,
};

export const verifyRole = (requiredRole) => (req, res, next) => {
  const currentRole = req.user?.role || 'viewer';

  if ((roleRank[currentRole] || 0) < (roleRank[requiredRole] || Number.MAX_SAFE_INTEGER)) {
    return res.status(403).json({ error: `Requires ${requiredRole} role` });
  }

  return next();
};
