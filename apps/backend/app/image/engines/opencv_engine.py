"""OpenCV Telea 兜底修复（效果弱但零依赖风险）。"""
from __future__ import annotations

import numpy as np
from PIL import Image


class OpenCVInpaintEngine:
    name = "opencv-telea"

    def inpaint(self, image: Image.Image, mask: Image.Image) -> Image.Image:
        import cv2

        rgb = np.array(image.convert("RGB"))
        bgr = rgb[:, :, ::-1].copy()
        m = np.array(mask.convert("L"))
        m = (m > 127).astype(np.uint8) * 255
        out = cv2.inpaint(bgr, m, 3, cv2.INPAINT_TELEA)
        return Image.fromarray(out[:, :, ::-1])

    def warmup(self) -> bool:
        return True
