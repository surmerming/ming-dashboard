"""任务落盘、历史索引与过期清理。"""
from __future__ import annotations

import json
import os
import secrets
import shutil
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.image.config import settings

_LOCK = threading.Lock()
_cleanup_started = False


def new_task_id() -> str:
    return f"{int(time.time() * 1000):x}{secrets.token_hex(4)}"


def task_dir(task_id: str) -> Path:
    return settings.tasks_dir / task_id


def file_url(task_id: str, name: str) -> str:
    return f"/api/image/files/{task_id}/{name}"


def save_original(task_id: str, data: bytes, ext: str) -> str:
    name = f"original.{ext}"
    path = task_dir(task_id) / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return name


def save_result(task_id: str, data: bytes, ext: str) -> str:
    name = f"result.{ext}"
    path = task_dir(task_id) / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return name


def write_meta(task_id: str, meta: Dict[str, Any]) -> None:
    path = task_dir(task_id) / "meta.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")


def append_history(record: Dict[str, Any]) -> None:
    with _LOCK:
        with settings.history_file.open("a", encoding="utf-8") as fp:
            fp.write(json.dumps(record, ensure_ascii=False) + "\n")


def list_history(limit: int = 60) -> List[Dict[str, Any]]:
    """读取最近的任务，跳过已被清理的目录。"""
    path = settings.history_file
    if not path.exists():
        return []
    records: List[Dict[str, Any]] = []
    with _LOCK:
        with path.open("r", encoding="utf-8") as fp:
            for line in fp:
                line = line.strip()
                if not line:
                    continue
                try:
                    record = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if (task_dir(record.get("task_id", "")) / "meta.json").exists():
                    records.append(record)
    return list(reversed(records))[:limit]


def delete_task(task_id: str) -> bool:
    path = task_dir(task_id)
    if not path.exists():
        return False
    shutil.rmtree(path, ignore_errors=True)
    return True


def cleanup_expired(ttl_hours: int | None = None) -> int:
    """删除超期任务目录，返回清理数量。"""
    ttl = ttl_hours if ttl_hours is not None else settings.ttl_hours
    cutoff = time.time() - ttl * 3600
    removed = 0
    for child in settings.tasks_dir.glob("*"):
        if not child.is_dir():
            continue
        try:
            if child.stat().st_mtime < cutoff:
                shutil.rmtree(child, ignore_errors=True)
                removed += 1
        except OSError:
            continue
    return removed


def start_cleanup_loop() -> None:
    """每 30 分钟清理一次超期任务。"""
    global _cleanup_started
    if _cleanup_started:
        return
    _cleanup_started = True

    def loop() -> None:
        stop = threading.Event()
        while not stop.wait(1800):
            try:
                cleanup_expired()
            except Exception:  # noqa: BLE001 - 清理失败不应影响服务
                pass

    threading.Thread(target=loop, name="image-cleanup", daemon=True).start()


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def file_ext_from_format(fmt: str) -> str:
    return {"jpeg": "jpg", "jpg": "jpg", "png": "png", "webp": "webp", "gif": "gif"}.get(
        fmt.lower(), "img"
    )


def resolve_task_file(task_id: str, name: str) -> Optional[Path]:
    """防止路径穿越，只允许读取任务目录下的已知文件。"""
    if not task_id.isalnum():
        return None
    if os.path.isabs(name) or ".." in name or "/" in name or "\\" in name:
        return None
    target = task_dir(task_id) / name
    if not target.is_file():
        return None
    return target
