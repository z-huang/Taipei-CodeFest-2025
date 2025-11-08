from fastapi import APIRouter, HTTPException, Response

from data import get_route
import database
from database import DriverRoutesDB
from models import PassengerStatusResponse

router = APIRouter(prefix="/api/passenger")


def _require_db() -> DriverRoutesDB:
    if database.db is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    return database.db


@router.post("/board")
async def passenger_board(route_id: str, gb: int, stop_id: int) -> Response:
    route = get_route(route_id, gb)

    if not route.stops:
        raise HTTPException(status_code=404, detail="Route not found")

    db = _require_db()
    db.ensure_route_stop_entries(
        route_id,
        gb,
        [stop.name for stop in route.stops],
    )

    try:
        db.update_passenger_action(route_id, gb, stop_id - 1, 'board', 1)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Stop not found") from exc

    return Response(status_code=200)


@router.post("/alight")
async def passenger_alight(plate: str, stop_id: int) -> Response:
    from utils import normalize_plate
    normalized_plate = normalize_plate(plate)
    db = _require_db()
    record = db.get_driver_route_by_plate(normalized_plate)

    if record is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    try:
        db.update_passenger_action(record["route_id"], record["gb"], stop_id - 1, 'alight', 1)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Stop not found") from exc

    return Response(status_code=200)


@router.get("/status", response_model=PassengerStatusResponse)
async def passenger_status(route_id: str, gb: int, stop_id: int) -> PassengerStatusResponse:
    route = get_route(route_id, gb)
    arriving = False
    for bus in route.buses:
        if bus.station_idx + 1 == stop_id - 1:
            arriving = True
            break

    return PassengerStatusResponse(arriving=arriving)