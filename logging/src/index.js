const express = require('express');
const bodyParser = require('body-parser');
const { indexLog } = require('./elasticClient');

const app = express();
app.use(bodyParser.json());

app.post('/logs', async (req, res) => {
  try {
    await indexLog(req.body);
    res.status(201).json({ status: 'logged' });
  } catch (err) {
    console.error('Elastic error', err.message);
    res.status(500).json({ error: 'Failed to log' });
  }
});

const PORT = process.env.PORT || 3002;

app.listen(PORT, () => {
  console.log(`Logging Service running on port ${PORT}`);
});
