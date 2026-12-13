"""受管服务目录。

当前只支持 mine 根目录下的服务：stock_monitor、zoo-to-study、car-to-study、beijing-axis-3d。
新增服务时只需在 SERVICES 里追加一条 ServiceConfig 即可，前后端无需改动。
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

MINE_ROOT = Path(
    os.environ.get("MING_SERVICES_ROOT", "/Users/aiming/Documents/workspace/code/mine")
).expanduser()


@dataclass(frozen=True)
class ServiceConfig:
    id: str
    name: str
    description: str
    path: str
    start_command: str
    access_url: str
    ports: list[int]


SERVICES: dict[str, ServiceConfig] = {
    "stock_monitor": ServiceConfig(
        id="stock_monitor",
        name="股票监控",
        description="实时股票行情查询终端：前端运行在 3333，后端 API 运行在 4444。",
        path=str(MINE_ROOT / "stock_monitor"),
        start_command="pnpm dev",
        access_url="http://localhost:3333",
        ports=[3333, 4444],
    ),
    "zoo-to-study": ServiceConfig(
        id="zoo-to-study",
        name="Wild Pals · 动物园研学",
        description="Three.js 动物研学互动页面，Vite 开发服务器默认端口 5173。",
        path=str(MINE_ROOT / "zoo-to-study"),
        start_command="pnpm dev",
        access_url="http://localhost:5173",
        ports=[5173],
    ),
    "car-to-study": ServiceConfig(
        id="car-to-study",
        name="福宝车展 · 车型图鉴",
        description="40 种车型真实图鉴 + three.js 3D 展台，本地静态服务运行在 5175。",
        path=str(MINE_ROOT / "car-to-study"),
        start_command="PORT=5175 pnpm dev",
        access_url="http://localhost:5175",
        ports=[5175],
    ),
    "beijing-axis-3d": ServiceConfig(
        id="beijing-axis-3d",
        name="北京中轴线 · 3D 导览",
        description="北京中轴线 3D 互动地图与 89 站语音导览，Vite 开发服务器运行在 5176。",
        path=str(MINE_ROOT / "beijing-axis-3d"),
        start_command="npm run dev -- --port 5176 --strictPort",
        access_url="http://localhost:5176",
        ports=[5176],
    ),
}


def get_service(service_id: str) -> ServiceConfig:
    service = SERVICES.get(service_id)
    if service is None:
        raise KeyError(service_id)
    return service
