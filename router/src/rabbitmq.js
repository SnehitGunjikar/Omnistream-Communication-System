const amqp = require('amqplib');

let channel;

async function connectRabbit() {
  if (channel) return channel;

  const conn = await amqp.connect(process.env.RABBIT_URL || 'amqp://localhost');
  channel = await conn.createChannel();

  await channel.assertQueue('email_queue');
  await channel.assertQueue('sms_queue');
  await channel.assertQueue('whatsapp_queue');

  return channel;
}

async function publishToQueue(queueName, msg) {
  const ch = await connectRabbit();
  ch.sendToQueue(queueName, Buffer.from(JSON.stringify(msg)), {
    persistent: true
  });
}

module.exports = { connectRabbit, publishToQueue };
