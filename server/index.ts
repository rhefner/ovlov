import express from 'express';
import bodyParser from 'body-parser';
import { getStateLinks, getDealershipLinksForStates, getInventoryLinksForDealerships } from './volvo';

const PORT = 8081;
const app = express();

app.use(bodyParser.json());

app.get('/api/states', async (req, res) => res.json(await getStateLinks()));

app.post('/api/dealerships', async (req, res) => {
  try {
    const dealerships = await getDealershipLinksForStates(req.body);
    res.send(dealerships);
  } catch (e) {
    res.status(500).send(e);
  }
});

app.post('/api/dealerships/inventory', async (req, res) => {
  try {
    const inventory = await getInventoryLinksForDealerships(req.body);
    res.send(inventory);
  } catch (e) {
    res.status(500).send(e);
  }
});

app.listen(PORT, () => {
  console.log(`Listening on port ${PORT}..`);
});
