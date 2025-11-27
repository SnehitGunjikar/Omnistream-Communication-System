const express = require('express');
const bodyParser = require('body-parser');
const routes = require('./routes');
const { connectRabbit } = require('./rabbitmq');

const app = express();
app.use(bodyParser.json());

app.use('/api', routes);

const PORT = process.env.PORT || 3000;

app.listen(PORT, async () => {
  await connectRabbit();
  console.log(`Task Router Service running on port ${PORT}`);
});
