import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import cron from 'node-cron';
import { createServer } from 'http';
import { Server } from 'socket.io';

import { connectDB } from './db.js';

// Routes
import healthRoutes   from './routes/healthRoutes.js';
import liveRoutes     from './routes/liveRoutes.js';
import scheduleRoutes from './routes/scheduleRoutes.js';
import anomalyRoutes  from './routes/anomalyRoutes.js';
import kpiRoutes      from './routes/kpiRoutes.js';
import utilsRoutes    from './routes/utilsRoutes.js';
import zoneRoutes     from './routes/zoneRoutes.js';
import energyRoutes   from './routes/energyRoutes.js';
import weatherRoutes  from './routes/weatherRoutes.js';
import authRoutes     from './routes/authRoutes.js';
import feedbackRoutes from './routes/feedbackRoutes.js';
import simulateRoutes from './routes/simulateRoutes.js';
import adminRoutes    from './routes/adminRoutes.js';
import userRoutes     from './routes/userRoutes.js';

// CRON helpers (imported lazily to avoid circular at startup)
import { refreshScheduleCache } from './controllers/scheduleController.js';
import { refreshAnomalyCache }  from './controllers/anomalyController.js';
import { runComfortAdjustmentCycle } from './controllers/feedbackController.js';
import { healthCheck } from './controllers/healthController.js';

const app  = express();
const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';
const isDev = NODE_ENV !== 'production';

const defaultAllowedOrigins = isDev
  ? [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]
  : [];

const allowedOrigins = (process.env.ALLOWED_ORIGINS || process.env.APP_ORIGIN || defaultAllowedOrigins.join(','))
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const isLocalNetworkOrigin = (origin) => {
  try {
    const u = new URL(origin);
    const host = u.hostname;

    if (host === 'localhost' || host === '127.0.0.1') return true;

    // Private IPv4 ranges: 10.0.0.0/8, 192.168.0.0/16, 172.16.0.0/12
    if (/^10\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(host)) return true;
    if (/^192\.168\.(\d{1,3})\.(\d{1,3})$/.test(host)) return true;

    const m = host.match(/^172\.(\d{1,2})\.(\d{1,3})\.(\d{1,3})$/);
    if (m) {
      const n = Number(m[1]);
      if (n >= 16 && n <= 31) return true;
    }

    return false;
  } catch {
    return false;
  }
};

const allowOrigin = (origin, cb) => {
  // Allow non-browser clients (no Origin header)
  if (!origin) return cb(null, true);
  if (allowedOrigins.includes(origin)) return cb(null, true);

  if (isDev && isLocalNetworkOrigin(origin)) {
    console.warn('[CORS] Allowing dev local-network origin:', origin);
    return cb(null, true);
  }

  console.warn('[CORS] Blocked origin:', origin);
  return cb(new Error(`CORS blocked for origin: ${origin}`));
};

const corsOptions = {
  origin: allowOrigin,
  credentials: true,
};

// Socket.IO setup
const httpServer = createServer(app);
export const io = new Server(httpServer, {
  cors: { origin: allowOrigin, methods: ['GET', 'POST', 'PATCH', 'DELETE'], credentials: true },
});

io.on('connection', (socket) => {
  console.log(`[SOCKET] Client connected: ${socket.id}`);
  socket.on('disconnect', () => console.log(`[SOCKET] Client disconnected: ${socket.id}`));
});

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors(corsOptions));
app.use(helmet());
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Response-time header
app.use((req, res, next) => {
  const t0 = Date.now();
  res.on('finish', () => {
    if (!res.headersSent) return;
    try { res.setHeader('X-Response-Time', `${Date.now() - t0}ms`); } catch {}
  });
  next();
});

// ── Mount routes under /api ───────────────────────────────────────────────────
app.use('/api', healthRoutes);
app.use('/api', liveRoutes);
app.use('/api', scheduleRoutes);
app.use('/api', anomalyRoutes);
app.use('/api', kpiRoutes);
app.use('/api', utilsRoutes);
app.use('/api', zoneRoutes);
app.use('/api', energyRoutes);
app.use('/api', weatherRoutes);
app.use('/api', feedbackRoutes);
app.use('/api', simulateRoutes);
app.use('/api', adminRoutes);
app.use('/api', userRoutes);
app.use('/api/auth', authRoutes);

// 404 fallback
app.use((req, res) => res.status(404).json({ error: `Route ${req.path} not found` }));

// ── CRONs ─────────────────────────────────────────────────────────────────────
// Every hour — refresh optimization schedule
cron.schedule('0 * * * *', () => {
  console.log('[CRON] Hourly schedule refresh...');
  refreshScheduleCache();
});

// Every 5 minutes — refresh anomaly detection
cron.schedule('*/5 * * * *', () => {
  refreshAnomalyCache();
});

// Every 30 seconds — evaluate occupant comfort feedback and auto-adjust (demo-friendly)
cron.schedule('*/30 * * * * *', () => {
  runComfortAdjustmentCycle((eventName, payload) => {
    if (io) io.emit(eventName, payload);
  });
});

// Every 60 seconds — publish service health summary
cron.schedule('* * * * *', async () => {
  try {
    const req = {};
    const res = {
      json(payload) {
        if (io) io.emit('health_update', { ...payload, timestamp: new Date().toISOString() });
      },
    };
    await healthCheck(req, res);
  } catch (error) {
    console.warn('[CRON] Health update failed:', error?.message || error);
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────
const start = async () => {
  await connectDB();
  
  // Start the 30s ingestion simulator dynamically
  import('./simulator.js');

  httpServer.listen(PORT, () => {
    console.log(`[SERVER] EcoSmart API Gateway on http://localhost:${PORT}`);
    console.log(`[SERVER] AI Engine: ${process.env.AI_ENGINE_URL || 'http://localhost:8000'}`);
    console.log(`[SERVER] Layers: INGESTION → PROCESSING → STORAGE → PRESENTATION`);
  });

  httpServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[SERVER] Port ${PORT} is already in use.`);
      console.error(`[SERVER] Run: Get-NetTCPConnection -LocalPort ${PORT} | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`);
      process.exit(1);
    } else {
      throw err;
    }
  });
};

start();
