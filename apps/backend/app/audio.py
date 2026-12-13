"""Local controls for the three installed Qwen3-TTS launchers."""

import asyncio
import os
import re
import signal
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

import httpx
from fastapi import APIRouter, Header, HTTPException

router = APIRouter(prefix="/api/audio")
ROOT = Path.home() / "AI/Qwen3-TTS"


@dataclass
class Service:
    script: str
    model: str
    port: int
    process: subprocess.Popen | None = None
    stopping: int | None = None
    failed: bool = False
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    @property
    def url(self):
        return f"http://127.0.0.1:{self.port}"

    def read_port(self):
        try:
            script = (ROOT / self.script).read_text()
        except (OSError, UnicodeError):
            return None
        match = re.search(rf"(?m)^exec /bin/zsh start\.zsh {self.model} (\d{{1,5}})\s*$", script)
        if match and 1024 <= int(match[1]) <= 65535:
            return int(match[1])
        return None

    async def probe(self):
        try:
            async with httpx.AsyncClient(trust_env=False, timeout=1) as client:
                response = await client.get(self.url + "/config")
            if response.is_success and f"`models/{self.model}`" in response.text:
                return "running"
        except httpx.ConnectError:
            return "offline"
        except httpx.HTTPError:
            pass
        return "occupied"

    def listener(self):
        # Only adopt a manually launched process after checking its socket and command.
        try:
            pid = int(subprocess.check_output(
                ["/usr/sbin/lsof", "-nP", "-t", f"-iTCP@127.0.0.1:{self.port}", "-sTCP:LISTEN"],
                timeout=2, stderr=subprocess.DEVNULL,
            ))
            command = subprocess.check_output(
                ["/bin/ps", "-ww", "-p", str(pid), "-o", "command="], text=True, timeout=2,
            ).strip()
        except (ValueError, OSError, subprocess.SubprocessError):
            return None
        binary = ROOT / ".venv/bin"
        prefix = f"{binary}/python3 {binary}/qwen-tts-demo models/{self.model} "
        if command.startswith(prefix) and f" --ip 127.0.0.1 --port {self.port} " in command + " ":
            return pid
        return None

    async def status(self):
        if self.process and self.process.poll() is not None:
            self.failed = self.stopping is None and self.process.returncode != 0
            self.process = None
        if not self.process and not self.stopping:
            port = self.read_port()
            if port is None:
                return "missing"
            self.port = port
        state = await self.probe()
        if self.stopping:
            if self.process or (state == "running" and await asyncio.to_thread(self.listener) == self.stopping):
                return "stopping"
            self.stopping = None
        if state == "offline":
            if self.process:
                return "starting"
            if self.failed:
                return "failed"
        return state

    async def change(self, action):
        async with self.lock:
            state = await self.status()
            if action == "start" and state in ("offline", "failed"):
                try:
                    self.process = subprocess.Popen(
                        ["/bin/zsh", str(ROOT / self.script)], cwd=ROOT,
                        env={**os.environ, "AUTO_OPEN": "0"},
                        stdin=subprocess.DEVNULL, start_new_session=True,
                    )
                except OSError as exc:
                    raise HTTPException(500, "无法启动 Qwen3-TTS") from exc
                self.failed = False
            elif action == "stop" and state in ("running", "starting"):
                pid = self.process.pid if self.process else await asyncio.to_thread(self.listener)
                if not pid:
                    raise HTTPException(409, "无法核实进程，请在启动它的终端按 Control+C")
                try:
                    os.kill(pid, signal.SIGTERM)
                    self.stopping = pid
                except ProcessLookupError:
                    pass
                except PermissionError as exc:
                    raise HTTPException(403, "没有权限停止该服务") from exc
            elif state in ("missing", "occupied"):
                raise HTTPException(409, "请检查启动脚本或端口占用")


services = {
    "preset": Service("1-预设音色.command", "CustomVoice", 8101),
    "design": Service("2-声音设计.command", "VoiceDesign", 8102),
    "clone": Service("3-声音克隆.command", "Base", 8103),
}


@router.get("")
async def list_services():
    async def describe(key, service):
        async with service.lock:
            return {"id": key, "url": service.url, "state": await service.status()}

    return await asyncio.gather(*(describe(key, service) for key, service in services.items()))


@router.post("/{key}/{action}", status_code=204)
async def control(key: Literal["preset", "design", "clone"], action: Literal["start", "stop"],
                  x_ming_audio: str = Header()):
    # Require a non-simple request so browser clients go through CORS preflight.
    if x_ming_audio != "1":
        raise HTTPException(403)
    await services[key].change(action)
