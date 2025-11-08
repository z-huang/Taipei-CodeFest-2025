from pydantic import BaseModel


class BusResponse(BaseModel):
    bus_id: str
    bus_name: str
    stop_list: list[str]
