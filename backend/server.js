import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDb, pool } from './db.js';
import authRoutes from './routes/authRoutes.js';
import dataRoutes from './routes/dataRoutes.js';

dotenv.config();

export const app = express();
app.disable('x-powered-by');
const PORT = process.env.PORT || 5000;

for (const key of ['DATABASE_URL', 'JWT_SECRET']) {
  if (!process.env[key]?.trim()) throw new Error(`Missing ${key}`);
}

const allowedOrigins = new Set((process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',').map(value => value.trim()).filter(Boolean));
if (process.env.VERCEL === '1') {
  allowedOrigins.add('https://anhhtuann.duckdns.org');
  allowedOrigins.add('https://portfolio.vercel.app');
}
app.use(cors({
  origin: (origin, callback) => callback(null, Boolean(origin && allowedOrigins.has(origin)))
}));

// Vercel caps function payloads. Keep the existing limit on standalone hosts.
app.use(express.json({ limit: process.env.VERCEL === '1' ? '3mb' : '50mb' }));

// Admin mutations must be visible immediately on the public site and admin reads must stay private.
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/data', dataRoutes);

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res.status(503).json({ status: 'unavailable', database: 'disconnected' });
  }
});

app.use((_req, res) => res.status(404).json({ success: false, message: 'Not found.' }));

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request too large.' });
  }
  if (error.status === 400) {
    return res.status(400).json({ success: false, message: 'Invalid request.' });
  }
  console.error('API request failed:', error.code || error.name);
  return res.status(500).json({ success: false, message: 'Internal server error.' });
});

// Vercel imports the handler using an existing schema.
if (process.env.VERCEL !== '1') {
  initDb()
    .then(() => app.listen(PORT, () => console.log(`Server running on port ${PORT}`)))
    .catch(async (error) => {
      console.error('Database initialization failed:', error.code || error.name);
      process.exitCode = 1;
      await pool.end();
    });
}

export default app;
