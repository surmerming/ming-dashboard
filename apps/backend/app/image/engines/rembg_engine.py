"""rembg 抠图引擎：会话按模型名缓存单例。"""
from __future__ import annotations

import io
import logging
import threading

from PIL import Image

logger = logging.getLogger(__name__)

_SUPPORTED = ("u2net", "isnet-general-use")
_sessions: dict[str, object] = {}
_lock = threading.Lock()


class BackgroundRemover:
    name = "rembg"

    @staticmethod
    def normalize_model(model: str) -> str:
        return model if model in _SUPPORTED else "u2net"

    def session(self, model: str) -> object:
        key = self.normalize_model(model)
        if key in _sessions:
            return _sessions[key]
        with _lock:
            if key in _sessions:
                return _sessions[key]
            from rembg import new_session

            logger.info("加载 rembg 模型 %s（首次会下载权重）", key)
            _sessions[key] = new_session(key)
            logger.info("rembg 模型 %s 就绪", key)
            return _sessions[key]

    def remove(
        self,
        image: Image.Image,
        *,
        model: str = "u2net",
        alpha_matting: bool = False,
        feather: float = 1.0,
    ) -> Image.Image:
        from rembg import remove

        buf = io.BytesIO()
        image.save(buf, "PNG")
        kwargs = {
            "session": self.session(model),
            "alpha_matting": alpha_matting,
        }
        if alpha_matting:
            kwargs.update(
                alpha_matting_foreground_threshold=240,
                alpha_matting_background_threshold=15,
                alpha_matting_erode_size=10,
            )
        result_bytes = remove(buf.getvalue(), **kwargs)
        result = Image.open(io.BytesIO(result_bytes)).convert("RGBA")

        if feather and feather > 0:
            from PIL import ImageFilter

            alpha = result.getchannel("A").filter(ImageFilter.GaussianBlur(radius=feather))
            result.putalpha(alpha)
        return result

    def available(self) -> bool:
        try:
            import rembg  # noqa: F401
            import onnxruntime  # noqa: F401
        except Exception:  # noqa: BLE001
            return False
        return True

    def loaded_models(self) -> list[str]:
        return list(_sessions.keys())
