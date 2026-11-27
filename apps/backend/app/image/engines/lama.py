"""LaMa 图像修复引擎。

直接加载 lama 的 TorchScript 权重（big-lama.pt），避免依赖 simple-lama-inpainting。
"""
from __future__ import annotations

import logging
import os
import threading
import urllib.request
from pathlib import Path
from typing import Any, Optional

import numpy as np
from PIL import Image

from app.image.config import settings

logger = logging.getLogger(__name__)

MODEL_URL = os.getenv(
    "MING_IMAGE_LAMA_MODEL_URL",
    "https://github.com/enesmsahin/simple-lama-inpainting/releases/download/v0.1.0/big-lama.pt",
)
MODEL_MIN_BYTES = 100 * 1024 * 1024


class ModelMissingError(RuntimeError):
    pass


def model_path() -> Path:
    override = os.getenv("MING_IMAGE_LAMA_MODEL_PATH")
    return Path(override).expanduser() if override else settings.model_dir / "big-lama.pt"


def _download(target: Path) -> Path:
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists() and target.stat().st_size >= MODEL_MIN_BYTES:
        return target
    partial = target.with_suffix(".part")
    logger.info("正在下载 LaMa 权重（约 200MB，仅首次）：%s", MODEL_URL)
    with urllib.request.urlopen(MODEL_URL, timeout=120) as resp, partial.open("wb") as fp:
        total = int(resp.headers.get("Content-Length") or 0)
        read = 0
        while True:
            chunk = resp.read(1024 * 512)
            if not chunk:
                break
            fp.write(chunk)
            read += len(chunk)
            if total and read % (1024 * 1024 * 20) < 1024 * 512:
                logger.info("已下载 %s%%", int(read * 100 / total))
    if partial.stat().st_size < MODEL_MIN_BYTES:
        partial.unlink(missing_ok=True)
        raise ModelMissingError("权重下载不完整，请重试或手动放到 " + str(target))
    partial.replace(target)
    logger.info("LaMa 权重就绪：%s", target)
    return target


class LamaEngine:
    name = "lama"

    def __init__(self) -> None:
        self._model: Any = None
        self._lock = threading.Lock()

    def _load(self) -> Any:
        if self._model is not None:
            return self._model
        with self._lock:
            if self._model is not None:
                return self._model

            import torch

            path = model_path()
            if not path.exists() or path.stat().st_size < MODEL_MIN_BYTES:
                path = _download(path)

            logger.info("加载 LaMa 权重 %s", path)
            model = torch.jit.load(str(path), map_location="cpu")
            model.eval()
            self._model = model
            logger.info("LaMa 就绪")
            return self._model

    def inpaint(self, image: Image.Image, mask: Image.Image) -> Image.Image:
        """该 TorchScript 权重直接接收 0~1 的 RGB（无需 ImageNet 归一化）。"""
        import torch

        self._load()
        rgb = np.array(image.convert("RGB"), dtype=np.float32) / 255.0
        m = (np.array(mask.convert("L")) > 127).astype(np.float32)

        img_t = torch.from_numpy(rgb).permute(2, 0, 1).unsqueeze(0)
        mask_t = torch.from_numpy(m).unsqueeze(0).unsqueeze(0)

        h, w = img_t.shape[2], img_t.shape[3]
        pad_h = (8 - h % 8) % 8
        pad_w = (8 - w % 8) % 8

        if pad_h or pad_w:
            mode = "replicate" if (h < 8 or w < 8) else "reflect"
            img_t = torch.nn.functional.pad(img_t, (0, pad_w, 0, pad_h), mode=mode)
            mask_t = torch.nn.functional.pad(mask_t, (0, pad_w, 0, pad_h), mode="constant", value=1)

        with torch.no_grad():
            raw = self._model(img_t, mask_t)
            if isinstance(raw, (tuple, list)):
                raw = raw[0]
            if isinstance(raw, dict):
                raw = list(raw.values())[0]

        out = raw[:, :, :h, :w].clamp(0, 1)
        out = out.squeeze(0).permute(1, 2, 0).numpy()
        return Image.fromarray((out * 255).round().astype(np.uint8), mode="RGB")

    def warmup(self) -> bool:
        try:
            self._load()
            return True
        except Exception as exc:  # noqa: BLE001
            logger.warning("LaMa 不可用：%s", exc)
            return False


_engine: Optional[LamaEngine] = None


def get_engine() -> LamaEngine:
    global _engine
    if _engine is None:
        _engine = LamaEngine()
    return _engine
