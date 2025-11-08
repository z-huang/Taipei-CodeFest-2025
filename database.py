from __future__ import annotations

import json
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import List, Optional, TypedDict


DB_PATH = Path(__file__).resolve().parent / "driver_routes.sqlite"


class DriverRouteRecord(TypedDict):
    plate: str
    route_id: str
    gb: int
    route_name: str
    stop_list: List[str]
    recorded_at: str


def _get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Ensure the SQLite database and driver_routes table exist."""
    with _get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS driver_routes (
                plate TEXT PRIMARY KEY,
                route_id TEXT NOT NULL,
                gb INTEGER NOT NULL,
                route_name TEXT NOT NULL,
                stop_list TEXT NOT NULL,
                recorded_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def save_driver_route(
    plate: str,
    route_id: str,
    gb: int,
    route_name: str,
    stop_list: List[str],
) -> DriverRouteRecord:
    """Persist or update a driver's latest route submission."""
    recorded_at = datetime.utcnow().isoformat()
    with _get_connection() as conn:
        conn.execute(
            """
            INSERT INTO driver_routes
            (plate, route_id, gb, route_name, stop_list, recorded_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(plate) DO UPDATE SET
                route_id=excluded.route_id,
                gb=excluded.gb,
                route_name=excluded.route_name,
                stop_list=excluded.stop_list,
                recorded_at=excluded.recorded_at
            """,
            (
                plate,
                route_id,
                gb,
                route_name,
                json.dumps(stop_list, ensure_ascii=False),
                recorded_at,
            ),
        )
        conn.commit()

    return DriverRouteRecord(
        plate=plate,
        route_id=route_id,
        gb=gb,
        route_name=route_name,
        stop_list=stop_list,
        recorded_at=recorded_at,
    )


def get_driver_route_by_plate(plate: str) -> Optional[DriverRouteRecord]:
    """Retrieve the latest stored route for the given plate."""
    with _get_connection() as conn:
        row = conn.execute(
            """
            SELECT plate, route_id, gb, route_name, stop_list, recorded_at
            FROM driver_routes
            WHERE plate = ?
            """,
            (plate,),
        ).fetchone()

    if row is None:
        return None

    return DriverRouteRecord(
        plate=row["plate"],
        route_id=row["route_id"],
        gb=row["gb"],
        route_name=row["route_name"],
        stop_list=json.loads(row["stop_list"]),
        recorded_at=row["recorded_at"],
    )
