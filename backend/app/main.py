from fastapi import FastAPI, HTTPException
import requests

from data import get_route
from .models import BusResponse

app = FastAPI(title="Taipei Bus API", version="0.1.0")


def _parse_bus_id(bus_id: str) -> tuple[str, int]:
    """Split `<route_id>-<gb>` shorthand into components."""
    if "-" not in bus_id:
        raise ValueError("bus_id must be in `<route_id>-<gb>` format")

    route_id, gb_candidate = bus_id.rsplit("-", 1)
    if not route_id or not gb_candidate.isdigit():
        raise ValueError("bus_id must contain numeric direction after '-' ")

    return route_id, int(gb_candidate)


@app.get("/api/bus/{bus_id}", response_model=BusResponse)
def fetch_bus(bus_id: str) -> BusResponse:
    try:
        route_id, gb = _parse_bus_id(bus_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    try:
        route = get_route(route_id, gb)
    except requests.HTTPError as exc:
        status_code = exc.response.status_code if exc.response is not None else 500
        if status_code == 404:
            raise HTTPException(status_code=404, detail="Bus not found") from exc
        raise HTTPException(
            status_code=500,
            detail="Upstream bus service returned an error"
        ) from exc
    except Exception as exc:  # pragma: no cover - defensive
        raise HTTPException(status_code=500, detail="Failed to fetch bus data") from exc

    if not route.stops:
        raise HTTPException(status_code=404, detail="Bus not found")

    return BusResponse(
        bus_id=bus_id,
        bus_name=route.name,
        stop_list=[stop.name for stop in route.stops]
    )
