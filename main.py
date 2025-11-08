from fastapi import FastAPI, HTTPException, Response

from data import get_route
from models import DriverRouteSubmission, RouteInfoResponse, BusInfoResponse
from database import (
    init_db,
    save_driver_route,
    get_driver_route_by_plate,
)

app = FastAPI()

@app.on_event("startup")
async def startup_event() -> None:
    init_db()


def _normalize_plate(plate: str) -> str:
    return plate.replace('-', '').upper()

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
async def submit_driver_route(payload: DriverRouteSubmission) -> BusInfoResponse:
    normalized_plate = _normalize_plate(payload.plate)
    route = get_route(payload.route_id, payload.gb)

    if not route.stops:
        raise HTTPException(status_code=404, detail="Bus not found")

    stop_list = [stop.name for stop in route.stops]
    record = save_driver_route(
        plate=normalized_plate,
        route_id=payload.route_id,
        gb=payload.gb,
        route_name=route.name,
        stop_list=stop_list,
    )

    return BusInfoResponse(
        plate=record["plate"],
        route_id=record["route_id"],
        gb=record["gb"],
        route_name=record["route_name"],
        stop_list=record["stop_list"],
    )


@app.post("/api/passenger/board/")
async def passenger_board(route_id: str, gb: int, stop_id: int) -> Response:
    return Response(status_code=200)

@app.post("/api/passenger/alight/")
async def passenger_alight(plate: str, stop_id: int) -> Response:
    return Response(status_code=200)


@app.get("/api/route_info/plate/", response_model=BusInfoResponse)
async def get_bus_info(plate: str) -> BusInfoResponse:
    normalized_plate = _normalize_plate(plate)
    record = get_driver_route_by_plate(normalized_plate)

    if record is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    return BusInfoResponse(
        plate=record["plate"],
        route_id=record["route_id"],
        gb=record["gb"],
        route_name=record["route_name"],
        stop_list=record["stop_list"],
    )
