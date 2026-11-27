"""图片处理接口：压缩 / 去水印 / 抠图 / 历史 / 引擎安装。"""
from __future__ import annotations

import json
import mimetypes
import time
from typing import List, Optional

from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.image import installer
from app.image.config import settings
from app.image.errors import fail
from app.image.recorder import finalize, read_upload
from app.image.schemas import HistoryItem, TaskResult
from app.image.storage import (
    delete_task,
    file_ext_from_format,
    list_history,
    new_task_id,
    resolve_task_file,
    task_dir,
)

router = APIRouter(prefix="/api/image", tags=["image"])


def _base_url(request: Request) -> str:
    return str(request.base_url).rstrip("/")


class InstallInput(BaseModel):
    tier: str = "all"


@router.get("/engine")
def engine_status() -> dict:
    payload = installer.status()
    payload["version"] = settings.version
    return payload


@router.get("/health")
def image_health(request: Request) -> dict:
    payload = installer.status()
    payload["version"] = settings.version
    payload["apiBase"] = _base_url(request)
    return payload


@router.post("/engine/install")
def engine_install(payload: InstallInput) -> dict:
    try:
        installer.start(payload.tier)
    except installer.InstallBusy as exc:
        raise fail(409, "install_busy", str(exc)) from exc
    except ValueError as exc:
        raise fail(422, "bad_tier", str(exc)) from exc
    result = installer.status()
    result["version"] = settings.version
    return result


@router.post("/engine/cancel")
def engine_cancel() -> dict:
    cancelled = installer.cancel()
    result = installer.status()
    result["cancelled"] = cancelled
    result["version"] = settings.version
    return result


def _require_core() -> None:
    if not installer.core_available():
        raise fail(503, "engine_absent", "压缩组件未安装，请先在页面顶部点「只装压缩所需」")


@router.post("/compress", response_model=TaskResult)
async def compress_endpoint(
    request: Request,
    file: UploadFile = File(...),
    target_kb: Optional[int] = Form(None),
    max_edge: Optional[int] = Form(None),
    format: str = Form("auto"),
) -> TaskResult:
    _require_core()
    from app.image.compressor import compress_bytes
    from app.image.imageio import has_alpha, open_image

    started = time.perf_counter()
    task_id = new_task_id()
    data = await read_upload(file)

    if target_kb is not None and not (5 <= target_kb <= 20000):
        raise fail(422, "bad_target", "目标体积需在 5KB ~ 20000KB 之间")
    if max_edge is not None and not (16 <= max_edge <= 10000):
        raise fail(422, "bad_edge", "最大长边需在 16 ~ 10000 像素之间")
    if format not in ("auto", "jpeg", "webp", "png"):
        raise fail(422, "bad_format", "输出格式只支持 auto / jpeg / webp / png")

    image, src_format = open_image(data)
    passed_format = "" if format == "auto" else format
    outcome = compress_bytes(
        image,
        data,
        target_kb=target_kb,
        max_edge=max_edge,
        out_format=passed_format or "auto",
    )

    result_alpha = outcome.format != "jpeg" and has_alpha(image)
    elapsed = int((time.perf_counter() - started) * 1000)

    return finalize(
        base_url=_base_url(request),
        task_id=task_id,
        kind="compress",
        file_name=file.filename,
        original_bytes=data,
        original_ext=file_ext_from_format(src_format),
        original_size=image.size,
        original_format=src_format,
        result_bytes=outcome.data,
        result_ext=file_ext_from_format(outcome.format),
        result_size=(outcome.width, outcome.height),
        result_format=outcome.format,
        has_alpha=result_alpha,
        metrics=outcome.metrics,
        warnings=outcome.warnings,
        elapsed_ms=elapsed,
        result_tag="compressed",
    )


@router.post("/watermark/inpaint", response_model=TaskResult)
async def watermark_inpaint_endpoint(
    request: Request,
    file: UploadFile = File(...),
    mask: UploadFile = File(...),
    dilate: int = Form(3),
    feather: float = Form(2.0),
    mode: str = Form("fast"),
) -> TaskResult:
    _require_core()
    if not installer.watermark_available():
        raise fail(
            503,
            "engine_unavailable",
            "去水印组件未安装（opencv / torch 缺失），请先在页面顶部安装「抠图与修复组件」。",
        )
    from app.image.imageio import open_image
    from app.image.watermark import inpaint

    started = time.perf_counter()
    task_id = new_task_id()
    data = await read_upload(file)
    mask_data = await mask.read()

    if not mask_data:
        raise fail(422, "empty_mask", "遮罩为空，请先在图片上涂出水印区域")
    if len(mask_data) > settings.max_upload_bytes:
        raise fail(413, "mask_too_large", "遮罩文件过大")
    if not (0 <= dilate <= 20):
        raise fail(422, "bad_dilate", "遮罩扩张需在 0 ~ 20 之间")
    if not (0 <= feather <= 8):
        raise fail(422, "bad_feather", "边缘羽化需在 0 ~ 8 之间")
    if mode not in ("fast", "hq"):
        raise fail(422, "bad_mode", "修复质量只支持 fast / hq")

    original, src_format = open_image(data)
    result_bytes, metrics, warnings, width, height, has_alpha = inpaint(
        data, mask_data, dilate=dilate, feather=feather, mode=mode
    )
    elapsed = int((time.perf_counter() - started) * 1000)

    return finalize(
        base_url=_base_url(request),
        task_id=task_id,
        kind="watermark",
        file_name=file.filename,
        original_bytes=data,
        original_ext=file_ext_from_format(src_format),
        original_size=original.size,
        original_format=src_format,
        result_bytes=result_bytes,
        result_ext="png",
        result_size=(width, height),
        result_format="png",
        has_alpha=has_alpha,
        metrics=metrics,
        warnings=warnings,
        elapsed_ms=elapsed,
        result_tag="no_wm",
    )


@router.post("/background/remove", response_model=TaskResult)
async def background_remove_endpoint(
    request: Request,
    file: UploadFile = File(...),
    model: str = Form("u2net"),
    alpha_matting: bool = Form(False),
    edge_feather: float = Form(1.0),
) -> TaskResult:
    _require_core()
    if not installer.background_available():
        raise fail(
            503,
            "engine_unavailable",
            "抠图引擎未安装（rembg / onnxruntime 缺失），请先在页面顶部安装「抠图与修复组件」。",
        )
    from app.image.background import remove_background
    from app.image.imageio import open_image

    started = time.perf_counter()
    task_id = new_task_id()
    data = await read_upload(file)

    if model not in ("u2net", "isnet-general-use"):
        raise fail(422, "bad_model", "抠图模型只支持 u2net / isnet-general-use")
    if not (0 <= edge_feather <= 6):
        raise fail(422, "bad_feather", "边缘羽化需在 0 ~ 6 之间")

    result_bytes, metrics, warnings, width, height = remove_background(
        data, model=model, alpha_matting=alpha_matting, feather=edge_feather
    )

    original, src_format = open_image(data)
    elapsed = int((time.perf_counter() - started) * 1000)

    return finalize(
        base_url=_base_url(request),
        task_id=task_id,
        kind="background",
        file_name=file.filename,
        original_bytes=data,
        original_ext=file_ext_from_format(src_format),
        original_size=original.size,
        original_format=src_format,
        result_bytes=result_bytes,
        result_ext="png",
        result_size=(width, height),
        result_format="png",
        has_alpha=True,
        metrics=metrics,
        warnings=warnings,
        elapsed_ms=elapsed,
        result_tag="nobg",
    )


_MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
}


@router.get("/files/{task_id}/{name}")
def get_task_file(task_id: str, name: str, download: bool = False) -> FileResponse:
    path = resolve_task_file(task_id, name)
    if path is None:
        raise fail(404, "not_found", "文件不存在或已被清理")

    media_type = (
        _MIME.get(path.suffix.lower())
        or mimetypes.guess_type(path.name)[0]
        or "application/octet-stream"
    )
    headers = {"Cache-Control": "private, max-age=3600"}
    if download:
        return FileResponse(path, media_type=media_type, filename=f"{task_id}-{name}", headers=headers)
    return FileResponse(path, media_type=media_type, headers=headers)


@router.get("/history", response_model=List[HistoryItem])
def history_list(limit: int = 60) -> List[HistoryItem]:
    items: List[HistoryItem] = []
    for record in list_history(limit=max(1, min(limit, 200))):
        try:
            items.append(HistoryItem(**record))
        except Exception:  # noqa: BLE001 - 跳过损坏记录
            continue
    return items


@router.get("/tasks/{task_id}")
def task_detail(task_id: str) -> dict:
    meta = task_dir(task_id) / "meta.json"
    if not meta.exists():
        raise fail(404, "not_found", "任务不存在或已被清理")
    return json.loads(meta.read_text(encoding="utf-8"))


@router.delete("/tasks/{task_id}")
def task_delete(task_id: str) -> dict:
    if not delete_task(task_id):
        raise fail(404, "not_found", "任务不存在或已被清理")
    return {"ok": True}
