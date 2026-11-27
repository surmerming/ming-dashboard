"""图片处理依赖安装：core（压缩）与 ml（抠图 / AI 修复）两层。

安装直接复用后端自身虚拟环境（sys.executable -m pip），状态写入数据目录，
前端轮询 /api/image/engine 获取进度，关闭页面不影响安装。
"""
from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any, Dict, Optional

from app.image.config import BACKEND_DIR, settings

REQ_CORE = BACKEND_DIR / "requirements-image-core.txt"
REQ_ML = BACKEND_DIR / "requirements-image-ml.txt"

_lock = threading.Lock()
_process: Optional[subprocess.Popen[str]] = None
_cancel = threading.Event()
_state: Dict[str, Any] = {}


class InstallBusy(RuntimeError):
    pass


def _has(module: str) -> bool:
    try:
        return importlib.util.find_spec(module) is not None
    except (ImportError, ValueError):
        return False


def core_available() -> bool:
    return _has("PIL") and _has("numpy") and _has("multipart")


def ml_available() -> bool:
    return _has("rembg") and _has("onnxruntime") and _has("torch")


def watermark_available() -> bool:
    return core_available() and (_has("cv2") or _has("torch"))


def background_available() -> bool:
    return core_available() and ml_available()


def _read_state() -> Dict[str, Any]:
    if _state:
        return dict(_state)
    path = settings.state_file
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def _write_state(patch: Dict[str, Any]) -> None:
    with _lock:
        current = _read_state()
        current.update(patch)
        current["updated_at"] = time.time()
        _state.clear()
        _state.update(current)
        settings.data_dir.mkdir(parents=True, exist_ok=True)
        settings.state_file.write_text(json.dumps(current, ensure_ascii=False), encoding="utf-8")


def _log(line: str) -> None:
    try:
        settings.data_dir.mkdir(parents=True, exist_ok=True)
        with settings.install_log.open("a", encoding="utf-8") as fp:
            fp.write(line.rstrip() + "\n")
    except OSError:
        pass


def _tail(lines: int = 12) -> str:
    try:
        text = settings.install_log.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return ""
    return "\n".join(text.strip().splitlines()[-lines:])


def _model_files() -> Dict[str, bool]:
    model_dir = settings.model_dir

    def has_onnx(stem: str) -> bool:
        # rembg 会把权重放到 $U2NET_HOME/models/<name>/<name>.onnx
        candidates = (
            model_dir / f"{stem}.onnx",
            model_dir / "models" / f"{stem}.onnx",
            model_dir / "models" / stem / f"{stem}.onnx",
        )
        return any(path.exists() for path in candidates)

    return {
        "u2net": has_onnx("u2net"),
        "isnet-general-use": has_onnx("isnet-general-use"),
        "lama": (model_dir / "big-lama.pt").exists(),
    }


def status() -> Dict[str, Any]:
    importlib.invalidate_caches()
    state = _read_state()
    # 后端热重载会杀掉 worker 及其 pip 子进程，旧状态需要自动回收
    if state.get("installing") and state.get("worker_pid") != os.getpid():
        _write_state(
            {
                "installing": None,
                "message": "上次安装被中断（后端已重启），请重试",
                "last_error": None,
                "worker_pid": None,
            }
        )
        state = _read_state()
    core = core_available()
    ml = ml_available()
    installing = state.get("installing")
    last_error = state.get("last_error")

    if installing:
        overall = "installing"
    elif core and ml:
        overall = "ready"
    elif core:
        overall = "degraded"
    elif last_error:
        overall = "failed"
    else:
        overall = "absent"

    if _has("torch"):
        inpaint = "lama"
    elif _has("cv2"):
        inpaint = "opencv-telea"
    else:
        inpaint = "unavailable"

    return {
        "state": overall,
        "core": core,
        "ml": ml,
        "features": {
            "compress": core,
            "watermark": watermark_available(),
            "background": background_available(),
        },
        "engines": {
            "inpaint": inpaint,
            "background": "rembg" if _has("rembg") and _has("onnxruntime") else "unavailable",
        },
        "models": _model_files(),
        "install": {
            "core": "ok" if core else "absent",
            "ml": "ok" if ml else "absent",
            "installing": installing,
            "message": state.get("message", ""),
            "log": _tail(),
        },
        "limits": {
            "maxUploadMb": settings.max_upload_mb,
            "maxPixels": settings.max_pixels,
            "ttlHours": settings.ttl_hours,
        },
        "lastError": last_error,
    }


def _pip_install(requirements: Path, stage: str) -> None:
    if not requirements.exists():
        raise RuntimeError(f"缺少依赖清单：{requirements}")
    _write_state({"installing": stage, "message": f"开始安装 {stage} 依赖…", "last_error": None})
    _log(f"\n=== [{time.strftime('%H:%M:%S')}] install {stage}: {requirements.name} ===")

    env = os.environ.copy()
    env["PIP_DISABLE_PIP_VERSION_CHECK"] = "1"
    env["PYTHONUNBUFFERED"] = "1"

    cmd = [sys.executable, "-m", "pip", "install", "--upgrade", "--no-input", "-r", str(requirements)]
    proc = subprocess.Popen(
        cmd,
        cwd=str(BACKEND_DIR),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
    )
    global _process
    _process = proc

    last_message = ""
    try:
        assert proc.stdout is not None
        for raw in proc.stdout:
            line = raw.strip()
            if not line:
                continue
            _log(line)
            if len(line) > 180:
                line = line[:180] + "…"
            if line != last_message:
                last_message = line
                _write_state({"message": line})
            if _cancel.is_set():
                proc.terminate()
                break
        code = proc.wait()
    finally:
        _process = None

    if _cancel.is_set():
        raise RuntimeError("安装已取消")
    if code != 0:
        raise RuntimeError(f"{stage} 依赖安装失败（pip 退出码 {code}），请查看安装日志后重试")


def _worker(tier: str) -> None:
    try:
        importlib.invalidate_caches()
        if tier in ("core", "all"):
            _pip_install(REQ_CORE, "core")
            importlib.invalidate_caches()
        if tier in ("ml", "all"):
            _pip_install(REQ_ML, "ml")
            importlib.invalidate_caches()
        core_ok = core_available()
        ml_ok = ml_available()
        message = "安装完成" if core_ok else "安装完成，但核心组件仍不可用"
        if tier in ("ml", "all") and not ml_ok:
            message = "core 已就绪，ml 组件未完整安装，可重试"
        _write_state({"installing": None, "message": message, "last_error": None, "worker_pid": None})
        _log(f"=== done core={core_ok} ml={ml_ok} ===")
    except Exception as exc:  # noqa: BLE001
        cancelled = "取消" in str(exc)
        _write_state(
            {
                "installing": None,
                "message": str(exc),
                "last_error": None if cancelled else str(exc),
                "worker_pid": None,
            }
        )
        _log(f"=== {'cancelled' if cancelled else 'failed'}: {exc} ===")
    finally:
        _cancel.clear()


def start(tier: str = "all") -> None:
    if tier not in ("core", "ml", "all"):
        raise ValueError("tier 只支持 core / ml / all")
    if _process is not None or _read_state().get("installing"):
        raise InstallBusy("已有安装任务在进行，请等待完成")

    _cancel.clear()
    _write_state(
        {
            "installing": "core" if tier in ("core", "all") else "ml",
            "message": "准备安装…",
            "last_error": None,
            "worker_pid": os.getpid(),
        }
    )
    threading.Thread(target=_worker, args=(tier,), name="image-installer", daemon=True).start()


def cancel() -> bool:
    stopped = False
    if _process is not None:
        _cancel.set()
        try:
            _process.terminate()
        except OSError:
            pass
        stopped = True
    # 进程已退出 / worker 被重载时，清理残留的 installing 状态
    if _read_state().get("installing"):
        _write_state(
            {
                "installing": None,
                "message": "安装已暂停",
                "last_error": None,
                "worker_pid": None,
            }
        )
        stopped = True
    return stopped
