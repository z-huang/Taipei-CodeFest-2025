from __future__ import annotations

import json
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import List, Optional, Tuple, TypedDict


DB_PATH = Path(__file__).resolve().parent / "driver_routes.sqlite"


class DriverRouteRecord(TypedDict):
    plate: str
    route_id: str
    gb: int
    route_name: str
    stop_list: List[str]
    recorded_at: str


class BoardRecord(TypedDict):
    route_id: str
    gb: int
    stop_index: int
    stop_name: str
    board_count: int
    alight_count: int
    updated_at: str


class AlightRecord(TypedDict):
    route_id: str
    gb: int
    stop_index: int
    stop_name: str
    plate: str
    alight_count: int
    updated_at: str


class DriverRoutesDB:
    def __init__(self, db_path: Optional[Path] = None):
        self.db_path = db_path or DB_PATH
        self.conn = sqlite3.connect(self.db_path)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL;")
        self.init_db()

    def __del__(self):
        if hasattr(self, 'conn'):
            self.conn.close()

    def init_db(self) -> None:
        """Ensure the SQLite database and driver_routes table exist."""
        self.conn.execute(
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
        self.conn.execute(
            """
            CREATE TABLE IF NOT EXISTS route_stop_boards (
                route_id TEXT NOT NULL,
                gb INTEGER NOT NULL,
                stop_index INTEGER NOT NULL,
                stop_name TEXT NOT NULL,
                board_count INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (route_id, gb, stop_index)
            )
            """
        )
        self.conn.execute(
            """
            CREATE TABLE IF NOT EXISTS route_stop_alights (
                route_id TEXT NOT NULL,
                gb INTEGER NOT NULL,
                stop_index INTEGER NOT NULL,
                plate TEXT NOT NULL,
                alight_count INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (route_id, gb, stop_index, plate)
            )
            """
        )
        self.conn.commit()

    def save_driver_route(
        self,
        plate: str,
        route_id: str,
        gb: int,
        route_name: str,
        stop_list: List[str],
    ) -> DriverRouteRecord:
        """Persist or update a driver's latest route submission."""
        recorded_at = datetime.utcnow().isoformat()
        self.conn.execute(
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
        self.conn.commit()

        return DriverRouteRecord(
            plate=plate,
            route_id=route_id,
            gb=gb,
            route_name=route_name,
            stop_list=stop_list,
            recorded_at=recorded_at,
        )

    def get_driver_route_by_plate(self, plate: str) -> Optional[DriverRouteRecord]:
        """Retrieve the latest stored route for the given plate."""
        row = self.conn.execute(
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

    def delete_driver_route(self, plate: str) -> bool:
        """Delete a driver route by plate. Returns True if a row was removed."""
        cursor = self.conn.execute(
            "DELETE FROM driver_routes WHERE plate = ?",
            (plate,),
        )
        self.conn.commit()
        return cursor.rowcount > 0

    def ensure_route_stop_entries(self, route_id: str, gb: int, stop_list: List[str]) -> None:
        """Ensure every stop in the list has a board row."""
        timestamp = datetime.utcnow().isoformat()
        for index, name in enumerate(stop_list):
            self.conn.execute(
                """
                INSERT INTO route_stop_boards (
                    route_id, gb, stop_index, stop_name, board_count, updated_at
                ) VALUES (?, ?, ?, ?, 0, ?)
                ON CONFLICT(route_id, gb, stop_index) DO UPDATE SET
                    stop_name = excluded.stop_name,
                    updated_at = excluded.updated_at
                """,
                (route_id, gb, index, name, timestamp),
            )
        self.conn.commit()

    def update_board_demand(self, route_id: str, gb: int, stop_index: int, count: int) -> None:
        """Update boarding count for a specific stop."""
        if count == 0:
            return

        timestamp = datetime.utcnow().isoformat()
        cursor = self.conn.execute(
            """
            UPDATE route_stop_boards
            SET board_count = board_count + ?, updated_at = ?
            WHERE route_id = ? AND gb = ? AND stop_index = ?
            """,
            (count, timestamp, route_id, gb, stop_index),
        )
        self.conn.commit()

        if cursor.rowcount == 0:
            raise LookupError("stop not found for given route")

    def update_alight_demand(self, route_id: str, gb: int, stop_index: int, plate: str, count: int) -> None:
        """Update alighting count for a specific stop and plate."""
        if count == 0:
            return

        timestamp = datetime.utcnow().isoformat()
        cursor = self.conn.execute(
            """
            UPDATE route_stop_alights
            SET alight_count = alight_count + ?, updated_at = ?
            WHERE route_id = ? AND gb = ? AND stop_index = ? AND plate = ?
            """,
            (count, timestamp, route_id, gb, stop_index, plate),
        )
        self.conn.commit()

        if cursor.rowcount == 0:
            raise LookupError("stop not found for given route")

    def remove_previous_alights(self, route_id: str, gb: int, plate: str, current_stop_index: int) -> None:
        """Remove all alight records for a plate before the current stop index."""
        cursor = self.conn.execute(
            """
            DELETE FROM route_stop_alights
            WHERE route_id = ? AND gb = ? AND plate = ? AND stop_index < ?
            """,
            (route_id, gb, plate, current_stop_index),
        )
        self.conn.commit()
        if cursor.rowcount > 0:
            print(f"Removed {cursor.rowcount} previous alight records for plate {plate} before stop {current_stop_index}")

    def query_route_demands(self, route_id: str, gb: int) -> List[BoardRecord]:
        rows = self.conn.execute(
            """
            SELECT 
                b.route_id, 
                b.gb, 
                b.stop_index, 
                b.stop_name, 
                b.board_count, 
                COALESCE(SUM(a.alight_count), 0) as alight_count,
                MAX(COALESCE(a.updated_at, b.updated_at)) as updated_at
            FROM route_stop_boards b
            LEFT JOIN route_stop_alights a ON b.route_id = a.route_id AND b.gb = a.gb AND b.stop_index = a.stop_index
            WHERE b.route_id = ? AND b.gb = ?
            GROUP BY b.route_id, b.gb, b.stop_index, b.stop_name, b.board_count, b.updated_at
            ORDER BY b.stop_index ASC
            """,
            (route_id, gb),
        ).fetchall()

        return [
            BoardRecord(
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

    def query_route_alights(self, route_id: str, gb: int) -> List[AlightRecord]:
        rows = self.conn.execute(
            """
            SELECT 
                a.route_id, 
                a.gb, 
                a.stop_index, 
                b.stop_name,
                a.plate,
                a.alight_count,
                a.updated_at
            FROM route_stop_alights a
            LEFT JOIN route_stop_boards b ON a.route_id = b.route_id AND a.gb = b.gb AND a.stop_index = b.stop_index
            WHERE a.route_id = ? AND a.gb = ?
            ORDER BY a.stop_index ASC, a.plate ASC
            """,
            (route_id, gb),
        ).fetchall()

        return [
            AlightRecord(
                route_id=row["route_id"],
                gb=row["gb"],
                stop_index=row["stop_index"],
                stop_name=row["stop_name"],
                plate=row["plate"],
                alight_count=row["alight_count"],
                updated_at=row["updated_at"],
            )
            for row in rows
        ]

    def query_route_alight(self, route_id: str, gb: int, stop_index: int, plate: str) -> Optional[AlightRecord]:
        row = self.conn.execute(
            """
            SELECT 
                a.route_id, 
                a.gb, 
                a.stop_index, 
                b.stop_name,
                a.plate,
                a.alight_count,
                a.updated_at
            FROM route_stop_alights a
            LEFT JOIN route_stop_boards b ON a.route_id = b.route_id AND a.gb = b.gb AND a.stop_index = b.stop_index
            WHERE a.route_id = ? AND a.gb = ? AND a.stop_index = ? AND a.plate = ?
            """,
            (route_id, gb, stop_index, plate),
        ).fetchone()

        if row is not None:
            return AlightRecord(
                route_id=row["route_id"],
                gb=row["gb"],
                stop_index=row["stop_index"],
                stop_name=row["stop_name"],
                plate=row["plate"],
                alight_count=row["alight_count"],
                updated_at=row["updated_at"],
            )
        return None

    def query_route_demand(self, route_id: str, gb: int, stop_id: int) -> Optional[BoardRecord]:
        row = self.conn.execute(
            """
            SELECT 
                b.route_id, 
                b.gb, 
                b.stop_index, 
                b.stop_name, 
                b.board_count, 
                COALESCE(SUM(a.alight_count), 0) as alight_count,
                MAX(COALESCE(a.updated_at, b.updated_at)) as updated_at
            FROM route_stop_boards b
            LEFT JOIN route_stop_alights a ON b.route_id = a.route_id AND b.gb = a.gb AND b.stop_index = a.stop_index
            WHERE b.route_id = ? AND b.gb = ? AND b.stop_index = ?
            GROUP BY b.route_id, b.gb, b.stop_index, b.stop_name, b.board_count, b.updated_at
            """,
            (route_id, gb, stop_id),
        ).fetchone()

        if row is not None:
            return BoardRecord(
                route_id=row["route_id"],
                gb=row["gb"],
                stop_index=row["stop_index"],
                stop_name=row["stop_name"],
                board_count=row["board_count"],
                alight_count=row["alight_count"],
                updated_at=row["updated_at"],
            )
        return None

    def reset_stop_counts(self, route_id: str, gb: int, stop_index: int) -> None:
        """Reset both board and alight counts for a specific route stop."""
        timestamp = datetime.utcnow().isoformat()
        cursor_boards = self.conn.execute(
            """
            UPDATE route_stop_boards
            SET board_count = 0,
                updated_at = ?
            WHERE route_id = ? AND gb = ? AND stop_index = ?
            """,
            (timestamp, route_id, gb, stop_index),
        )
        cursor_alights = self.conn.execute(
            """
            UPDATE route_stop_alights
            SET alight_count = 0,
                updated_at = ?
            WHERE route_id = ? AND gb = ? AND stop_index = ?
            """,
            (timestamp, route_id, gb, stop_index),
        )
        self.conn.commit()

        if cursor_boards.rowcount == 0 and cursor_alights.rowcount == 0:
            raise LookupError("stop not found for given route")

    def reset_board_count(self, route_id: str, gb: int, stop_index: int) -> None:
        """Reset only the board count for a specific route stop."""
        timestamp = datetime.utcnow().isoformat()
        cursor = self.conn.execute(
            """
            UPDATE route_stop_boards
            SET board_count = 0,
                updated_at = ?
            WHERE route_id = ? AND gb = ? AND stop_index = ?
            """,
            (timestamp, route_id, gb, stop_index),
        )
        self.conn.commit()

        if cursor.rowcount == 0:
            raise LookupError("stop not found for given route")

    def get_active_routes(self) -> List[Tuple[str, int]]:
        """Get all active routes (routes with onboard drivers)."""
        rows = self.conn.execute("SELECT DISTINCT route_id, gb FROM driver_routes").fetchall()
        return [(row["route_id"], row["gb"]) for row in rows]

db: Optional[DriverRoutesDB] = None
