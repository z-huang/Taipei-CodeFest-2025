import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio

from data import get_route
from models import *
from database import DriverRoutesDB
import database
from routers.passenger import router as passenger_router
from routers.driver import router as driver_router
from routers.route import router as route_router

db: DriverRoutesDB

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
    global db
    db = DriverRoutesDB()
    database.db = db  # Set the global db in database module
    task = asyncio.create_task(background_task())
    try:
        yield
    finally:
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


@app.get("/api/route_demand/", response_model=RouteDemandResponse)
async def get_route_demand(route_id: str, gb: int) -> RouteDemandResponse:
    demand_rows = db.query_route_demands(route_id, gb)

    if not demand_rows:
        raise HTTPException(status_code=404, detail="Demand data not found")

    return RouteDemandResponse(
        route_id=route_id,
        gb=gb,
        demands=[
            StopDemand(
                stop_index=row["stop_index"],
                stop_name=row["stop_name"],
                board_count=row["board_count"],
                alight_count=row["alight_count"],
                updated_at=row["updated_at"],
            )
            for row in demand_rows
        ],
    )
