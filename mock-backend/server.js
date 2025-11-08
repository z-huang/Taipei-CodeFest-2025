import express from 'express';
import cors from 'cors';
import { busesById, busesByPlate } from './data.js';

const app = express();
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

app.use(cors({ origin: true }));
app.use(express.json());

// Health
app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// GET /api/bus/:bus_id
app.get('/api/bus/:bus_id', (req, res) => {
  const { bus_id } = req.params;
  const data = busesById[bus_id];
  if (!data) {
    return res.status(404).json({ message: 'bus_id not found' });
  }
  return res.json(data);
});

// GET /api/bus/plate/:plate_number
app.get('/api/bus/plate/:plate_number', (req, res) => {
  const { plate_number } = req.params;
  const key = String(plate_number).toUpperCase();
  const data = busesByPlate[key];
  if (!data) {
    return res.status(404).json({ message: 'plate_number not found' });
  }
  return res.json(data);
});

// POST /api/bus/:bus_id/stops/:stop_id/board
app.post('/api/bus/:bus_id/stops/:stop_id/board', (req, res) => {
  const { bus_id, stop_id } = req.params;
  const stopNum = Number(stop_id);
  if (!busesById[bus_id]) {
    return res.status(404).json({ message: 'bus_id not found' });
  }
  if (!Number.isFinite(stopNum) || stopNum <= 0) {
    return res.status(400).json({ message: 'invalid stop_id' });
  }
  const stops = busesById[bus_id].stop_list || [];
  if (stopNum > stops.length) {
    return res.status(404).json({ message: 'stop_id not found' });
  }
  return res.status(200).json({ status: 'ok', action: 'board', bus_id, stop_id: stopNum });
});

// POST /api/bus/:plate_number/stops/:stop_id/alight
app.post('/api/bus/:plate_number/stops/:stop_id/alight', (req, res) => {
  const { plate_number, stop_id } = req.params;
  const key = String(plate_number).toUpperCase();
  const stopNum = Number(stop_id);
  const bus = busesByPlate[key];
  if (!bus) {
    return res.status(404).json({ message: 'plate_number not found' });
  }
  if (!Number.isFinite(stopNum) || stopNum <= 0) {
    return res.status(400).json({ message: 'invalid stop_id' });
  }
  const stops = bus.stop_list || [];
  if (stopNum > stops.length) {
    return res.status(404).json({ message: 'stop_id not found' });
  }
  return res.status(200).json({ status: 'ok', action: 'alight', plate_number: key, stop_id: stopNum });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: 'internal error' });
});

app.listen(PORT, () => {
  console.log(`Mock backend listening on http://localhost:${PORT}`);
});


