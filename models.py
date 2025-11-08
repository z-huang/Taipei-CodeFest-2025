from datetime import datetime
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

class DriverRouteSubmission(BaseModel):
    plate: str
    route_id: str
    gb: int


class DriverRouteResponse(BaseModel):
    driver_id: str
    route_id: str
    gb: int
    route_name: str
    recorded_at: datetime
    message: str
