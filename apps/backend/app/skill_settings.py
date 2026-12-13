"""User-level Skill settings. Never return the contents of platform configs to clients."""
from dataclasses import dataclass
from hashlib import sha256
import json
import os
import re
from pathlib import Path
from tempfile import NamedTemporaryFile
from uuid import uuid4

from fastapi import HTTPException
import tomlkit
from tomlkit.exceptions import TOMLKitError

CONFIGS = {
    "豆包": "Library/Application Support/Doubao/Default/Preferences",
    "WorkBuddy": ".workbuddy/settings.json",
    "Codex": ".codex/config.toml",
    "Claude": ".claude/settings.json",
    "Qoder": ".qoder/settings.json",
}
MANUAL = "user-invocable-only"


@dataclass
class Config:
    path: Path
    original: bytes | None
    data: dict

    @property
    def revision(self):
        return sha256(self.original).hexdigest() if self.original is not None else "missing"


def doubao_paths(data: dict) -> list[str]:
    paths = data["saman"]["agent_skill"]["disabled_local_skill_paths"]
    if not isinstance(paths, list) or not all(isinstance(p, str) for p in paths):
        raise ValueError("Invalid Doubao skill paths")
    return paths


def check_doubao_lock(path: Path):
    # Chromium uses a symlink whose target is a host/PID, so exists() alone misses it.
    lock = path.parent.parent / "SingletonLock"
    try:
        lock.lstat()
    except FileNotFoundError:
        return
    raise HTTPException(409, "豆包配置正在使用，请用 ⌘Q 完全退出豆包，刷新列表后再保存。")


def update_doubao(config: Config, entries, state: str) -> bytes:
    paths = doubao_paths(config.data)
    targets = [str(folder) for folder in entries]
    if state == "on":
        updated = [p for p in paths if p not in targets]
    else:
        updated = paths + [p for p in targets if p not in paths]

    # Replace only this array. Preserve the byte representation of unrelated preferences.
    original = config.original.decode("utf-8")
    matches = list(re.finditer(r'"disabled_local_skill_paths"\s*:\s*', original))
    if len(matches) != 1:
        raise ValueError("Ambiguous Doubao setting")
    start = matches[0].end()
    value, end = json.JSONDecoder().raw_decode(original, start)
    if value != paths:
        raise ValueError("Unexpected Doubao setting")
    replacement = json.dumps(updated, ensure_ascii=False, separators=(",", ":"))
    result = original[:start] + replacement + original[end:]
    if doubao_paths(json.loads(result)) != updated:
        raise ValueError("Doubao setting verification failed")
    return result.encode()


def read_config(platform: str) -> Config | None:
    path = Path.home() / CONFIGS[platform]
    try:
        if path.is_symlink():
            return None
        try:
            raw = path.read_bytes()
        except FileNotFoundError:
            raw = None
        if platform == "豆包":
            if raw is None:
                return None
            data = json.loads(raw)
            doubao_paths(data)
        elif platform == "Codex":
            data = tomlkit.parse((raw or b"").decode())
            skills = data.get("skills", {})
            if not isinstance(skills, dict):
                return None
            rules = skills.get("config", [])
            if not isinstance(rules, list) or any(
                not isinstance(r, dict) or not isinstance(r.get("enabled", True), bool)
                or ("path" in r) == ("name" in r)
                or not isinstance(r.get("path", r.get("name")), str)
                for r in rules
            ):
                return None
        else:
            data = json.loads(raw) if raw is not None else {}
            if not isinstance(data, dict) or not isinstance(data.get("skillOverrides", {}), dict):
                return None
        return Config(path, raw, data)
    except (OSError, ValueError, KeyError, TypeError, TOMLKitError, RecursionError):
        return None


def codex_match(rules, name, folder):
    file = folder / "SKILL.md"
    paths = {str(file), str(file.resolve())}
    return next((r for r in reversed(rules) if r.get("name") == name or r.get("path") in paths), None)


def availability(platform, config, entries):
    if config is None:
        return {"state": "unknown", "options": []}
    states = set()
    options = ["on", "off"] if platform in ("Codex", "豆包") else ["on", "manual", "off"]
    for folder, (name, manual_only, user_allowed) in entries.items():
        if platform == "豆包":
            state = "off" if str(folder) in doubao_paths(config.data) else "on"
        elif platform == "Codex":
            rule = codex_match(config.data.get("skills", {}).get("config", []), name, folder)
            state = "off" if rule and not rule.get("enabled", True) else "on"
        else:
            value = config.data.get("skillOverrides", {}).get(name, "on")
            if not isinstance(value, str) or value not in ("on", "off", MANUAL, "name-only"):
                return {"state": "unknown", "options": []}
            state = "manual" if value == MANUAL else value
            if manual_only:
                options = [s for s in options if s != "on"]
                if state != "off":
                    state = "manual"
            if not user_allowed:
                options = [s for s in options if s != "manual"]
                if state == "manual":
                    state = "off"
        states.add(state)
    return {"state": states.pop() if len(states) == 1 else "mixed",
            "options": options, "revision": config.revision}


def updated_config(platform, config, entries, state):
    if platform == "豆包":
        check_doubao_lock(config.path)
        return update_doubao(config, entries, state)
    if platform == "Codex":
        if "skills" not in config.data:
            config.data["skills"] = tomlkit.table()
        skills = config.data["skills"]
        if "config" not in skills:
            skills["config"] = tomlkit.aot()
        rules = skills["config"]
        for folder, (name, _, _) in entries.items():
            rule = codex_match(rules, name, folder)
            if rule is not None and "path" in rule:
                rule["enabled"] = state == "on"
            else:
                rules.append({"path": str(folder / "SKILL.md"), "enabled": state == "on"})
        return tomlkit.dumps(config.data).encode()

    overrides = config.data.setdefault("skillOverrides", {})
    for name, _, _ in entries.values():
        if state == "on":
            overrides.pop(name, None)
        else:
            overrides[name] = MANUAL if state == "manual" else "off"
    return (json.dumps(config.data, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode()


def save_config(config: Config, content: bytes):
    path = config.path
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        staged = Path(tmp.name)
    try:
        staged.write_bytes(content)
        if config.original is not None:
            backup = Path.home() / ".ming-dashboard/skill-config-backups" / uuid4().hex / path.parent.name.lstrip(".")
            backup.mkdir(mode=0o700, parents=True)
            with os.fdopen(os.open(backup / path.name, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as out:
                out.write(config.original)
        if path.is_symlink() or (path.read_bytes() if path.exists() else None) != config.original:
            raise HTTPException(409, "配置已被其他程序修改，请刷新后重试")
        if path == Path.home() / CONFIGS["豆包"]:
            check_doubao_lock(path)
        staged.replace(path)
    finally:
        staged.unlink(missing_ok=True)
