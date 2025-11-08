import asyncio

import json
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware

from data import get_route
from models import *
from database import DriverRoutesDB
import database
from routers.passenger import router as passenger_router
from routers.driver import router as driver_router
from routers.route import router as route_router


class StopDataRotator:
    """Cycles through stop_*.json files every interval seconds."""

    def __init__(self, data_dir: Path, interval_seconds: int = 20):
        self.data_dir = data_dir
        self.interval_seconds = interval_seconds
        def sort_key(path: Path) -> tuple[int, str]:
            name = path.stem  # e.g. stop_12
            suffix = name.split("_", maxsplit=1)[-1]
            if suffix.isdigit():
                return (int(suffix), path.name)
            return (0, path.name)

        self._files = sorted(self.data_dir.glob("stop_*.json"), key=sort_key)
        self._index = 0
        self._current_payload: Optional[Dict[str, Any]] = None
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._thread: Optional[threading.Thread] = None

        if self._files:
            self._current_payload = self._load_file(self._files[self._index])

    def _load_file(self, file_path: Path) -> Dict[str, Any]:
        with file_path.open(encoding="utf-8") as fh:
            data = json.load(fh)
        return {
            "file": file_path.name,
            "data": data,
        }

    def _advance(self) -> None:
        if not self._files:
            return

        with self._lock:
            self._index = (self._index + 1) % len(self._files)
            self._current_payload = self._load_file(self._files[self._index])

    def _run(self) -> None:
        while not self._stop_event.wait(self.interval_seconds):
            self._advance()

    def start(self) -> None:
        if not self._files or (self._thread and self._thread.is_alive()):
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        if self._thread:
            self._thread.join(timeout=1)
            self._thread = None

    def get_current_payload(self) -> Optional[Dict[str, Any]]:
        with self._lock:
            return self._current_payload

db: DriverRoutesDB
stop_rotator: Optional[StopDataRotator] = None

async def background_task() -> None:
    while True:
        try:
            active_routes = db.get_active_routes()
            for route_id, gb in active_routes:
                route = get_route(route_id, gb)
                print(f"Updated route: {route.name} ({route_id}, {gb}), buses: {len(route.buses)}")
                for bus in route.buses:
                    if bus.on_station:
                        demand = db.query_route_demand(route_id, gb, bus.station_idx)
                        if demand and demand["board_count"] > 0:
                            db.reset_board_count(route_id, gb, bus.station_idx)
                            print(f"Reset board count for route {route_id} {gb} stop {bus.station_idx}")
        except Exception as exc:
            print(f"Error in background task: {exc}")
        await asyncio.sleep(5)

@asynccontextmanager
async def lifespan(app: FastAPI):
    global db, stop_rotator
    db = DriverRoutesDB()
    database.db = db  # Set the global db in database module
    task = asyncio.create_task(background_task())
    stop_rotator = StopDataRotator(Path(__file__).resolve().parent / "data", interval_seconds=20)
    stop_rotator.start()

    try:
        yield
    finally:
        if stop_rotator:
            stop_rotator.stop()
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(passenger_router)
app.include_router(driver_router)
app.include_router(route_router)

@app.get("/")
async def root():
    return {"message": "Hello World"}
