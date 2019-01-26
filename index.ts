import express from 'express';
import { getDealerships } from './volvo';

const PORT = 8080;
const app = express();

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
