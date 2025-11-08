from fastapi import APIRouter, HTTPException, Response

from data import get_route
import database
from database import DriverRoutesDB
from models import BusInfoResponse, DriverStatusResponse
from utils import normalize_plate

router = APIRouter(prefix="/api/driver")


def _require_db() -> DriverRoutesDB:
    if database.db is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    return database.db


@router.post("/onboard", response_model=BusInfoResponse)
async def submit_driver_route(route_id: str, plate: str, gb: int) -> BusInfoResponse:
    normalized_plate = normalize_plate(plate)
    route = get_route(route_id, gb)

    if not route.stops:
        raise HTTPException(status_code=404, detail="Bus not found")

    stop_list = [stop.name for stop in route.stops]
    db = _require_db()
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


@router.post("/offboard")
async def delete_driver(plate: str) -> Response:
    normalized_plate = normalize_plate(plate)
    db = _require_db()
    deleted = db.delete_driver_route(normalized_plate)

    if not deleted:
        raise HTTPException(status_code=404, detail="Bus not found")

    return Response(status_code=204)


@router.get("/status", response_model=DriverStatusResponse)
async def get_driver_status(plate: str) -> DriverStatusResponse:
    normalized_plate = normalize_plate(plate)
    db = _require_db()
    record = db.get_driver_route_by_plate(normalized_plate)
    if record is None:
        raise HTTPException(status_code=404, detail="Bus not found")
    route = get_route(record["route_id"], record["gb"])
    bus = route.get_bus_by_plate(normalized_plate)

    if bus is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    db.reset_stop_counts(bus.route_id, record["gb"], bus.station_idx + 1)

    # Get the demand for the next stop
    demand = db.query_route_demand(bus.route_id, record["gb"], bus.station_idx + 1)
    board_count = demand.board_count if demand else 0
    alight_count = demand.alight_count if demand else 0

    return DriverStatusResponse(
        next_stop_name=bus.next_station_name,
        board_count=board_count,
        alight_count=alight_count,
    )