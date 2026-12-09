const mongoose = require('mongoose');

// Fail fast when DB is disconnected instead of buffering queries indefinitely.
mongoose.set('bufferCommands', false);

let listenersAttached = false;

/**
 * Connects to MongoDB using Mongoose and attaches lifecycle event loggers.
 * Exits with code 1 on initial connection failure without leaking credentials.
 *
 * @param {string} mongoUri
 * @returns {Promise<mongoose.Connection>}
 */
async function connectDB(mongoUri) {
  if (!listenersAttached) {
    listenersAttached = true;

    mongoose.connection.on('disconnected', () => {
      console.warn('[DB] MongoDB disconnected');
    });

    mongoose.connection.on('reconnected', () => {
      console.info('[DB] MongoDB reconnected');
    });

    mongoose.connection.on('error', (err) => {
      console.error('[DB] MongoDB connection error:', err.message);
    });
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10000,
    });
    console.info('[DB] Connected to MongoDB');
    return mongoose.connection;
  } catch (err) {
    console.error('[DB] Failed to connect to MongoDB:', err.message);
    console.error(
      '[DB] Troubleshooting hints: verify Atlas IP allowlist (e.g. 0.0.0.0/0 for Render), ensure special characters in DB password are URL-encoded, and include a database name in the URI (e.g. /labsentry).'
    );
    process.exit(1);
  }
}

module.exports = { connectDB };
