import express from 'express';
import cors from 'cors';
import { routesByIdGb, plates, etasByIdGb } from './data.js';

const app = express();
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

app.use(cors({ origin: true }));
app.use(express.json());

// Health
app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// GET /api/route_info/?route_id=&gb=
app.get('/api/route_info/', (req, res) => {
  const route_id = String(req.query.route_id || '');
  const gb = Number(req.query.gb);
  if (!route_id || !Number.isFinite(gb)) {
    return res.status(400).json({ message: 'missing route_id or gb' });
  }
  const key = `${route_id}:${gb}`;
  const data = routesByIdGb[key];
  if (!data) {
    return res.status(404).json({ message: 'route not found' });
  }
  return res.json(data);
});

// GET /api/route_info/plate/?plate=
app.get('/api/route_info/plate/', (req, res) => {
  const plateRaw = String(req.query.plate || '');
  if (!plateRaw) {
    return res.status(400).json({ message: 'missing plate' });
  }
  const key = plateRaw.toUpperCase();
  const plateInfo = plates[key];
  if (!plateInfo) {
    return res.status(404).json({ message: 'plate not found' });
  }
  const routeKey = `${plateInfo.route_id}:${plateInfo.gb}`;
  const route = routesByIdGb[routeKey];
  if (!route) {
    return res.status(404).json({ message: 'route not found for plate' });
  }
  return res.json({
    plate_id: plateInfo.plate_id,
    route_id: route.route_id,
    gb: route.gb,
    route_name: route.route_name,
    stop_list: route.stop_list
  });
});

// POST /api/passenger/board/?route_id=&gb=&stop_id=
app.post('/api/passenger/board/', (req, res) => {
  const route_id = String(req.query.route_id || '');
  const gb = Number(req.query.gb);
  const stop_id = Number(req.query.stop_id);
  if (!route_id || !Number.isFinite(gb) || !Number.isFinite(stop_id)) {
    return res.status(400).json({ message: 'missing route_id, gb or stop_id' });
  }
  const key = `${route_id}:${gb}`;
  const route = routesByIdGb[key];
  if (!route) {
    return res.status(404).json({ message: 'route not found' });
  }
  if (stop_id <= 0 || stop_id > (route.stop_list?.length || 0)) {
    return res.status(404).json({ message: 'stop_id not found' });
  }
  return res.status(200).json({ status: 'ok', action: 'board', route_id, gb, stop_id });
});

// POST /api/passenger/alight/?plate=&stop_id=
app.post('/api/passenger/alight/', (req, res) => {
  const plateRaw = String(req.query.plate || '');
  const stop_id = Number(req.query.stop_id);
  if (!plateRaw || !Number.isFinite(stop_id)) {
    return res.status(400).json({ message: 'missing plate or stop_id' });
  }
  const key = plateRaw.toUpperCase();
  const plateInfo = plates[key];
  if (!plateInfo) {
    return res.status(404).json({ message: 'plate not found' });
  }
  const routeKey = `${plateInfo.route_id}:${plateInfo.gb}`;
  const route = routesByIdGb[routeKey];
  if (!route) {
    return res.status(404).json({ message: 'route not found for plate' });
  }
  if (stop_id <= 0 || stop_id > (route.stop_list?.length || 0)) {
    return res.status(404).json({ message: 'stop_id not found' });
  }
  return res.status(200).json({ status: 'ok', action: 'alight', plate: key, stop_id });
});

// GET /api/route_info/eta/?route_id=&gb=
app.get('/api/route_info/eta/', (req, res) => {
  const route_id = String(req.query.route_id || '');
  const gb = Number(req.query.gb);
  if (!route_id || !Number.isFinite(gb)) {
    return res.status(400).json({ message: 'missing route_id or gb' });
  }
  const key = `${route_id}:${gb}`;
  const route = routesByIdGb[key];
  if (!route) {
    return res.status(404).json({ message: 'route not found' });
  }
  const stopCount = route.stop_list?.length || 0;
  let eta = etasByIdGb[key];
  if (!Array.isArray(eta)) {
    eta = Array.from({ length: stopCount }, () => -1);
  } else if (eta.length !== stopCount) {
    // Normalize to stop_list length
    if (eta.length < stopCount) {
      eta = eta.concat(Array.from({ length: stopCount - eta.length }, () => -1));
    } else {
      eta = eta.slice(0, stopCount);
    }
  }
  return res.json({ route_id, gb, eta });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: 'internal error' });
});

app.listen(PORT, () => {
  console.log(`Mock backend listening on http://localhost:${PORT}`);
});


