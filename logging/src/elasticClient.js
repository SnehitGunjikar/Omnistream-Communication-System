const { Client } = require('@elastic/elasticsearch');

const client = new Client({
  node: process.env.ELASTIC_URL || 'http://127.0.0.1:9200',
  maxRetries: 5,
  requestTimeout: 30000
});



function isTransient(err) {
  const msg = String(err && err.message || '');
  return (err && err.name === 'ConnectionError') || msg.includes('other side closed') || msg.includes('socket hang up') || msg.includes('ECONNRESET');
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
async function indexLog(log, attempt = 1) {
  try {
    await client.index({ index: 'service-logs', document: log });
  } catch (err) {
    if (attempt < 6 && isTransient(err)) {
      await delay(500 * Math.pow(2, attempt - 1));
      return indexLog(log, attempt + 1);
    }
    throw err;
  }
}

module.exports = { indexLog };
