"""图片处理运行配置，全部可通过环境变量覆盖。"""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]


def _env_path(name: str, default: Path) -> Path:
    raw = os.getenv(name)
    return Path(raw).expanduser().resolve() if raw else default


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, ""))
    except (TypeError, ValueError):
        return default


@dataclass(frozen=True)
class ImageSettings:
    app_name: str = "ming-image-tool"
    version: str = "0.1.0"
    data_dir: Path = _env_path("MING_IMAGE_DATA_DIR", BACKEND_DIR / ".data" / "image")
    model_dir: Path = _env_path("MING_IMAGE_MODEL_DIR", BACKEND_DIR / ".data" / "image" / "models")
    max_upload_mb: int = _env_int("MING_IMAGE_MAX_UPLOAD_MB", 30)
    max_pixels: int = _env_int("MING_IMAGE_MAX_PIXELS", 50_000_000)
    ttl_hours: int = _env_int("MING_IMAGE_TTL_HOURS", 24)
    lama_device: str = os.getenv("MING_IMAGE_LAMA_DEVICE", "cpu")

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def tasks_dir(self) -> Path:
        return self.data_dir / "tasks"

    @property
    def history_file(self) -> Path:
        return self.data_dir / "history.jsonl"

    @property
    def state_file(self) -> Path:
        return self.data_dir / "engine-state.json"

    @property
    def install_log(self) -> Path:
        return self.data_dir / "install.log"

    def ensure_dirs(self) -> None:
        self.tasks_dir.mkdir(parents=True, exist_ok=True)
        self.model_dir.mkdir(parents=True, exist_ok=True)


settings = ImageSettings()
settings.ensure_dirs()

# 让 rembg / torch 的缓存都落在项目数据目录，避免污染用户主目录
os.environ.setdefault("U2NET_HOME", str(settings.model_dir))
os.environ.setdefault("TORCH_HOME", str(settings.model_dir / "torch"))
