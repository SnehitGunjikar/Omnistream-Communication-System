const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { publishToQueue } = require('./rabbitmq');
const { logEvent } = require('./loggerClient');

const router = express.Router();

// naive in-memory dedupe: key = channel+to+body
const sentMessages = new Set();

router.post('/messages', async (req, res) => {
  const { channel, to, body } = req.body;
  const traceId = uuidv4();

  // basic validation
  if (!channel || !to || !body) {
    return res.status(400).json({ error: 'channel, to, body are required' });
  }

  if (!['email', 'sms', 'whatsapp'].includes(channel)) {
    return res.status(400).json({ error: 'Invalid channel' });
  }

  const dedupeKey = `${channel}:${to}:${body}`;

  await logEvent({
    traceId,
    span: 'router.request_received',
    message: 'Incoming message',
    meta: { channel, to }
  });

  if (sentMessages.has(dedupeKey)) {
    await logEvent({
      traceId,
      span: 'router.deduplicated',
      message: 'Duplicate message ignored',
      meta: { dedupeKey }
    });
    return res.status(200).json({ status: 'duplicate_ignored', traceId });
  }

  // Decide which queue
  const queueMap = {
    email: 'email_queue',
    sms: 'sms_queue',
    whatsapp: 'whatsapp_queue'
  };

  const payload = { channel, to, body, traceId };

  try {
    await publishToQueue(queueMap[channel], payload);
    sentMessages.add(dedupeKey);

    await logEvent({
      traceId,
      span: 'router.routed',
      message: `Message routed to ${queueMap[channel]}`,
      meta: { queue: queueMap[channel] }
    });

    return res.status(202).json({ status: 'queued', traceId });
  } catch (err) {
    await logEvent({
      traceId,
      span: 'router.error',
      message: 'Failed to route message',
      level: 'error',
      meta: { error: err.message }
    });
    return res.status(500).json({ error: 'Failed to route message', traceId });
  }
});

module.exports = router;
