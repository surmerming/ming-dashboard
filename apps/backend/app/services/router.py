from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.services import config
from app.services.config import ServiceConfig, SERVICES, get_service
from app.services import manager

router = APIRouter()


def _service_or_404(service_id: str) -> ServiceConfig:
    try:
        return get_service(service_id)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"未知服务: {service_id}")


@router.get("/api/services")
def list_services() -> dict:
    items = [manager.get_status(service) for service in SERVICES.values()]
    return {"items": items, "mine_root": str(config.MINE_ROOT), "supported": list(SERVICES.keys())}


@router.post("/api/services/{service_id}/start")
def start_service(service_id: str) -> dict:
    service = _service_or_404(service_id)
    try:
        return manager.start_service(service)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/api/services/{service_id}/stop")
def stop_service(service_id: str) -> dict:
    service = _service_or_404(service_id)
    try:
        return manager.stop_service(service)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/api/services/{service_id}/logs")
def service_logs(service_id: str, lines: int = 300) -> dict:
    service = _service_or_404(service_id)
    lines = max(1, min(lines, 2000))
    return {"id": service.id, "lines": manager.tail_logs(service, lines)}
