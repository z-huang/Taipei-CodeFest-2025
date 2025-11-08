from dataclasses import dataclass
import requests
from bs4 import BeautifulSoup
from typing import List
import urllib3
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)


@dataclass
class Bus:
    plate: str
    from_station: float
    from_station_name: str
    to_station: float
    to_station_name: str
    route_id: str
    route_name: str


@dataclass
class Stop:
    name: str
    eta: int  # in minutes, -1: 未發車, -3: 交管不停靠


@dataclass
class Route:
    id: str
    name: str
    gb: int
    stops: List[Stop]
    buses: List[Bus]


def get_route(route_id, gb) -> Route:
    url = f"https://ebus.gov.taipei/EBus/VsSimpleMap?routeid={route_id}&gb={gb}"

    # 加上 headers 模擬瀏覽器
    headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36"
    }

    response = requests.get(url, headers=headers, verify=False)
    response.raise_for_status()  # 若有錯誤會拋例外
    cookies = response.cookies

    soup = BeautifulSoup(response.text, "html.parser")

    inputs = soup.select(
        "div.teBUS-main-container input[name=__RequestVerificationToken]")
    for inp in inputs:
        if inp.get("value") is not None:
            token = inp.get("value")
            break
    else:
        raise ValueError("找不到 __RequestVerificationToken")

    route_name = soup.select_one(
        "#plMapHeader > div:nth-child(2) > a:nth-child(1) > span").text
    stop_names = []
    etas = []
    buses = []

    i = 0
    while True:
        tags = soup.select(f"#block_{i} > div > span")
        if tags:
            stop_names.append(tags[0].text)
            i += 1
        else:
            break

    res = requests.post(
        "https://ebus.gov.taipei/EBus/GetStopDyns",
        headers={
            "Origin": "https://ebus.gov.taipei",
            "Referer": "https://ebus.gov.taipei/EBus/VsSimpleMap?routeid=0100064500&amp;gb=0"
        },
        verify=False,
        data={
            "__RequestVerificationToken": token,
            "X-Requested-With": "XMLHttpRequest",
            "routeid": "0100064500",
            "gb": "0"
        },
        cookies=cookies
    )
    res.raise_for_status()
    stopDyns = res.json()
    for i, st in enumerate(stopDyns):
        etas.append(st['eta'])
        for bus in st['bi'] or []:
            plate = bus['bn']
            buses.append(Bus(
                plate=plate,
                from_station=i,
                from_station_name=stop_names[i],
                to_station=i + 1,
                to_station_name=stop_names[i + 1],
                route_id=route_id,
                route_name=route_name
            ))

    return Route(
        id=route_id,
        name=route_name,
        gb=gb,
        stops=[Stop(name=name, eta=eta)
               for name, eta in zip(stop_names, etas)],
        buses=buses
    )
