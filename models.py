from pydantic import BaseModel


class RouteInfoResponse(BaseModel):
    route_id: str
    gb: int
    route_name: str
    stop_list: list[str]


class BusInfoResponse(BaseModel):
    plate: str
    route_id: str
    gb: int
    route_name: str
    stop_list: list[str]


class DriverStatusResponse(BaseModel):
    next_stop_name: str
    board_count: int
    alight_count: int


class EtaResponse(BaseModel):
    eta: list[int]


class PassengerStatusResponse(BaseModel):
    arriving: bool
