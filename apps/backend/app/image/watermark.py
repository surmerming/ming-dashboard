"""水印移除：遮罩预处理 → LaMa 修复 → 仅遮罩区域贴回原图。"""
from __future__ import annotations

import io
import logging
from typing import List, Tuple

import numpy as np
from PIL import Image, ImageFilter

from app.image.engines import fallback_inpaint_engine, inpaint_engine
from app.image.errors import fail
from app.image.imageio import open_image, to_png_bytes

logger = logging.getLogger(__name__)

WORK_EDGE = {"fast": 1280, "hq": 2048}
# 包围盒面积占全图超过这个比例，就走整图缩放修复
CROP_AREA_LIMIT = 0.45


def _build_mask(mask_data: bytes, size: Tuple[int, int], dilate: int, feather: float) -> Image.Image:
    try:
        raw = Image.open(io.BytesIO(mask_data)).convert("L")
    except Exception as exc:  # noqa: BLE001
        raise fail(422, "bad_mask", f"遮罩无法解析：{exc}") from exc

    if raw.size != size:
        raw = raw.resize(size, Image.NEAREST)

    arr = (np.array(raw) > 20).astype(np.uint8)
    if arr.sum() == 0:
        raise fail(422, "empty_mask", "没有检测到涂抹区域，请先在图片上涂出水印位置")

    if dilate > 0:
        import cv2

        kernel = np.ones((dilate * 2 + 1, dilate * 2 + 1), np.uint8)
        arr = cv2.dilate(arr, kernel, iterations=1)

    mask = Image.fromarray(arr * 255, mode="L")
    if feather > 0:
        mask = mask.filter(ImageFilter.GaussianBlur(radius=float(feather)))
    return mask


def _crop_rect(bbox: Tuple[int, int, int, int], size: Tuple[int, int], margin: int) -> Tuple[int, int, int, int]:
    left, top, right, bottom = bbox
    return (
        max(0, left - margin),
        max(0, top - margin),
        min(size[0], right + margin),
        min(size[1], bottom + margin),
    )


def inpaint(
    image_bytes: bytes,
    mask_bytes: bytes,
    *,
    dilate: int = 3,
    feather: float = 2.0,
    mode: str = "fast",
) -> Tuple[bytes, dict, List[str], int, int, bool]:
    image, _ = open_image(image_bytes)
    alpha = image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info)
    base = image.convert("RGB")

    hard_mask = _build_mask(mask_bytes, base.size, dilate, 0)
    soft_mask = _build_mask(mask_bytes, base.size, dilate, feather)

    warnings: List[str] = []
    engine = inpaint_engine()
    engine_name = getattr(engine, "name", "unknown")

    bbox = hard_mask.getbbox() or (0, 0) + base.size
    rect = _crop_rect(bbox, base.size, margin=max(64, int(0.12 * max(base.size))))
    crop_w, crop_h = rect[2] - rect[0], rect[3] - rect[1]
    crop_share = (crop_w * crop_h) / float(base.width * base.height)

    repaired_full = base
    if crop_share <= CROP_AREA_LIMIT:
        crop_img = base.crop(rect)
        crop_mask = hard_mask.crop(rect)
        repaired_crop, engine_name = _run_engine(engine, crop_img, crop_mask, warnings)
        repaired_full = base.copy()
        repaired_full.paste(repaired_crop.resize((crop_w, crop_h), Image.LANCZOS), rect)
        work_label = f"{crop_w}×{crop_h}"
        strategy = "crop"
    else:
        work_edge = WORK_EDGE.get(mode, WORK_EDGE["fast"])
        long_edge = max(base.size)
        if long_edge > work_edge:
            ratio = work_edge / long_edge
            work_size = (max(8, int(base.width * ratio)), max(8, int(base.height * ratio)))
            work_image = base.resize(work_size, Image.LANCZOS)
            work_mask = hard_mask.resize(work_size, Image.LANCZOS)
        else:
            work_image, work_mask = base, hard_mask

        repaired, engine_name = _run_engine(engine, work_image, work_mask, warnings)
        if repaired.size != base.size:
            repaired = repaired.resize(base.size, Image.LANCZOS)
        repaired_full = repaired
        work_label = f"{work_image.width}×{work_image.height}"
        strategy = "whole"

    # 只把遮罩区域换成修复结果，其余像素保持原样
    composited = Image.composite(repaired_full.convert("RGB"), base, soft_mask)

    if alpha:
        out = composited.convert("RGBA")
        out.putalpha(image.convert("RGBA").getchannel("A"))
    else:
        out = composited

    metrics = {
        "engine": engine_name,
        "strategy": strategy,
        "work_size": work_label,
        "mask_bbox": f"{bbox[0]},{bbox[1]},{bbox[2]},{bbox[3]}",
        "mask_ratio": round(float(np.array(hard_mask).mean()) / 255.0, 4),
        "dilate": dilate,
        "feather": feather,
    }
    data = to_png_bytes(out)
    return data, metrics, warnings, out.width, out.height, alpha


def _run_engine(engine, image: Image.Image, mask: Image.Image, warnings: List[str]) -> Tuple[Image.Image, str]:
    try:
        return engine.inpaint(image, mask), getattr(engine, "name", "unknown")
    except Exception as exc:  # noqa: BLE001
        logger.warning("修复引擎失败，降级 OpenCV：%s", exc)
        warnings.append("AI 修复引擎调用失败，已降级为基础修复，效果可能不理想。")
        fallback = fallback_inpaint_engine()
        return fallback.inpaint(image, mask), fallback.name
