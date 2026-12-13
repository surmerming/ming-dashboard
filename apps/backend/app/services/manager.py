"""本地服务的进程生命周期管理。

设计要点：
- 每个服务在 <backend>/.data/services/ 下维护 <id>.pid / <id>.json / <id>.log，
  后端重启后仍能识别此前启动的服务。
- 启动时以 start_new_session=True 拉起，整个进程组可被一次性停止；
  停止后再用 lsof 兜底清理占用端口的残留进程。
- 状态判定以端口探测为准（可访问 = running），进程存活但端口未就绪 = starting。
"""

from __future__ import annotations

import json
import os
import signal
import socket
import subprocess
import time
from pathlib import Path

from app.services.config import ServiceConfig

DATA_DIR = Path(__file__).resolve().parents[2] / ".data" / "services"

# 非交互 shell 下常见的 pnpm / node 安装位置，主动补到 PATH 上
_EXTRA_BIN_DIRS = (
    "/opt/homebrew/bin",
    "/usr/local/bin",
    str(Path.home() / "Library" / "pnpm" / "bin"),
)


def _ensure_dir() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)


def _pid_file(service_id: str) -> Path:
    return DATA_DIR / f"{service_id}.pid"


def _meta_file(service_id: str) -> Path:
    return DATA_DIR / f"{service_id}.json"


def _log_file(service_id: str) -> Path:
    return DATA_DIR / f"{service_id}.log"


def _build_env() -> dict[str, str]:
    env = os.environ.copy()
    existing = set(filter(None, env.get("PATH", "").split(":")))
    extra = [path for path in _EXTRA_BIN_DIRS if path not in existing and Path(path).exists()]
    if extra:
        env["PATH"] = ":".join(extra) + ":" + env.get("PATH", "")
    return env


def _shell_args(command: str) -> list[str]:
    """通过用户的 shell 执行命令，并主动 source rc 确保 pnpm/node 可用。"""
    shell = os.environ.get("SHELL") or "/bin/zsh"
    if "zsh" in shell:
        script = f"source ~/.zprofile >/dev/null 2>&1; source ~/.zshrc >/dev/null 2>&1; {command}"
    elif "bash" in shell:
        script = f"source ~/.bash_profile >/dev/null 2>&1; source ~/.bashrc >/dev/null 2>&1; {command}"
    else:
        script = command
    return [shell, "-c", script]


def is_port_open(port: int, timeout: float = 0.4) -> bool:
    # Vite / Node 默认常绑定到 IPv6 回环 ::1，需同时探测 IPv4 与 IPv6，
    # 否则像 3333/5173 这类仅监听 [::1] 的端口会被误判为未就绪。
    for host in ("127.0.0.1", "::1"):
        try:
            with socket.create_connection((host, port), timeout=timeout):
                return True
        except OSError:
            continue
    return False


def _read_pid(service_id: str) -> int | None:
    path = _pid_file(service_id)
    if not path.exists():
        return None
    try:
        return int(path.read_text(encoding="utf-8").strip())
    except (OSError, ValueError):
        return None


def _write_pid(service_id: str, pid: int) -> None:
    _ensure_dir()
    _pid_file(service_id).write_text(str(pid), encoding="utf-8")


def _clear_pid(service_id: str) -> None:
    try:
        _pid_file(service_id).unlink()
    except FileNotFoundError:
        pass


def _process_alive(pid: int | None) -> bool:
    if not pid or pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def _read_started_at(service_id: str) -> float | None:
    path = _meta_file(service_id)
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8")).get("started_at")
    except (OSError, ValueError):
        return None


def get_status(service: ServiceConfig) -> dict:
    pid = _read_pid(service.id)
    alive = _process_alive(pid)
    port_open = any(is_port_open(port) for port in service.ports)

    if port_open:
        state = "running"
    elif alive:
        state = "starting"
    else:
        state = "stopped"
        if pid:
            # 进程已退出但 pid 文件残留，清理掉
            _clear_pid(service.id)

    return {
        "id": service.id,
        "name": service.name,
        "description": service.description,
        "path": service.path,
        "start_command": service.start_command,
        "access_url": service.access_url,
        "ports": list(service.ports),
        "status": state,
        "pid": pid if alive else None,
        "ready": state == "running",
        "started_at": _read_started_at(service.id) if state != "stopped" else None,
    }


def start_service(service: ServiceConfig) -> dict:
    current = get_status(service)
    if current["status"] != "stopped":
        return current

    if not Path(service.path).is_dir():
        raise RuntimeError(f"服务目录不存在: {service.path}")

    _ensure_dir()
    log_path = _log_file(service.id)
    log_handle = log_path.open("ab", buffering=0)
    try:
        proc = subprocess.Popen(
            _shell_args(service.start_command),
            cwd=service.path,
            env=_build_env(),
            stdout=log_handle,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
    except OSError as exc:
        log_handle.close()
        raise RuntimeError(f"启动失败: {exc}") from exc

    _write_pid(service.id, proc.pid)
    _meta_file(service.id).write_text(
        json.dumps({"pid": proc.pid, "started_at": time.time()}), encoding="utf-8"
    )
    log_handle.close()
    return get_status(service)


def stop_service(service: ServiceConfig) -> dict:
    pid = _read_pid(service.id)
    if _process_alive(pid):
        try:
            os.killpg(os.getpgid(pid), signal.SIGTERM)
        except OSError:
            pass
        deadline = time.time() + 6
        while time.time() < deadline and _process_alive(pid):
            time.sleep(0.3)
        if _process_alive(pid):
            try:
                os.killpg(os.getpgid(pid), signal.SIGKILL)
            except OSError:
                pass

    # 兜底：杀掉仍占用服务端口的残留进程
    for port in service.ports:
        _kill_on_port(port)

    _clear_pid(service.id)
    try:
        _meta_file(service.id).unlink()
    except FileNotFoundError:
        pass
    return get_status(service)


def _kill_on_port(port: int) -> None:
    try:
        result = subprocess.run(
            ["lsof", "-ti", f":{port}"], capture_output=True, text=True, timeout=5
        )
    except (OSError, subprocess.TimeoutExpired):
        return
    for raw in result.stdout.splitlines():
        raw = raw.strip()
        if not raw:
            continue
        try:
            os.kill(int(raw), signal.SIGKILL)
        except (OSError, ValueError):
            pass


def tail_logs(service: ServiceConfig, lines: int = 200) -> list[str]:
    path = _log_file(service.id)
    if not path.exists():
        return []
    try:
        with path.open("r", encoding="utf-8", errors="replace") as handle:
            content = handle.readlines()
    except OSError:
        return []
    return [line.rstrip("\n") for line in content[-lines:]]
