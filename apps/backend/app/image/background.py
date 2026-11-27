"""背景移除：rembg 推理 + 可选边缘羽化。"""
from __future__ import annotations

from typing import List, Tuple

from PIL import Image

from app.image.engines import background_engine
from app.image.errors import fail
from app.image.imageio import open_image, to_png_bytes

MAX_EDGE = 2400


def remove_background(
    image_bytes: bytes,
    *,
    model: str = "u2net",
    alpha_matting: bool = False,
    feather: float = 1.0,
) -> Tuple[bytes, dict, List[str], int, int]:
    engine = background_engine()
    if not engine.available():
        raise fail(
            503,
            "engine_unavailable",
            "抠图引擎未安装（rembg / onnxruntime 缺失），请在页面顶部点「安装引擎（含抠图修复）」。",
        )

    image, _ = open_image(image_bytes)
    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA") if "A" in image.getbands() else image.convert("RGB")

    warnings: List[str] = []
    if max(image.size) > MAX_EDGE:
        ratio = MAX_EDGE / max(image.size)
        image = image.resize(
            (max(8, int(image.width * ratio)), max(8, int(image.height * ratio))), Image.LANCZOS
        )
        warnings.append(f"图片超过 {MAX_EDGE}px，已等比缩小后处理。")

    try:
        result = engine.remove(image, model=model, alpha_matting=alpha_matting, feather=feather)
    except Exception as exc:  # noqa: BLE001
        raise fail(500, "inference_failed", f"抠图失败：{exc}") from exc

    data = to_png_bytes(result)
    metrics = {
        "model": engine.normalize_model(model),
        "alpha_matting": int(alpha_matting),
        "feather": feather,
        "size": f"{result.width}×{result.height}",
    }
    return data, metrics, warnings, result.width, result.height
