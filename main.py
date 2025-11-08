from datetime import datetime
from typing import Dict

from fastapi import FastAPI, HTTPException, Response

from data import get_route
from models import DriverRouteResponse, DriverRouteSubmission, RouteInfoResponse, BusInfoResponse
from utils import ROUTE_ID_TO_ROUTE_NAME

app = FastAPI()

driver_assignments: Dict[str, DriverRouteResponse] = {}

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

bus_info = []

@app.post("/api/driver/onboard/")
async def submit_driver_route(route_id: str, plate: str, gb: int) -> Response:
    bus_info.append((plate, route_id, gb))
    print(bus_info)
    return Response(status_code=200)


@app.post("/api/passenger/board/")
async def passenger_board(route_id: str, gb: int, stop_id: int) -> Response:
    return Response(status_code=200)

@app.post("/api/passenger/alight/")
async def passenger_alight(plate: str, stop_id: int) -> Response:
    return Response(status_code=200)


@app.get("/api/route_info/plate/", response_model=BusInfoResponse)
async def get_bus_info(plate: str) -> BusInfoResponse:
    if '-' in plate:
        plate = plate.replace('-', '')
    
    for bus in bus_info:
        if bus[0] == plate:
            stop_list = get_route(bus[1], bus[2]).stops
            return BusInfoResponse(
                plate=bus[0],
                route_id=bus[1],
                gb=bus[2],
                route_name=ROUTE_ID_TO_ROUTE_NAME[bus[1]],
                stop_list=[stop.name for stop in stop_list]
            )
            
    raise HTTPException(status_code=404, detail="Bus not found")