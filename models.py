from pydantic import BaseModel


class BusResponse(BaseModel):
    route_id: str
    gb: int
    route_name: str
    stop_list: list[str]
