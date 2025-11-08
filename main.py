from fastapi import FastAPI, HTTPException, Response

from data import get_route
from models import *
from database import *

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
async def submit_driver_route(route_id: str, plate: str, gb: int) -> BusInfoResponse:
    normalized_plate = _normalize_plate(plate)
    route = get_route(route_id, gb)

    if not route.stops:
        raise HTTPException(status_code=404, detail="Bus not found")

    stop_list = [stop.name for stop in route.stops]
    record = save_driver_route(
        plate=normalized_plate,
        route_id=route_id,
        gb=gb,
        route_name=route.name,
        stop_list=stop_list,
    )
    ensure_route_stop_entries(route_id, gb, stop_list)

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
    demand = query_route_demand(route_id, gb, stop_id)
    if demand

    if not route.stops:
        raise HTTPException(status_code=404, detail="Route not found")

    ensure_route_stop_entries(
        route_id,
        gb,
        [stop.name for stop in route.stops],
    )

    try:
        increment_boarding(route_id, gb, stop_id, 1)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Stop not found") from exc

    return Response(status_code=200)


@app.post("/api/passenger/alight/")
async def passenger_alight(plate: str, stop_id: int) -> Response:
    normalized_plate = _normalize_plate(plate)
    record = get_driver_route_by_plate(normalized_plate)

    if record is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    try:
        increment_alighting(record["route_id"], record["gb"], stop_id, 1)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Stop not found") from exc

    return Response(status_code=200)


@app.get("/api/passenger/status")
async def passenger_status(route_id: str, gb: int, stop_id: int) -> PassengerStatusResponse:
    demand = query_route_demand(route_id, gb, stop_id)
    if demand is None:
        return PassengerStatusResponse(arriving=False)

    route = get_route(route_id, gb)
    arriving = False
    for bus in route.buses:
        if bus.station_idx + 1 == stop_id:
            arriving = True
            break

    if arriving:
        decrement_boarding(route_id, gb, stop_id, 1)

    return PassengerStatusResponse(arriving=arriving)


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


@app.delete("/api/driver/delete/")
async def delete_driver(plate: str) -> Response:
    normalized_plate = _normalize_plate(plate)
    deleted = delete_driver_route(normalized_plate)

    if not deleted:
        raise HTTPException(status_code=404, detail="Bus not found")

    return Response(status_code=204)


@app.post("/api/driver/reset_counts/")
async def reset_driver_counts(plate: str, stop_id: int) -> Response:
    normalized_plate = _normalize_plate(plate)
    record = get_driver_route_by_plate(normalized_plate)

    if record is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    try:
        reset_stop_counts(record["route_id"], record["gb"], stop_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Stop not found") from exc

    return Response(status_code=200)


@app.get("/api/route_demand/", response_model=RouteDemandResponse)
async def get_route_demand(route_id: str, gb: int) -> RouteDemandResponse:
    demand_rows = query_route_demands(route_id, gb)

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


@app.get("/api/driver/status", response_model=DriverStatusResponse)
async def get_driver_status(plate: str) -> DriverStatusResponse:
    normalized_plate = _normalize_plate(plate)
    record = get_driver_route_by_plate(normalized_plate)
    if record is None:
        raise HTTPException(status_code=404, detail="Bus not found")
    route = get_route(record["route_id"], record["gb"])
    bus = route.get_bus_by_plate(normalized_plate)

    if bus is None:
        raise HTTPException(status_code=404, detail="Bus not found")

    return DriverStatusResponse(
        next_stop_name=bus.next_station_name,
        board_count=record["board_count"],
        alight_count=record["alight_count"],
    )


@app.get("/api/route_info/eta/")
async def get_eta(route_id: str, gb: int) -> EtaResponse:
    route = get_route(route_id, gb)
    if not route.stops:
        raise HTTPException(status_code=404, detail="Route not found")
    return EtaResponse(eta=[stop.eta for stop in route.stops])
