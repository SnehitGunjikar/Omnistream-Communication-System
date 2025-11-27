const amqp = require('amqplib');
const { simulateSend } = require('./deliveryHandlers');

async function start() {
  const conn = await amqp.connect(process.env.RABBIT_URL || 'amqp://localhost');
  const channel = await conn.createChannel();

  const queues = ['email_queue', 'sms_queue', 'whatsapp_queue'];

  for (const q of queues) {
    await channel.assertQueue(q);
    channel.consume(q, async (msg) => {
      if (!msg) return;
      const payload = JSON.parse(msg.content.toString());
      console.log('Received from queue', q, payload);

      await simulateSend(payload);
      channel.ack(msg);
    });
  }

  console.log('Delivery Service consuming from queues...');
}

start().catch(console.error);
