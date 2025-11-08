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
- `GET /api/route_info/?route_id=&gb=`
- `GET /api/route_info/plate/?plate=`
- `GET /api/route_info/eta/?route_id=&gb=`
- `POST /api/passenger/board/?route_id=&gb=&stop_id=`
- `POST /api/passenger/alight/?plate=&stop_id=`

Sample data lives in `data.js`:
- routes: `0100000100` (gb: 0), `0200000200` (gb: 1)
- plates: `ABC123` → `0100000100` (gb 0), `ZZZ999` → `0200000200` (gb 1)

### Health check
- `GET /health` → `{ ok: true }`


