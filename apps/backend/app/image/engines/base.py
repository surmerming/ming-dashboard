"""修复引擎抽象层。"""
from __future__ import annotations

from typing import Protocol

from PIL import Image


class InpaintEngine(Protocol):
    name: str

    def inpaint(self, image: Image.Image, mask: Image.Image) -> Image.Image: ...


class BackgroundEngine(Protocol):
    name: str

    def remove(self, image: Image.Image, *, alpha_matting: bool) -> Image.Image: ...
