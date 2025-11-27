const { logEvent } = require('./loggerClient');
const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, '..', 'data');
const dataFile = path.join(dataDir, 'deliveries.json');

function ensureStore() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(dataFile)) fs.writeFileSync(dataFile, '[]');
}

function loadDeliveries() {
  try {
    ensureStore();
    const raw = fs.readFileSync(dataFile, 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveDeliveries(list) {
  try {
    fs.writeFileSync(dataFile, JSON.stringify(list, null, 2));
  } catch {}
}

const deliveries = loadDeliveries();

async function simulateSend({ channel, to, body, traceId }, attempt = 1) {
  const MAX_RETRIES = 3;

  await logEvent({
    traceId,
    span: 'delivery.attempt',
    message: `Attempt ${attempt} to deliver via ${channel}`,
    meta: { channel, to }
  });

  // simulate random failure
  const fail = Math.random() < 0.3; 

  if (fail && attempt < MAX_RETRIES) {
    return simulateSend({ channel, to, body, traceId }, attempt + 1);
  }

  // record final state
  const status = fail ? 'failed' : 'delivered';
  deliveries.push({ channel, to, body, status, attempts: attempt, traceId });
  saveDeliveries(deliveries);

  await logEvent({
    traceId,
    span: 'delivery.final',
    message: `Delivery ${status}`,
    meta: { attempts: attempt, channel, to }
  });

  console.log(`Delivery result:`, { channel, to, body, status, attempts: attempt });
}

module.exports = { simulateSend, deliveries };
