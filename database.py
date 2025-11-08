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


class StopDemandRecord(TypedDict):
    route_id: str
    gb: int
    stop_index: int
    stop_name: str
    board_count: int
    alight_count: int
    updated_at: str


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
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS route_stop_demands (
                route_id TEXT NOT NULL,
                gb INTEGER NOT NULL,
                stop_index INTEGER NOT NULL,
                stop_name TEXT NOT NULL,
                board_count INTEGER NOT NULL DEFAULT 0,
                alight_count INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (route_id, gb, stop_index)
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


def delete_driver_route(plate: str) -> bool:
    """Delete a driver route by plate. Returns True if a row was removed."""
    with _get_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM driver_routes WHERE plate = ?",
            (plate,),
        )
        conn.commit()
        return cursor.rowcount > 0


def ensure_route_stop_entries(route_id: str, gb: int, stop_list: List[str]) -> None:
    """Ensure every stop in the list has a demand row."""
    timestamp = datetime.utcnow().isoformat()
    with _get_connection() as conn:
        for index, name in enumerate(stop_list):
            conn.execute(
                """
                INSERT INTO route_stop_demands (
                    route_id, gb, stop_index, stop_name, board_count, alight_count, updated_at
                ) VALUES (?, ?, ?, ?, 0, 0, ?)
                ON CONFLICT(route_id, gb, stop_index) DO UPDATE SET
                    stop_name = excluded.stop_name,
                    updated_at = excluded.updated_at
                """,
                (route_id, gb, index, name, timestamp),
            )
        conn.commit()


def _increment_demand(
    route_id: str,
    gb: int,
    stop_index: int,
    column: str,
    amount: int = 1,
) -> None:
    if amount <= 0:
        raise ValueError("amount must be positive")

    timestamp = datetime.utcnow().isoformat()
    with _get_connection() as conn:
        cursor = conn.execute(
            f"""
            UPDATE route_stop_demands
            SET {column} = {column} + ?, updated_at = ?
            WHERE route_id = ? AND gb = ? AND stop_index = ?
            """,
            (amount, timestamp, route_id, gb, stop_index),
        )
        conn.commit()

    if cursor.rowcount == 0:
        raise LookupError("stop not found for given route")

def _decrement_demand(
    route_id: str,
    gb: int,
    stop_index: int,
    column: str,
    amount: int = 1,
) -> None:
    if amount <= 0:
        raise ValueError("amount must be positive")

    timestamp = datetime.utcnow().isoformat()
    with _get_connection() as conn:
        cursor = conn.execute(
            f"""
            UPDATE route_stop_demands
            SET {column} = {column} - ?, updated_at = ?
            WHERE route_id = ? AND gb = ? AND stop_index = ?
            """,
            (amount, timestamp, route_id, gb, stop_index),
        )
        conn.commit()

    if cursor.rowcount == 0:
        raise LookupError("stop not found for given route")


def increment_boarding(route_id: str, gb: int, stop_index: int, amount: int = 1) -> None:
    _increment_demand(route_id, gb, stop_index, "board_count", amount)


def increment_alighting(route_id: str, gb: int, stop_index: int, amount: int = 1) -> None:
    _increment_demand(route_id, gb, stop_index, "alight_count", amount)

def decrement_boarding(route_id: str, gb: int, stop_index: int, amount: int = 1) -> None:
    _decrement_demand(route_id, gb, stop_index, "board_count", amount)

def decrement_alighting(route_id: str, gb: int, stop_index: int, amount: int = 1) -> None:
    _decrement_demand(route_id, gb, stop_index, "alight_count", amount)

def query_route_demands(route_id: str, gb: int) -> List[StopDemandRecord]:
    with _get_connection() as conn:
        rows = conn.execute(
            """
            SELECT route_id, gb, stop_index, stop_name, board_count, alight_count, updated_at
            FROM route_stop_demands
            WHERE route_id = ? AND gb = ?
            ORDER BY stop_index ASC
            """,
            (route_id, gb),
        ).fetchall()

    return [
        StopDemandRecord(
            route_id=row["route_id"],
            gb=row["gb"],
            stop_index=row["stop_index"],
            stop_name=row["stop_name"],
            board_count=row["board_count"],
            alight_count=row["alight_count"],
            updated_at=row["updated_at"],
        )
        for row in rows
    ]

def query_route_demand(route_id: str, gb: int, stop_id: int) -> Optional[StopDemandRecord]:
    with _get_connection() as conn:
        row = conn.execute(
            """
            SELECT route_id, gb, stop_index, stop_name, board_count, alight_count, updated_at
            FROM route_stop_demands
            WHERE route_id = ? AND gb = ? AND stop_index = ?
            ORDER BY stop_index ASC
            """,
            (route_id, gb, stop_id),
        ).fetchone()

    if row is not None:
        return StopDemandRecord(
            route_id=row["route_id"],
            gb=row["gb"],
            stop_index=row["stop_index"],
            stop_name=row["stop_name"],
            board_count=row["board_count"],
            alight_count=row["alight_count"],
            updated_at=row["updated_at"],
        )
    return None


def reset_stop_counts(route_id: str, gb: int, stop_index: int) -> None:
    """Reset both board and alight counts for a specific route stop."""
    timestamp = datetime.utcnow().isoformat()
    with _get_connection() as conn:
        cursor = conn.execute(
            """
            UPDATE route_stop_demands
            SET board_count = 0,
                alight_count = 0,
                updated_at = ?
            WHERE route_id = ? AND gb = ? AND stop_index = ?
            """,
            (timestamp, route_id, gb, stop_index),
        )
        conn.commit()

    if cursor.rowcount == 0:
        raise LookupError("stop not found for given route")
