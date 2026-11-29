from datetime import datetime
from pathlib import Path
import re

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()

# 匹配文件开头的 --- ... --- frontmatter 块
FRONTMATTER_RE = re.compile(r"\A---\s*\n(.*?)\n---\s*\n?", re.DOTALL)
# 文件名里不允许出现的字符（含路径分隔符与空白），统一替换为 -
INVALID_FN = re.compile(r"[\\/:*?\"<>|\s]+")


class NotePayload(BaseModel):
    id: str
    content: str
    done: bool = False
    created: str
    updated: str


class SaveRequest(BaseModel):
    dir: str
    filename: str | None = None
    note: NotePayload


class MigrateRequest(BaseModel):
    dir: str
    notes: list[NotePayload]


class DirRequest(BaseModel):
    dir: str


def _resolve_root(dir_path: str) -> Path:
    """把前端传来的空间根目录解析成绝对路径，并校验存在性。"""
    if not dir_path:
        raise HTTPException(400, "dir is required")
    root = Path(dir_path).expanduser().resolve()
    if not root.exists():
        raise HTTPException(404, "Directory does not exist")
    if not root.is_dir():
        raise HTTPException(400, "Path is not a directory")
    return root


def _resolve_dir(dir_path: str) -> Path:
    """在所选空间根目录下创建/使用 QuickNote 子目录，所有笔记统一落在这里。

    若所选目录本身就叫 QuickNote，则直接使用，不再嵌套一层。
    """
    root = _resolve_root(dir_path)
    if root.name.lower() != "quicknote":
        root = root / "QuickNote"
    root.mkdir(parents=True, exist_ok=True)
    return root


def _safe_child(root: Path, filename: str) -> Path:
    """校验 filename 不会逃逸出所选空间目录（防路径穿越）。"""
    if not filename or "/" in filename or "\\" in filename or filename in (".", ".."):
        raise HTTPException(400, "Invalid filename")
    child = (root / filename).resolve()
    if child != root and root not in child.parents:
        raise HTTPException(400, "Path is outside the selected space")
    return child


def parse_note(text: str) -> tuple[dict, str]:
    """解析 frontmatter，返回 (元数据 dict, 正文)。无 frontmatter 时元数据为空。"""
    meta: dict = {}
    body = text
    m = FRONTMATTER_RE.match(text)
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                key, value = line.split(":", 1)
                meta[key.strip()] = value.strip()
        body = text[m.end():]
    return meta, body


def _slug(content: str) -> str:
    """用正文第一行生成可读文件名片段（去掉 markdown 标题符，清理非法字符）。"""
    first = next((ln.strip() for ln in content.splitlines() if ln.strip()), "")
    first = re.sub(r"^#+\s*", "", first)
    slug = INVALID_FN.sub("-", first).strip("-")[:24]
    return slug or "note"


def _stamp(created: str) -> str:
    """从 created 时间串里提取数字（2026-11-29 14:32 → 202611291432），用于文件名保证唯一。"""
    digits = re.sub(r"\D", "", created)
    return digits[:14] or datetime.now().strftime("%Y%m%d%H%M%S")


def make_filename(root: Path, note: NotePayload, exclude: str | None = None) -> str:
    """生成 {slug}-{stamp}.md，重名时追加 -2/-3；exclude 表示当前旧文件名可被覆盖。"""
    base = f"{_slug(note.content)}-{_stamp(note.created)}"
    candidate = f"{base}.md"
    i = 2
    while (root / candidate).exists() and candidate != exclude:
        candidate = f"{base}-{i}.md"
        i += 1
    return candidate


def serialize_note(note: NotePayload) -> str:
    """把笔记序列化成带 frontmatter 的 markdown 文本。"""
    frontmatter = [
        "---",
        f"id: {note.id}",
        f"done: {'true' if note.done else 'false'}",
        f"created: {note.created}",
        f"updated: {note.updated}",
        "---",
        "",
    ]
    body = note.content if note.content.endswith("\n") else note.content + "\n"
    return "\n".join(frontmatter) + body


def read_note_file(path: Path) -> dict:
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return {}
    meta, body = parse_note(text)
    return {
        "filename": path.name,
        "id": meta.get("id", path.stem),
        "content": body,
        "done": str(meta.get("done", "")).lower() in ("true", "1", "yes"),
        "created": meta.get("created", ""),
        "updated": meta.get("updated", ""),
    }


@router.get("/api/notes/list")
def list_notes(dir: str) -> dict:
    space_root = _resolve_root(dir)
    root = _resolve_dir(dir)
    notes = []
    paths = [p for p in root.glob("*.md") if p.is_file()]
    paths.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    for path in paths:
        note = read_note_file(path)
        if note:
            notes.append(note)
    # 改造前直接散落在空间根目录的旧笔记（glob('*.md') 非递归，不含 QuickNote 子目录）
    legacy = [p for p in space_root.glob("*.md") if p.is_file()]
    return {"dir": str(root), "notes": notes, "legacy_count": len(legacy)}


@router.post("/api/notes/save")
def save_note(req: SaveRequest) -> dict:
    root = _resolve_dir(req.dir)
    filename = make_filename(root, req.note, exclude=req.filename)
    target = _safe_child(root, filename)
    target.write_text(serialize_note(req.note), encoding="utf-8")
    # 首行变化导致文件名变化时，删除旧文件
    if req.filename and req.filename != filename:
        old = _safe_child(root, req.filename)
        if old.exists() and old.is_file():
            try:
                old.unlink()
            except OSError:
                pass
    return {"filename": filename, "dir": str(root)}


@router.delete("/api/notes/delete")
def delete_note(dir: str, filename: str) -> dict:
    root = _resolve_dir(dir)
    target = _safe_child(root, filename)
    if not target.exists() or not target.is_file():
        raise HTTPException(404, "Note not found")
    target.unlink()
    return {"status": "deleted", "filename": filename}


@router.post("/api/notes/migrate")
def migrate_notes(req: MigrateRequest) -> dict:
    root = _resolve_dir(req.dir)
    results = []
    for note in req.notes:
        filename = make_filename(root, note)
        target = _safe_child(root, filename)
        target.write_text(serialize_note(note), encoding="utf-8")
        results.append({"id": note.id, "filename": filename})
    return {"dir": str(root), "results": results, "count": len(results)}


@router.post("/api/notes/move-legacy")
def move_legacy_notes(req: DirRequest) -> dict:
    """把空间根目录下遗留的旧 .md 笔记移动到 QuickNote 子目录（重名自动避让）。"""
    space_root = _resolve_root(req.dir)
    root = _resolve_dir(req.dir)
    moved = 0
    for path in space_root.glob("*.md"):
        if not path.is_file():
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        meta, body = parse_note(text)
        note = NotePayload(
            id=meta.get("id", path.stem),
            content=body,
            done=str(meta.get("done", "")).lower() in ("true", "1", "yes"),
            created=meta.get("created", ""),
            updated=meta.get("updated", ""),
        )
        filename = make_filename(root, note)
        target = _safe_child(root, filename)
        path.rename(target)
        moved += 1
    return {"dir": str(root), "moved": moved}
