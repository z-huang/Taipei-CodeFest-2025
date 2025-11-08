from fastapi import APIRouter, HTTPException

from data import get_route
import database
from database import DriverRoutesDB
from models import RouteInfoResponse, BusInfoResponse, EtaResponse
from utils import normalize_plate

router = APIRouter(prefix="/api/route_info")


def _require_db() -> DriverRoutesDB:
    if database.db is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    return database.db


@router.get("/", response_model=RouteInfoResponse)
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


@router.get("/plate", response_model=BusInfoResponse)
async def get_bus_info(plate: str) -> BusInfoResponse:
    normalized_plate = normalize_plate(plate)
    db = _require_db()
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


@router.get("/eta")
async def get_eta(route_id: str, gb: int) -> EtaResponse:
    route = get_route(route_id, gb)
    if not route.stops:
        raise HTTPException(status_code=404, detail="Route not found")
    return EtaResponse(eta=[stop.eta for stop in route.stops])