const axios = require('axios');

const LOGGING_URL = process.env.LOGGING_URL || 'http://localhost:3002';

async function logEvent({ traceId, span, message, level = 'info', meta = {} }) {
  try {
    await axios.post(`${LOGGING_URL}/logs`, {
      traceId,
      span,
      message,
      level,
      meta,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Failed to send log', err.message);
  }
}

module.exports = { logEvent };
