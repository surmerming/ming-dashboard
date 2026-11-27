"""压缩引擎：保持分辨率二分 quality，不达标再逐档降采样。"""
from __future__ import annotations

import io
from dataclasses import dataclass, field
from typing import List, Optional, Tuple

from PIL import Image

from app.image.imageio import flatten_on_white, has_alpha

ENCODE_BUDGET = 80
QUALITY_MIN = 5
QUALITY_MAX = 95
DEFAULT_QUALITY = 82
SCALE_LADDER = (1.0, 0.85, 0.72, 0.6, 0.5, 0.4, 0.32)
PNG_COLOR_LADDER = (256, 128, 64, 32, 16)


@dataclass
class CompressOutcome:
    data: bytes
    format: str
    metrics: dict = field(default_factory=dict)
    warnings: List[str] = field(default_factory=list)
    width: int = 0
    height: int = 0
    alpha: bool = False


def _encode(img: Image.Image, fmt: str, quality: Optional[int] = None, colors: Optional[int] = None) -> bytes:
    buf = io.BytesIO()
    if fmt == "jpeg":
        rgb = img.convert("RGB")
        q = int(quality if quality is not None else DEFAULT_QUALITY)
        rgb.save(
            buf,
            "JPEG",
            quality=q,
            optimize=True,
            progressive=True,
            subsampling=0 if q >= 75 else 2,
        )
    elif fmt == "webp":
        img.save(buf, "WEBP", quality=int(quality if quality is not None else DEFAULT_QUALITY), method=6)
    else:
        if colors and not has_alpha(img):
            try:
                quantized = img.convert("RGB").quantize(colors=int(colors), method=Image.Quantize.FASTOCTREE)
                quantized.save(buf, "PNG", optimize=True, compress_level=9)
                return buf.getvalue()
            except Exception:  # noqa: BLE001 - 量化失败则退回无损
                buf = io.BytesIO()
        img.save(buf, "PNG", optimize=True, compress_level=9)
    return buf.getvalue()


def _search_quality(img: Image.Image, fmt: str, target: int, budget: list[int]) -> Tuple[Optional[bytes], Optional[int]]:
    """二分找到能塞进 target 的最高 quality。"""
    lo, hi = QUALITY_MIN, QUALITY_MAX
    best: Optional[bytes] = None
    best_q: Optional[int] = None
    while lo <= hi and budget[0] > 0:
        mid = (lo + hi) // 2
        blob = _encode(img, fmt, quality=mid)
        budget[0] -= 1
        if len(blob) <= target:
            best, best_q = blob, mid
            lo = mid + 1
        else:
            hi = mid - 1
    return best, best_q


def _best_png(img: Image.Image, target: Optional[int], budget: list[int]) -> Tuple[bytes, Optional[int]]:
    """PNG 优先无损，超标则降色数（有透明通道时保持无损）。"""
    lossless = _encode(img, "png")
    budget[0] -= 1
    if target is None or len(lossless) <= target or has_alpha(img):
        return lossless, None
    for colors in PNG_COLOR_LADDER:
        if budget[0] <= 0:
            break
        blob = _encode(img, "png", colors=colors)
        budget[0] -= 1
        if len(blob) <= target:
            return blob, colors
    return lossless, None


def _resize(img: Image.Image, scale: float) -> Image.Image:
    size = (max(1, int(round(img.width * scale))), max(1, int(round(img.height * scale))))
    return img.resize(size, Image.LANCZOS)


def compress(
    image: Image.Image,
    original_bytes: bytes,
    *,
    target_kb: Optional[int] = None,
    max_edge: Optional[int] = None,
    out_format: str = "auto",
) -> CompressOutcome:
    warnings: List[str] = []
    alpha = has_alpha(image)
    budget = [ENCODE_BUDGET]

    fmt = out_format if out_format in ("jpeg", "png", "webp") else ("webp" if alpha else "jpeg")
    if fmt == "jpeg" and alpha:
        warnings.append("原图含透明通道，转成 JPEG 后透明区域会填充为白色，建议改用 WebP 或 PNG。")
    if fmt == "png":
        warnings.append("PNG 为无损格式，压缩空间有限；同等体积下 WebP 观感更好。")

    work = image
    resized = False
    if max_edge and max(work.size) > max_edge:
        ratio = max_edge / max(work.size)
        work = _resize(work, ratio)
        resized = True

    target = target_kb * 1024 if target_kb else None

    if target and not resized and len(original_bytes) <= target and out_format == "auto":
        orig_fmt = (Image.open(io.BytesIO(original_bytes)).format or "PNG").lower()
        if orig_fmt == ("webp" if alpha else "jpeg"):
            return CompressOutcome(
                data=original_bytes,
                format=orig_fmt,
                metrics={"quality": "原图", "scale": 1.0, "encodes": 0, "passthrough": 1},
                warnings=warnings + ["原图已小于目标体积，未做二次压缩。"],
                width=work.width,
                height=work.height,
                alpha=alpha,
            )

    encodes = 0
    best_blob: Optional[bytes] = None
    best_quality: Optional[int] = None
    best_scale = 1.0
    smallest: Optional[bytes] = None

    for scale in SCALE_LADDER:
        if budget[0] <= 0:
            break
        candidate = work if scale == 1.0 else _resize(work, scale)
        if target is None:
            blob = _encode(candidate, fmt, quality=DEFAULT_QUALITY)
            budget[0] -= 1
            best_blob, best_quality, best_scale = blob, DEFAULT_QUALITY, scale
            smallest = blob
            break

        if fmt in ("jpeg", "webp"):
            blob, quality = _search_quality(candidate, fmt, target, budget)
        else:
            blob, quality = _best_png(candidate, target, budget)

        if blob is not None:
            smallest = blob if smallest is None or len(blob) < len(smallest) else smallest
        if blob is not None and len(blob) <= target:
            best_blob, best_quality, best_scale = blob, quality, scale
            break
        if blob is not None:
            best_blob, best_quality, best_scale = blob, quality, scale

    encodes = ENCODE_BUDGET - budget[0]

    if best_blob is None:
        best_blob = _encode(work, fmt, quality=QUALITY_MIN)
        best_quality = QUALITY_MIN
        encodes += 1

    if target and len(best_blob) > target:
        warnings.append(
            f"已压缩到极限（{len(best_blob) // 1024}KB），仍略高于目标 {target_kb}KB；可尝试降低最大长边或改用 WebP。"
        )

    out_w = work.width if best_scale == 1.0 else max(1, int(round(work.width * best_scale)))
    out_h = work.height if best_scale == 1.0 else max(1, int(round(work.height * best_scale)))

    metrics = {
        "quality": best_quality if best_quality is not None else "无损",
        "scale": round(best_scale, 3),
        "encodes": encodes,
        "target_kb": target_kb or 0,
    }
    return CompressOutcome(
        data=best_blob,
        format=fmt,
        metrics=metrics,
        warnings=warnings,
        width=out_w,
        height=out_h,
        alpha=alpha and fmt != "jpeg",
    )


def compress_bytes(
    image: Image.Image,
    original_bytes: bytes,
    *,
    target_kb: Optional[int] = None,
    max_edge: Optional[int] = None,
    out_format: str = "auto",
) -> CompressOutcome:
    outcome = compress(
        image, original_bytes, target_kb=target_kb, max_edge=max_edge, out_format=out_format
    )
    if outcome.format == "jpeg" and has_alpha(image):
        outcome.alpha = False
    return outcome


__all__ = ["CompressOutcome", "compress", "compress_bytes", "flatten_on_white"]
