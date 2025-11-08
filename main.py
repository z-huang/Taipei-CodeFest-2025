import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware

from data import get_route
from models import *
from database import DriverRoutesDB
from utils import normalize_plate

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

@app.get("/")
async def root():
    return {"message": "Hello World"}


@app.get(f"/api/route_info/", response_model=RouteInfoResponse)
async def fetch_route_info(route_id: str, gb: int) -> RouteInfoResponse:
    route = get_route(route_id, gb)

    if not route.stops:
        raise HTTPException(status_code=404, detail="Bus not found")

    return RouteInfoResponse(
        route_id=route_id,
        route_name=route.name,
        gb=gb,
        stop_list=[stop.name for stop in route.stops]
    )


@app.post("/api/driver/onboard/", response_model=BusInfoResponse)
async def submit_driver_route(route_id: str, plate: str, gb: int) -> BusInfoResponse:
    normalized_plate = normalize_plate(plate)
    route = get_route(route_id, gb)

    if not route.stops:
        raise HTTPException(status_code=404, detail="Bus not found")

    stop_list = [stop.name for stop in route.stops]
    record = db.save_driver_route(
        plate=normalized_plate,
        route_id=route_id,
        gb=gb,
        route_name=route.name,
        stop_list=stop_list,
    )
    db.ensure_route_stop_entries(route_id, gb, stop_list)

    return BusInfoResponse(
        plate=record["plate"],
        route_id=record["route_id"],
        gb=record["gb"],
        route_name=record["route_name"],
        stop_list=record["stop_list"],
    )


@app.post("/api/passenger/board/")
async def passenger_board(route_id: str, gb: int, stop_id: int) -> Response:
    route = get_route(route_id, gb)

    if not route.stops:
        raise HTTPException(status_code=404, detail="Route not found")

    db.ensure_route_stop_entries(
        route_id,
        gb,
        [stop.name for stop in route.stops],
    )

    try:
        db.update_passenger_action(route_id, gb, stop_id, 'board', 1)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Stop not found") from exc

    return Response(status_code=200)


@app.post("/api/passenger/alight/")
async def passenger_alight(plate: str, stop_id: int) -> Response:
    normalized_plate = normalize_plate(plate)
    record = db.get_driver_route_by_plate(normalized_plate)

    if record is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    try:
        db.update_passenger_action(record["route_id"], record["gb"], stop_id, 'alight', 1)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Stop not found") from exc

    return Response(status_code=200)


@app.get("/api/passenger/status/")
async def passenger_status(route_id: str, gb: int, stop_id: int) -> PassengerStatusResponse:
    route = get_route(route_id, gb)
    arriving = False
    for bus in route.buses:
        if bus.station_idx + 1 == stop_id:
            arriving = True
            break

    return PassengerStatusResponse(arriving=arriving)


@app.get("/api/route_info/plate/", response_model=BusInfoResponse)
async def get_bus_info(plate: str) -> BusInfoResponse:
    normalized_plate = normalize_plate(plate)
    record = db.get_driver_route_by_plate(normalized_plate)

    if record is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    return BusInfoResponse(
        plate=record["plate"],
        route_id=record["route_id"],
        gb=record["gb"],
        route_name=record["route_name"],
        stop_list=record["stop_list"],
    )


@app.post("/api/driver/offboard/")
async def delete_driver(plate: str) -> Response:
    normalized_plate = normalize_plate(plate)
    deleted = db.delete_driver_route(normalized_plate)

    if not deleted:
        raise HTTPException(status_code=404, detail="Bus not found")

    return Response(status_code=200)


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


@app.get("/api/driver/status/", response_model=DriverStatusResponse)
async def get_driver_status(plate: str) -> DriverStatusResponse:
    normalized_plate = normalize_plate(plate)
    driver_route = db.get_driver_route_by_plate(normalized_plate)
    if driver_route is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    route_id = driver_route["route_id"]
    gb = driver_route["gb"]
    
    route = get_route(route_id, gb)
    bus = route.get_bus_by_plate(normalized_plate)

    if bus is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    route_demand = db.query_route_demand(route_id, gb, bus.station_idx + 1)

    return DriverStatusResponse(
        next_stop_name=bus.next_station_name,
        board_count=route_demand["board_count"],
        alight_count=route_demand["alight_count"],
    )


@app.get("/api/route_info/eta/")
async def get_eta(route_id: str, gb: int) -> EtaResponse:
    route = get_route(route_id, gb)
    if not route.stops:
        raise HTTPException(status_code=404, detail="Route not found")
    return EtaResponse(eta=[stop.eta for stop in route.stops])
