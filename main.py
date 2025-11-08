from fastapi import FastAPI, HTTPException
import requests

from data import get_route
from models import BusResponse

app = FastAPI()


@app.get(f"/api/bus_info/", response_model=BusResponse)
async def fetch_bus(route_id: str, gb: int) -> BusResponse:
    route = get_route(route_id, gb)
    
    if not route.stops:
        raise HTTPException(status_code=404, detail="Bus not found")

    return BusResponse(
        route_id=route_id,
        route_name=route.name,
        gb=gb,
        stop_list=[stop.name for stop in route.stops]
    )
