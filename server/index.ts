import express from 'express';
import { getDealerships, getStates } from './volvo';

const PORT = 8081;
const app = express();

app.get('/api/states', async (req, res) => res.json(await getStates()));

app.get('/', async (req, res) => {
  try {
    const dealerships = await getDealerships();
    res.send(dealerships);
  } catch (e) {
    res.status(500).send(e);
  }
});

app.listen(PORT, () => {
  console.log(`Listening on port ${PORT}..`);
});
