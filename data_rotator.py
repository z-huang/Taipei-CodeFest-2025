import json
import threading
from pathlib import Path
from typing import Any, Dict, Optional


class StopDataRotator:
    """Cycles through stop_*.json files every interval seconds."""

    def __init__(self, data_dir: Path, interval_seconds: int = 20):
        self.data_dir = data_dir
        self.interval_seconds = interval_seconds
        def sort_key(path: Path) -> tuple[int, str]:
            name = path.stem  # e.g. stop_12
            suffix = name.split("_", maxsplit=1)[-1]
            if suffix.isdigit():
                return (int(suffix), path.name)
            return (0, path.name)

        self._files = sorted(self.data_dir.glob("stop_*.json"), key=sort_key)
        self._index = 0
        self._current_payload: Optional[Dict[str, Any]] = None
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._thread: Optional[threading.Thread] = None

        if self._files:
            self._current_payload = self._load_file(self._files[self._index])

    def _load_file(self, file_path: Path) -> Dict[str, Any]:
        with file_path.open(encoding="utf-8") as fh:
            data = json.load(fh)
        return {
            "file": file_path.name,
            "data": data,
        }

    def _advance(self) -> None:
        if not self._files:
            return

        with self._lock:
            self._index = (self._index + 1) % len(self._files)
            self._current_payload = self._load_file(self._files[self._index])

    def _run(self) -> None:
        while not self._stop_event.wait(self.interval_seconds):
            self._advance()

    def start(self) -> None:
        if not self._files or (self._thread and self._thread.is_alive()):
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        if self._thread:
            self._thread.join(timeout=1)
            self._thread = None

    def get_current_payload(self) -> Optional[Dict[str, Any]]:
        with self._lock:
            return self._current_payload