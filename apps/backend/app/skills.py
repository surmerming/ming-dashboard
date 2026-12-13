from dataclasses import dataclass, field
from hashlib import sha256
from uuid import uuid4
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory
from threading import Lock

import yaml
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from tomlkit.exceptions import TOMLKitError

from app.skill_settings import CONFIGS, availability, read_config, save_config, updated_config

router = APIRouter(prefix="/api/skills")
ROOTS = {
    "WorkBuddy": [".workbuddy/skills"],
    "豆包": ["Doubao/skills"],
    "Codex": [".codex/skills", ".agents/skills"],
    "Claude": [".claude/skills"],
    "Qoder": [".qoder/skills"],
}
mutation_lock = Lock()


@dataclass
class Skill:
    name: str
    display: str
    description: str
    sources: dict[str, Path]
    entries: dict[Path, tuple[str, bool, bool]] = field(default_factory=dict)
    installs: dict[str, list[Path]] = field(default_factory=dict)


def installation(platform: str, folder: Path):
    stat = folder.lstat()
    identity = f"{folder}:{stat.st_dev}:{stat.st_ino}:{stat.st_ctime_ns}"
    return {
        "id": sha256(identity.encode()).hexdigest(),
        "platform": platform,
        "path": "~/" + str(folder.relative_to(Path.home())),
        "link": folder.is_symlink(),
    }


def metadata(folder: Path) -> tuple[str, str, str, bool, bool]:
    with (folder / "SKILL.md").open(encoding="utf-8-sig", errors="replace") as file:
        header = file.read(65536)
    match = re.match(r"^---[ \t]*\n(.*?)\n---[ \t]*(?:\n|$)", header, re.S)
    fields = {}
    if match:
        try:
            fields = yaml.safe_load(match[1])
        except (yaml.YAMLError, RecursionError):
            # Some descriptions contain unquoted colons.
            fields = dict(re.findall(r"^(name|display_name|description):[ \t]*(.+)$", match[1], re.M))
    def field(key: str) -> str:
        value = fields.get(key) if isinstance(fields, dict) else None
        return " ".join(value.split()) if isinstance(value, str) else ""

    if not isinstance(fields, dict):
        fields = {}
    return (
        field("name") or folder.name, field("display_name") or field("displayName"),
        field("description") or field("description_zh"),
        fields.get("disable-model-invocation") is True, fields.get("user-invocable") is not False,
    )


def scan() -> tuple[dict[str, Skill], list[str]]:
    skills = {}
    warnings = set()
    for platform, roots in ROOTS.items():
        for root in roots:
            try:
                folders = sorted((Path.home() / root).iterdir())
            except FileNotFoundError:
                continue
            except OSError:
                warnings.add(platform)
                continue
            for folder in folders:
                if folder.name.startswith("."):
                    continue
                try:
                    name, display, description, manual_only, user_allowed = metadata(folder)
                except (FileNotFoundError, NotADirectoryError):
                    continue
                except OSError:
                    warnings.add(platform)
                    continue
                item = skills.setdefault(name.casefold(), Skill(name, display, description, {}))
                item.entries[folder] = (name, manual_only, user_allowed)
                item.sources.setdefault(platform, folder)
                item.installs.setdefault(platform, []).append(folder)
                item.display = item.display or display
                item.description = item.description or description
    return skills, sorted(warnings)


@router.get("")
def list_skills():
    with mutation_lock:
        skills, warnings = scan()
        configs = {p: read_config(p) for p in CONFIGS}
        items = []
        for skill in skills.values():
            installs = []
            for platform, folders in skill.installs.items():
                for folder in folders:
                    try:
                        installs.append(installation(platform, folder))
                    except OSError:
                        if platform not in warnings:
                            warnings.append(platform)
            items.append({
                "name": skill.name, "display": skill.display or skill.name,
                "description": skill.description, "platforms": list(skill.sources),
                "installs": installs,
                "states": {
                    p: availability(p, configs.get(p), {f: skill.entries[f] for f in paths})
                    for p, paths in skill.installs.items()
                },
            })
    return {
        "platforms": list(ROOTS),
        "warnings": warnings,
        "items": items,
    }


class StateRequest(BaseModel):
    name: str
    platform: str
    state: str
    revision: str


@router.post("/state")
def change_state(payload: StateRequest):
    platform = payload.platform
    if platform not in CONFIGS:
        raise HTTPException(400, "该平台暂不支持修改")
    with mutation_lock:
        skills, warnings = scan()
        skill = skills.get(payload.name.casefold())
        if not skill or platform not in skill.installs or platform in warnings:
            raise HTTPException(409, "安装信息已变更，请刷新")
        config = read_config(platform)
        if not config or config.revision != payload.revision:
            raise HTTPException(409, "配置有变更或无法读取，请刷新后重试")
        entries = {f: skill.entries[f] for f in skill.installs[platform]}
        current = availability(platform, config, entries)
        if payload.state not in current["options"]:
            raise HTTPException(400, "该 Skill 不支持此状态")
        if current["state"] != payload.state:
            try:
                content = updated_config(platform, config, entries, payload.state)
                save_config(config, content)
            except (OSError, TOMLKitError, ValueError, TypeError) as exc:
                raise HTTPException(409, "无法备份或写入配置，请检查权限和格式") from exc
        return {"state": payload.state}


class UninstallRequest(BaseModel):
    name: str
    ids: set[str] = Field(min_length=1, max_length=100)


@router.post("/uninstall")
def uninstall(payload: UninstallRequest):
    with mutation_lock:
        skills, warnings = scan()
        item = skills.get(payload.name.casefold())
        if not item:
            raise HTTPException(409, "安装信息已变更，请刷新")
        try:
            selected = {
                folder for platform, folders in item.installs.items()
                for folder in folders
                if platform not in warnings and installation(platform, folder)["id"] in payload.ids
            }
            if len(selected) != len(payload.ids):
                raise HTTPException(409, "安装信息已变更，请刷新")
            # Moving an installation must not break a link left on another platform.
            directories = [p.resolve() for p in selected if not p.is_symlink()]
            for skill in skills.values():
                for paths in skill.installs.values():
                    for path in paths:
                        if path not in selected and any(path.resolve().is_relative_to(d) for d in directories):
                            raise HTTPException(409, "其他安装依赖此目录，请先移除关联链接")
            backup = Path.home() / ".ming-dashboard/skill-backups" / uuid4().hex
            errors = []
            for folder in selected:
                try:
                    # Rename the entry itself, never follow a symlink to its source.
                    destination = backup / folder.relative_to(Path.home())
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    folder.rename(destination)
                except OSError:
                    errors.append(str(folder.relative_to(Path.home())))
            return {"errors": errors, "removed": len(selected) - len(errors)}
        except (OSError, RuntimeError) as exc:
            raise HTTPException(409, "无法验证安装目录，请刷新后重试") from exc


class SyncRequest(BaseModel):
    name: str
    source: str
    targets: list[str] = Field(min_length=1, max_length=5)


def copy_skill(source: Path, root: Path):
    destination = root / source.name
    if destination.exists() or destination.is_symlink():
        raise FileExistsError
    root.mkdir(parents=True, exist_ok=True)
    # Stage under the target filesystem so incomplete copies never appear in the list.
    with TemporaryDirectory(dir=root, prefix=".sync-") as tmp:
        staged = Path(tmp) / source.name
        shutil.copytree(source, staged, symlinks=True)
        for entry in staged.rglob("*"):
            if entry.is_symlink() and (entry.readlink().is_absolute() or not entry.resolve().is_relative_to(staged.resolve())):
                raise ValueError
        staged.rename(destination)


@router.post("/sync")
def sync(payload: SyncRequest):
    if any(target not in ROOTS for target in payload.targets):
        raise HTTPException(400, "未知平台")
    with mutation_lock:
        skills, warnings = scan()
        item = skills.get(payload.name.casefold())
        if not item or payload.source not in item.sources:
            raise HTTPException(409, "来源已变更，请刷新")
        errors = {}
        for target in dict.fromkeys(payload.targets):
            if target in item.sources:
                errors[target] = "已安装"
                continue
            if target in warnings:
                errors[target] = "目录读取不完整"
                continue
            try:
                copy_skill(item.sources[payload.source], Path.home() / ROOTS[target][0])
            except FileExistsError:
                errors[target] = "同名目录已存在"
            except (ValueError, RuntimeError):
                errors[target] = "包含外部或循环链接"
            except OSError:
                errors[target] = "复制失败，请检查权限和磁盘空间"
        return {"errors": errors}
