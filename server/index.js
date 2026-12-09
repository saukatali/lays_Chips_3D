import { createApp } from './app.js';

const { app, db, config } = createApp();

const server = app.listen(config.port, '127.0.0.1', () => {
  const gatewayStatus = config.razorpay.configured
    ? `Razorpay ${config.paymentMode.toUpperCase()} mode active`
    : `Razorpay unconfigured (${config.razorpay.missingKeys.join(', ')})`;

  console.info(
    `[CRUNCH-LAB API] Listening on http://127.0.0.1:${config.port} | DB: ${config.dbPath} | ${gatewayStatus}`
  );
});

function shutdown(signal) {
  console.info(`[CRUNCH-LAB API] Received ${signal}, closing server & SQLite...`);
  server.close(() => {
    try {
      db.close();
    } catch {
      // ignore close errors
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

