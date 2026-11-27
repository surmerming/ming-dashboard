"""引擎注册表：优先 LaMa，失败自动降级 OpenCV。"""
from __future__ import annotations

import importlib.util
import logging

from app.image.engines.base import InpaintEngine
from app.image.engines.opencv_engine import OpenCVInpaintEngine
from app.image.engines.rembg_engine import BackgroundRemover

logger = logging.getLogger(__name__)

_inpaint: InpaintEngine | None = None
_background = BackgroundRemover()


def inpaint_engine() -> InpaintEngine:
    global _inpaint
    if _inpaint is not None:
        # 安装 ml 依赖后无需重启：如果当前只是兜底引擎且 torch 已可用，再尝试升级为 LaMa
        if getattr(_inpaint, "name", "") != "opencv-telea":
            return _inpaint
        if importlib.util.find_spec("torch") is None:
            return _inpaint
    try:
        from app.image.engines.lama import get_engine

        _inpaint = get_engine()
    except Exception as exc:  # noqa: BLE001
        logger.warning("LaMa 引擎不可用（%s），降级为 OpenCV Telea", exc)
        _inpaint = OpenCVInpaintEngine()
    return _inpaint


def fallback_inpaint_engine() -> InpaintEngine:
    return OpenCVInpaintEngine()


def background_engine() -> BackgroundRemover:
    return _background


def describe() -> dict[str, str]:
    return {
        "inpaint": getattr(inpaint_engine(), "name", "unknown"),
        "background": "rembg" if _background.available() else "unavailable",
    }
