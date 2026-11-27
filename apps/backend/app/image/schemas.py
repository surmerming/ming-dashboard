"""图片处理响应模型（对外 camelCase，对内 snake_case）。"""
from __future__ import annotations

from typing import Dict, List

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class FileMeta(CamelModel):
    url: str
    bytes: int
    width: int
    height: int
    format: str


class ResultMeta(FileMeta):
    download_url: str
    has_alpha: bool
    name: str


class TaskResult(CamelModel):
    task_id: str
    kind: str
    original: FileMeta
    result: ResultMeta
    metrics: Dict[str, str | int | float]
    warnings: List[str]
    elapsed_ms: int


class HistoryItem(CamelModel):
    task_id: str
    kind: str
    created_at: str
    file_name: str
    original: FileMeta
    result: FileMeta
    elapsed_ms: int
