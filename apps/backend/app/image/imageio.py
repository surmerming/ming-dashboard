"""图片读写与基础校验。"""
from __future__ import annotations

import io
from typing import Tuple

from PIL import Image, ImageOps

from app.image.config import settings
from app.image.errors import fail

try:  # HEIC/HEIF（iPhone 原图）
    from pillow_heif import register_heif_opener

    register_heif_opener()
except Exception:  # pragma: no cover - 可选依赖
    register_heif_opener = None  # type: ignore[assignment]

SUPPORTED_INPUT = {"JPEG", "PNG", "WEBP", "HEIF", "HEIC", "GIF", "BMP", "TIFF"}


def open_image(data: bytes) -> Tuple[Image.Image, str]:
    """解码并纠正 EXIF 方向，返回 (image, 原始格式)。"""
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception as exc:  # noqa: BLE001
        raise fail(422, "decode_failed", f"无法解析该图片：{exc}") from exc

    fmt = (img.format or "PNG").upper()
    if fmt not in SUPPORTED_INPUT:
        raise fail(422, "unsupported_format", f"暂不支持 {fmt} 格式，请转成 JPG / PNG / WebP 后再上传")

    pixels = img.width * img.height
    if pixels > settings.max_pixels:
        raise fail(422, "too_large_pixels", f"图片像素过大（{img.width}×{img.height}），请先缩小尺寸")

    img = ImageOps.exif_transpose(img)
    return img, fmt.lower()


def has_alpha(img: Image.Image) -> bool:
    if img.mode in ("RGBA", "LA"):
        return True
    if img.mode == "P":
        return "transparency" in img.info
    return False


def flatten_on_white(img: Image.Image) -> Image.Image:
    if not has_alpha(img):
        return img.convert("RGB")
    rgba = img.convert("RGBA")
    canvas = Image.new("RGB", rgba.size, (255, 255, 255))
    canvas.paste(rgba, mask=rgba.split()[-1])
    return canvas


def to_png_bytes(img: Image.Image, compress_level: int = 6) -> bytes:
    buf = io.BytesIO()
    if img.mode not in ("RGB", "RGBA", "L", "LA", "P"):
        img = img.convert("RGBA")
    img.save(buf, "PNG", optimize=True, compress_level=compress_level)
    return buf.getvalue()


def to_bytes(img: Image.Image, fmt: str, **kwargs) -> bytes:
    buf = io.BytesIO()
    img.save(buf, fmt.upper(), **kwargs)
    return buf.getvalue()
