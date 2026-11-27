"""上传读取与任务记录拼装。"""
from __future__ import annotations

import os
import re
from typing import List, Optional, Tuple

from fastapi import UploadFile

from app.image.config import settings
from app.image.errors import fail
from app.image.schemas import FileMeta, ResultMeta, TaskResult
from app.image.storage import (
    append_history,
    file_url,
    now_iso,
    save_original,
    save_result,
    write_meta,
)

_SAFE = re.compile(r"[^0-9A-Za-z\u4e00-\u9fa5._-]+")


async def read_upload(file: UploadFile) -> bytes:
    data = await file.read()
    if not data:
        raise fail(422, "empty_file", "上传的文件是空的，请重新选择")
    if len(data) > settings.max_upload_bytes:
        raise fail(
            413,
            "too_large",
            f"文件超过 {settings.max_upload_mb}MB 上限，请先压缩或裁剪后再上传",
        )
    return data


def safe_stem(name: Optional[str], fallback: str = "image") -> str:
    stem = os.path.splitext(os.path.basename(name or ""))[0]
    stem = _SAFE.sub("_", stem).strip("._-")
    return (stem or fallback)[:60]


def finalize(
    *,
    base_url: str,
    task_id: str,
    kind: str,
    file_name: Optional[str],
    original_bytes: bytes,
    original_ext: str,
    original_size: Tuple[int, int],
    original_format: str,
    result_bytes: bytes,
    result_ext: str,
    result_size: Tuple[int, int],
    result_format: str,
    has_alpha: bool,
    metrics: dict,
    warnings: List[str],
    elapsed_ms: int,
    result_tag: str,
) -> TaskResult:
    original_name = save_original(task_id, original_bytes, original_ext)
    result_name = save_result(task_id, result_bytes, result_ext)

    stem = safe_stem(file_name)
    download_name = f"{stem}-{result_tag}.{result_ext}"

    original_path = f"{base_url}{file_url(task_id, original_name)}"
    result_path = f"{base_url}{file_url(task_id, result_name)}"

    original = FileMeta(
        url=original_path,
        bytes=len(original_bytes),
        width=original_size[0],
        height=original_size[1],
        format=original_format,
    )
    result = ResultMeta(
        url=result_path,
        download_url=f"{result_path}?download=1",
        bytes=len(result_bytes),
        width=result_size[0],
        height=result_size[1],
        format=result_format,
        has_alpha=has_alpha,
        name=download_name,
    )

    payload = TaskResult(
        task_id=task_id,
        kind=kind,
        original=original,
        result=result,
        metrics=metrics,
        warnings=warnings,
        elapsed_ms=elapsed_ms,
    )

    record = {
        "task_id": task_id,
        "kind": kind,
        "created_at": now_iso(),
        "file_name": os.path.basename(file_name or f"{stem}.{original_ext}"),
        "original": original.model_dump(by_alias=True),
        "result": {k: v for k, v in result.model_dump(by_alias=True).items() if k != "download_url"},
        "elapsed_ms": elapsed_ms,
    }
    write_meta(task_id, record)
    append_history(record)
    return payload
