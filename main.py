import asyncio

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.middleware.httpsredirect import HTTPSRedirectMiddleware
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from data import get_route
from data_rotator import StopDataRotator
from models import *
from database import DriverRoutesDB
import database
from routers.passenger import router as passenger_router
from routers.driver import router as driver_router
from routers.route import router as route_router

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
                        db.reset_board_count(route_id, gb, bus.station_idx)
                        print(f"Reset board count for route {route_id} {gb} stop {bus.station_idx}")
                        
                    # Remove previous alights for this bus
                    db.remove_previous_alights(route_id, gb, bus.plate, bus.station_idx)
                    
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

app.add_middleware(ProxyHeadersMiddleware, trusted_hosts="*")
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
