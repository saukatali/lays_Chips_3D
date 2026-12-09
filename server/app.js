import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { loadServerConfig } from './config/env.js';
import { openDatabase } from './db/database.js';
import { createRazorpayService } from './services/razorpayService.js';
import { createCheckoutRouter } from './routes/checkoutRoutes.js';

/**
 * Builds the Express application cleanly so it can run standalone in dev/prod
 * or inside isolated integration tests with ephemeral SQLite/env overrides.
 */
export function createApp({ envOverrides = {}, razorpayClientFactory } = {}) {
  const config = loadServerConfig(envOverrides);
  const db = openDatabase(config.dbPath);
  const razorpayService = createRazorpayService(config, { razorpayClientFactory });

  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Strict origin allowlist header support when accessed directly across dev ports
  app.use('/api', (req, res, next) => {
    const allowedOrigins = new Set([
      config.clientOrigin,
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ]);
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,x-razorpay-signature,x-razorpay-event-id');
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  // Mount raw body parser BEFORE any JSON parser on webhook route so HMAC uses exact payload bytes
  app.use('/api/webhooks/razorpay', express.raw({ type: 'application/json', limit: '256kb' }));

  app.use('/api', createCheckoutRouter({ db, config, razorpayService }));

  // Serve built SPA statically in production mode (Express 5 compatible SPA fallback)
  const distDir = path.resolve(process.cwd(), 'dist');
  if (config.nodeEnv === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/')) {
        return next();
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Fallback JSON error handler without leaking secrets or stack traces
  app.use((err, req, res, next) => {
    console.error('[SERVER] Unhandled route error:', err.message);
    if (res.headersSent) return next(err);
    return res.status(500).json({
      ok: false,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred.',
    });
  });

  return { app, db, config, razorpayService };
}

