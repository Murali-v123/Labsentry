const mongoose = require('mongoose');
const { loadEnv } = require('./config/env');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');

async function startServer() {
  const config = loadEnv();
  await connectDB(config.mongoUri);

  const app = createApp(config);

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.info(`[SERVER] LabSentry API listening on port ${config.port} (${config.nodeEnv})`);
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.info(`[SERVER] Received ${signal}. Shutting down gracefully...`);

    server.close(async (err) => {
      if (err) {
        console.error('[SERVER] Error closing HTTP server:', err.message);
      }
      try {
        await mongoose.connection.close();
        console.info('[DB] MongoDB connection closed');
      } catch (dbErr) {
        console.error('[DB] Error closing MongoDB connection:', dbErr.message);
      }
      process.exit(err ? 1 : 0);
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('[SERVER] Fatal startup error:', err.message);
  process.exit(1);
});
