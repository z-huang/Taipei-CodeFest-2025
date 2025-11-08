## Mock Backend (port 3000)

Simple Express server that mocks the required APIs.

### Requirements
- Node.js 18+
- Yarn

### Install
```bash
cd /Users/liang/Documents/Taipei-CodeFest-2025/mock-backend
yarn
```

### Run
```bash
yarn start
```
Server will listen on `http://localhost:3000`.

### Endpoints
- `GET /api/bus/:bus_id`
- `GET /api/bus/plate/:plate_number`
- `POST /api/bus/:bus_id/stops/:stop_id/board`
- `POST /api/bus/:plate_number/stops/:stop_id/alight`

Sample data lives in `data.js` (contains `307-1` and `202-2`, plates `ABC123`, `ZZZ999`).

### Health check
- `GET /health` → `{ ok: true }`


