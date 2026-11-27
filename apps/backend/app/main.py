from contextlib import asynccontextmanager
from datetime import datetime
from uuid import uuid4
from pathlib import Path
import asyncio
import json
import os
import platform
import subprocess
import sys
import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from typing import Literal
from pydantic import BaseModel, AliasChoices, Field
from sqlalchemy import create_engine, text
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.image.router import router as image_router
from app.image.storage import start_cleanup_loop


class Settings(BaseSettings):
    app_name: str = "ming-dashboard"
    database_url: str = Field("mysql+pymysql://ming:ming@127.0.0.1:3306/ming_dashboard", validation_alias=AliasChoices("DATABASE_URL", "MING_DATABASE_URL"))
    deepseek_api_key: str = Field("", validation_alias=AliasChoices("DEEPSEEK_API_KEY", "MING_DEEPSEEK_API_KEY"))
    deepseek_api_base_url: str = Field("https://api.deepseek.com", validation_alias=AliasChoices("DEEPSEEK_API_BASE_URL", "MING_DEEPSEEK_API_BASE_URL"))
    deepseek_model: str = Field("deepseek-chat", validation_alias=AliasChoices("DEEPSEEK_MODEL", "MING_DEEPSEEK_MODEL"))
    model_config = SettingsConfigDict(env_file=("../../.env", ".env"), env_prefix="MING_", extra="ignore")
settings = Settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    start_cleanup_loop()
    yield
    tasks = list(running_agent_tasks.values())
    for task in tasks: task.cancel()
    if tasks: await asyncio.gather(*tasks, return_exceptions=True)


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    # DSH 桌面端使用 dsh-app 协议，Obsidian 桌面端使用 app://obsidian.md；另兼容 null / file、IPv6 回环与本机端口
    allow_origins=["null", "file://", "tauri://localhost"],
    allow_origin_regex=r"^(dsh-app://.*|app://obsidian\.md|https?://(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?)$",
    allow_methods=["*"],
    allow_headers=["*"],
    allow_private_network=True,
)
app.include_router(image_router)
engine = create_engine(settings.database_url, pool_pre_ping=True)
@app.get("/api/health")
def health() -> dict[str, str]: return {"status":"ok","service":settings.app_name}
@app.get("/api/version")
def version() -> dict[str, str]: return {"version":"0.1.0","model_provider":"deepseek"}

@app.get("/api/health/database")
def database_health() -> dict[str, str]:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "ok"}
    except Exception as exc:
        return {"status": "error", "message": str(exc)[:200]}

@app.get("/api/config/public")
def public_config() -> dict[str, str | bool]:
    return {"appName": settings.app_name, "modelProvider": "deepseek", "databaseConfigured": bool(settings.database_url)}

def read_stored_setting(name: str) -> str:
    try:
        with engine.connect() as connection:
            value = connection.execute(text("SELECT value_json FROM settings WHERE `key`=:key"), {"key": name}).scalar_one_or_none()
        return json.loads(value) if value else ""
    except Exception:
        return ""

def deepseek_api_key() -> str:
    return read_stored_setting("deepseek_api_key") or settings.deepseek_api_key

def mask_secret(value: str) -> str:
    if not value: return ""
    return f"{value[:5]}…{value[-4:]}" if len(value) > 12 else "已配置"

class DeepSeekSettingsInput(BaseModel):
    api_key: str = ""

@app.get("/api/settings/deepseek")
def get_deepseek_settings() -> dict[str, str | bool]:
    key = deepseek_api_key()
    return {"configured": bool(key), "preview": mask_secret(key)}

@app.put("/api/settings/deepseek")
def save_deepseek_settings(payload: DeepSeekSettingsInput) -> dict[str, str | bool]:
    api_key = payload.api_key.strip()
    if not api_key: raise HTTPException(400, "API key is required")
    now = datetime.utcnow(); value = json.dumps(api_key)
    with engine.begin() as connection:
        connection.execute(text("INSERT INTO settings (`key`,value_json,updated_at) VALUES (:key,:value,:now) ON DUPLICATE KEY UPDATE value_json=:value, updated_at=:now"), {"key": "deepseek_api_key", "value": value, "now": now})
    return {"configured": True, "preview": mask_secret(api_key)}

class TodoInput(BaseModel):
    title: str
    priority: int = 0
    start_at: datetime | None = None
    end_at: datetime | None = None

class TodoCreate(TodoInput):
    after_id: str | None = None

class TodoUpdate(TodoInput):
    status: str = "open"

class EventInput(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    start_at: datetime
    end_at: datetime
    all_day: bool = False
    place: str = Field("", max_length=500)
    note: str = ""
    repeat_rule: Literal["不重复", "每天", "每周", "每月"] = "不重复"
    remind: str = Field("开始前 15 分钟", max_length=64)
    category: Literal["work", "personal", "agent"] = "work"
    color: Literal["blue", "green", "yellow", "red", "purple"] = "blue"

class RootInput(BaseModel):
    path: str

class AgentContextMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str

class AgentTaskInput(BaseModel):
    prompt: str
    file_paths: list[str] = []
    model: str | None = None
    history: list[AgentContextMessage] = []

class AgentWriteInput(BaseModel):
    path: str
    content: str
    overwrite: bool = False
    task_id: str | None = None

TEXT_EXTENSIONS = {".md", ".txt", ".json", ".csv", ".html", ".htm", ".py", ".ts", ".tsx", ".js", ".yaml", ".yml"}
CONTEXT_SKIP_DIRS = {".git", ".idea", ".vscode", "node_modules", "__pycache__", ".venv", "venv", "dist", "build", ".next", "target"}
CONTEXT_MAX_FILES = 60
CONTEXT_MAX_CHARS = 120_000
CONTEXT_MAX_FILE_CHARS = 20_000
CONTEXT_MAX_SCAN = 2_000
CODE_EXTENSIONS = {".txt", ".json", ".csv", ".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".css", ".sh", ".zsh", ".yaml", ".yml", ".xml", ".toml", ".sql", ".java", ".go", ".rs", ".c", ".h", ".cpp"}
PREVIEW_EXTENSIONS = {".md", ".markdown", ".html", ".htm"} | CODE_EXTENSIONS
MAX_PREVIEW_BYTES = 2 * 1024 * 1024

@app.get("/api/todos")
def list_todos(status: str | None = None) -> list[dict]:
    with engine.connect() as connection:
        query = "SELECT id,title,status,priority,start_at,end_at,sort_order FROM todos WHERE deleted_at IS NULL"
        params = {}
        if status:
            query += " AND status=:status"; params["status"] = status
        query += " ORDER BY sort_order, created_at"
        rows = connection.execute(text(query), params).mappings()
        return [dict(row) for row in rows]

@app.post("/api/todos", status_code=201)
def create_todo(payload: TodoCreate) -> dict:
    item_id = str(uuid4()); now = datetime.utcnow()
    with engine.begin() as connection:
        after_order = None
        if payload.after_id:
            after_order = connection.execute(text("SELECT sort_order FROM todos WHERE id=:id AND deleted_at IS NULL"), {"id": payload.after_id}).scalar_one_or_none()
        if after_order is not None:
            sort_order = after_order + 1
            connection.execute(text("UPDATE todos SET sort_order=sort_order+1, updated_at=:now WHERE sort_order>=:sort_order AND deleted_at IS NULL"), {"sort_order": sort_order, "now": now})
        else:
            max_order = connection.execute(text("SELECT COALESCE(MAX(sort_order),0) FROM todos WHERE deleted_at IS NULL")).scalar_one()
            sort_order = max_order + 1
        connection.execute(text("INSERT INTO todos (id,title,status,priority,start_at,end_at,sort_order,created_at,updated_at) VALUES (:id,:title,'open',:priority,:start_at,:end_at,:sort_order,:now,:now)"), {"id": item_id, "title": payload.title, "priority": payload.priority, "start_at": payload.start_at, "end_at": payload.end_at, "sort_order": sort_order, "now": now})
    return {"id": item_id, "title": payload.title, "status": "open", "priority": payload.priority, "start_at": payload.start_at, "end_at": payload.end_at, "sort_order": sort_order}

@app.post("/api/todos/{todo_id}/complete")
def complete_todo(todo_id: str) -> dict[str, str]:
    with engine.begin() as connection:
        result = connection.execute(text("UPDATE todos SET status='completed', updated_at=:now WHERE id=:id AND deleted_at IS NULL"), {"id": todo_id, "now": datetime.utcnow()})
    if result.rowcount == 0: raise HTTPException(404, "Todo not found")
    return {"id": todo_id, "status": "completed"}

@app.put("/api/todos/{todo_id}")
def update_todo(todo_id: str, payload: TodoUpdate) -> dict:
    with engine.begin() as connection:
        result = connection.execute(text("UPDATE todos SET title=:title,status=:status,priority=:priority,start_at=:start_at,end_at=:end_at,updated_at=:now WHERE id=:id AND deleted_at IS NULL"), {"id": todo_id, "title": payload.title, "status": payload.status, "priority": payload.priority, "start_at": payload.start_at, "end_at": payload.end_at, "now": datetime.utcnow()})
    if result.rowcount == 0: raise HTTPException(404, "Todo not found")
    return {"id": todo_id, **payload.model_dump()}

@app.post("/api/todos/{todo_id}/restore")
def restore_todo(todo_id: str) -> dict[str, str]:
    with engine.begin() as connection:
        result = connection.execute(text("UPDATE todos SET deleted_at=NULL, updated_at=:now WHERE id=:id"), {"id": todo_id, "now": datetime.utcnow()})
    if result.rowcount == 0: raise HTTPException(404, "Todo not found")
    return {"id": todo_id, "status": "restored"}

@app.delete("/api/todos/{todo_id}")
def delete_todo(todo_id: str) -> dict[str, str]:
    with engine.begin() as connection:
        result = connection.execute(text("UPDATE todos SET deleted_at=:now, updated_at=:now WHERE id=:id AND deleted_at IS NULL"), {"id": todo_id, "now": datetime.utcnow()})
    if result.rowcount == 0: raise HTTPException(404, "Todo not found")
    return {"id": todo_id, "status": "deleted"}

EVENT_SELECT = "SELECT id,title,start_at,end_at,all_day,location AS place,note,recurrence_rule AS repeat_rule,reminder AS remind,category,color FROM calendar_events"

@app.get("/api/calendar/events")
def list_events() -> list[dict]:
    with engine.connect() as connection:
        rows = connection.execute(text(EVENT_SELECT + " WHERE deleted_at IS NULL ORDER BY start_at")).mappings()
        return [dict(row) for row in rows]

@app.post("/api/calendar/events", status_code=201)
def create_event(payload: EventInput) -> dict:
    if payload.end_at <= payload.start_at: raise HTTPException(400, "end_at must be after start_at")
    item_id = str(uuid4()); now = datetime.utcnow()
    values = {"id": item_id, **payload.model_dump(), "created_at": now, "updated_at": now}
    with engine.begin() as connection:
        connection.execute(text("INSERT INTO calendar_events (id,title,start_at,end_at,all_day,location,note,recurrence_rule,reminder,category,color,created_at,updated_at) VALUES (:id,:title,:start_at,:end_at,:all_day,:place,:note,:repeat_rule,:remind,:category,:color,:created_at,:updated_at)"), values)
    return values

@app.put("/api/calendar/events/{event_id}")
def update_event(event_id: str, payload: EventInput) -> dict:
    if payload.end_at <= payload.start_at: raise HTTPException(400, "end_at must be after start_at")
    now = datetime.utcnow()
    with engine.begin() as connection:
        result = connection.execute(text("UPDATE calendar_events SET title=:title,start_at=:start_at,end_at=:end_at,all_day=:all_day,location=:place,note=:note,recurrence_rule=:repeat_rule,reminder=:remind,category=:category,color=:color,updated_at=:updated_at WHERE id=:id AND deleted_at IS NULL"), {"id": event_id, **payload.model_dump(), "updated_at": now})
    if result.rowcount == 0: raise HTTPException(404, "Event not found")
    return {"id": event_id, **payload.model_dump()}

@app.delete("/api/calendar/events/{event_id}")
def delete_event(event_id: str) -> dict[str, str]:
    with engine.begin() as connection:
        result = connection.execute(text("UPDATE calendar_events SET deleted_at=:now,updated_at=:now WHERE id=:id AND deleted_at IS NULL"), {"id": event_id, "now": datetime.utcnow()})
    if result.rowcount == 0: raise HTTPException(404, "Event not found")
    return {"id": event_id, "status": "deleted"}

@app.get("/api/dashboard/summary")
def dashboard_summary() -> dict:
    with engine.connect() as connection:
        todo_count = connection.execute(text("SELECT COUNT(*) FROM todos WHERE deleted_at IS NULL AND status <> 'completed'" )).scalar_one()
        event_count = connection.execute(text("SELECT COUNT(*) FROM calendar_events WHERE deleted_at IS NULL AND start_at >= CURRENT_DATE AND start_at < CURRENT_DATE + INTERVAL 1 DAY")).scalar_one()
    return {"pendingTodos": todo_count, "todayEvents": event_count}

@app.get("/api/files/directories")
def browse_directories(path: str | None = None) -> dict:
    base = Path(path).expanduser() if path else Path.home()
    try: root = base.resolve()
    except OSError: raise HTTPException(400, "目录不可访问")
    if not root.is_dir(): raise HTTPException(400, "目录不存在或不可访问")
    try: children = sorted(root.iterdir(), key=lambda item: item.name.lower())
    except PermissionError: raise HTTPException(403, "没有访问该目录的权限")
    directories = []
    for child in children:
        if child.name.startswith("."): continue
        try:
            if child.is_dir(): directories.append({"name": child.name, "path": str(child)})
        except OSError: continue
    home = Path.home()
    shortcuts = [{"name": label, "path": str(home / name)} for label, name in (("主目录", ""), ("桌面", "Desktop"), ("文档", "Documents"), ("下载", "Downloads")) if (home / name).is_dir()]
    return {"path": str(root), "parent": str(root.parent) if root.parent != root else None, "directories": directories, "shortcuts": shortcuts}

@app.post("/api/files/choose-directory")
def choose_directory() -> dict:
    system = platform.system()
    try:
        if system == "Darwin":
            result = subprocess.run(["osascript", "-e", 'POSIX path of (choose folder with prompt "选择分组目录")'], capture_output=True, text=True, timeout=180)
        elif system == "Windows":
            script = "Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.FolderBrowserDialog; if($d.ShowDialog() -eq 'OK'){ $d.SelectedPath }"
            result = subprocess.run(["powershell", "-NoProfile", "-Command", script], capture_output=True, text=True, timeout=180)
        else:
            result = subprocess.run(["zenity", "--file-selection", "--directory", "--title=选择分组目录"], capture_output=True, text=True, timeout=180)
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "等待目录选择超时")
    except OSError:
        raise HTTPException(500, "无法打开系统目录选择对话框")
    if result.returncode != 0 or not result.stdout.strip():
        return {"path": None, "cancelled": True}
    root = Path(result.stdout.strip()).expanduser().resolve()
    if not root.is_dir(): raise HTTPException(400, "选择结果不是有效目录")
    return {"path": str(root), "cancelled": False}

@app.post("/api/files/choose-files")
def choose_files() -> dict:
    system = platform.system()
    try:
        if system == "Darwin":
            script = [
                "set theFiles to choose file with prompt \"选择文件\" with multiple selections allowed",
                "set out to \"\"",
                "repeat with f in theFiles",
                "set out to out & POSIX path of f & linefeed",
                "end repeat",
                "return out",
            ]
            args = ["osascript"]
            for line in script: args.extend(["-e", line])
            result = subprocess.run(args, capture_output=True, text=True, timeout=180)
            raw_paths = result.stdout.splitlines()
        elif system == "Windows":
            script = "Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.OpenFileDialog; $d.Multiselect=$true; if($d.ShowDialog() -eq 'OK'){ $d.FileNames | ForEach-Object { $_ } }"
            result = subprocess.run(["powershell", "-NoProfile", "-Command", script], capture_output=True, text=True, timeout=180)
            raw_paths = result.stdout.splitlines()
        else:
            result = subprocess.run(["zenity", "--file-selection", "--multiple", "--title=选择文件"], capture_output=True, text=True, timeout=180)
            raw_paths = result.stdout.strip().split("|") if result.stdout.strip() else []
    except subprocess.TimeoutExpired:
        raise HTTPException(504, "等待文件选择超时")
    except OSError:
        raise HTTPException(500, "无法打开系统文件选择对话框")
    if result.returncode != 0:
        return {"paths": [], "cancelled": True}
    paths = []
    for raw in raw_paths:
        candidate = Path(raw.strip()).expanduser()
        if candidate.is_file(): paths.append(str(candidate))
    return {"paths": paths, "cancelled": not paths}

@app.get("/api/files/roots")
def list_roots() -> list[dict]:
    with engine.connect() as connection:
        return [dict(row) for row in connection.execute(text("SELECT id,path,created_at FROM file_roots ORDER BY created_at")).mappings()]

@app.post("/api/files/roots", status_code=201)
def add_root(payload: RootInput) -> dict:
    root = Path(payload.path).expanduser().resolve()
    if not root.is_dir(): raise HTTPException(400, "Directory does not exist")
    item_id = str(uuid4()); now = datetime.utcnow()
    with engine.begin() as connection:
        existing = connection.execute(text("SELECT id FROM file_roots WHERE path=:path"), {"path": str(root)}).scalar_one_or_none()
        if existing: raise HTTPException(409, "Directory already authorized")
        connection.execute(text("INSERT INTO file_roots (id,path,created_at) VALUES (:id,:path,:now)"), {"id": item_id, "path": str(root), "now": now})
    return {"id": item_id, "path": str(root)}

@app.delete("/api/files/roots/{root_id}")
def delete_root(root_id: str) -> dict[str, str]:
    with engine.begin() as connection:
        connection.execute(text("DELETE FROM files WHERE root_id=:id"), {"id": root_id})
        result = connection.execute(text("DELETE FROM file_roots WHERE id=:id"), {"id": root_id})
    if result.rowcount == 0: raise HTTPException(404, "Root not found")
    return {"id": root_id, "status": "deleted"}

@app.post("/api/files/index")
def index_files() -> dict[str, int | str]:
    scanned = 0; indexed = 0
    with engine.begin() as connection:
        roots = connection.execute(text("SELECT id,path FROM file_roots")).mappings().all()
        for root_row in roots:
            root = Path(root_row["path"])
            if not root.exists(): continue
            for path in root.rglob("*"):
                if not path.is_file() or any(part.startswith(".") or part in {"node_modules", "__pycache__"} for part in path.relative_to(root).parts): continue
                scanned += 1; stat = path.stat(); relative = str(path.relative_to(root)); ext = path.suffix.lower().lstrip("."); content_hash = f"{stat.st_size}:{stat.st_mtime_ns}"
                existing = connection.execute(text("SELECT id,content_hash FROM files WHERE root_id=:root_id AND relative_path=:relative"), {"root_id": root_row["id"], "relative": relative}).mappings().first()
                values = {"root_id": root_row["id"], "relative": relative, "name": path.name, "extension": ext, "size": stat.st_size, "modified_at": datetime.fromtimestamp(stat.st_mtime), "content_hash": content_hash, "now": datetime.utcnow()}
                if existing: connection.execute(text("UPDATE files SET file_name=:name,extension=:extension,size=:size,modified_at=:modified_at,content_hash=:content_hash,indexed_at=:now,index_status='ready' WHERE id=:id"), {**values, "id": existing["id"]})
                else: connection.execute(text("INSERT INTO files (id,root_id,relative_path,file_name,extension,size,modified_at,content_hash,index_status,indexed_at) VALUES (:id,:root_id,:relative,:name,:extension,:size,:modified_at,:content_hash,'ready',:now)"), {**values, "id": str(uuid4())})
                indexed += 1
    return {"status": "completed", "scanned": scanned, "indexed": indexed}

@app.get("/api/files/search")
def search_files(q: str = "", limit: int = 20) -> list[dict]:
    with engine.connect() as connection:
        rows = connection.execute(text("SELECT f.id,r.path,f.relative_path,f.file_name,f.extension,f.modified_at FROM files f JOIN file_roots r ON r.id=f.root_id WHERE f.index_status='ready' ORDER BY f.modified_at DESC")).mappings().all()
    keyword = q.strip().lower()
    results = []
    for row in rows:
        result = dict(row)
        path = Path(result.pop("path")) / result["relative_path"]
        result["path"] = str(path); result["snippet"] = ""
        if keyword:
            name_hit = keyword in result["file_name"].lower()
            path_hit = keyword in result["relative_path"].lower()
            content = ""
            if path.suffix.lower() in TEXT_EXTENSIONS:
                try: content = path.read_text(encoding="utf-8", errors="ignore")
                except OSError: content = ""
            match_at = content.lower().find(keyword)
            if not (name_hit or path_hit or match_at >= 0): continue
            if match_at >= 0:
                start = max(0, match_at - 60)
                snippet = content[start:start + 200].replace("\n", " ").strip()
                result["snippet"] = ("…" if start > 0 else "") + snippet
        results.append(result)
        if len(results) >= limit: break
    return results

@app.delete("/api/files/{file_id}")
def delete_file(file_id: str) -> dict[str, str]:
    with engine.begin() as connection:
        row = connection.execute(text("SELECT f.id,f.relative_path,r.path AS root_path FROM files f JOIN file_roots r ON r.id=f.root_id WHERE f.id=:id"), {"id": file_id}).mappings().first()
        if not row: raise HTTPException(404, "File not found")
        root = Path(row["root_path"]).resolve()
        path = (root / row["relative_path"]).resolve()
        if root not in path.parents: raise HTTPException(400, "File is outside the authorized directory")
        if path.is_dir(): raise HTTPException(400, "Not a file")
        if path.exists():
            try: path.unlink()
            except OSError as exc: raise HTTPException(500, f"Failed to delete file: {exc}"[:200])
        connection.execute(text("DELETE FROM files WHERE id=:id"), {"id": file_id})
    return {"id": file_id, "status": "deleted"}

@app.post("/api/files/{file_id}/open")
def open_file(file_id: str) -> dict[str, str]:
    with engine.connect() as connection:
        row = connection.execute(text("SELECT f.id,f.relative_path,r.path AS root_path FROM files f JOIN file_roots r ON r.id=f.root_id WHERE f.id=:id"), {"id": file_id}).mappings().first()
    if not row: raise HTTPException(404, "File not found")
    root = Path(row["root_path"]).resolve()
    path = (root / row["relative_path"]).resolve()
    if root not in path.parents or not path.is_file(): raise HTTPException(404, "File not found")
    command = ["open", str(path)] if sys.platform == "darwin" else ["xdg-open", str(path)]
    try: subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError as exc: raise HTTPException(500, f"Failed to open file: {exc}"[:200])
    return {"id": file_id, "status": "opened"}

@app.get("/api/files/{file_id}/content")
def file_content(file_id: str) -> dict:
    with engine.connect() as connection:
        row = connection.execute(text("SELECT f.id,f.relative_path,f.file_name,r.path AS root_path FROM files f JOIN file_roots r ON r.id=f.root_id WHERE f.id=:id"), {"id": file_id}).mappings().first()
    if not row: raise HTTPException(404, "File not found")
    root = Path(row["root_path"]).resolve()
    path = (root / row["relative_path"]).resolve()
    if root not in path.parents or not path.is_file(): raise HTTPException(404, "File not found")
    extension = path.suffix.lower()
    if extension not in PREVIEW_EXTENSIONS: raise HTTPException(415, "Preview is not supported for this file type")
    if path.stat().st_size > MAX_PREVIEW_BYTES: raise HTTPException(413, "File is too large to preview")
    try: content = path.read_text(encoding="utf-8", errors="replace")
    except OSError: raise HTTPException(500, "Failed to read file")
    return {"id": row["id"], "name": row["file_name"], "path": str(path), "extension": extension.lstrip("."), "content": content}

AGENT_TASK_SELECT = "SELECT id,prompt,status,model,output,error_message,input_files_json,output_files_json,created_at,updated_at FROM agent_tasks"
running_agent_tasks: dict[str, asyncio.Task] = {}

def parse_file_list(value: str | None) -> list[str]:
    if not value: return []
    try:
        files = json.loads(value)
        return files if isinstance(files, list) else []
    except (TypeError, ValueError): return []

def agent_task_dict(row) -> dict:
    task = dict(row)
    task["input_files"] = parse_file_list(task.pop("input_files_json", None))
    task["output_files"] = parse_file_list(task.pop("output_files_json", None))
    return task

async def execute_agent_task(task_id: str, messages: list[dict], model: str, api_key: str):
    try:
        with engine.begin() as connection:
            started = connection.execute(text("UPDATE agent_tasks SET status='running',updated_at=:now WHERE id=:id AND status='queued'"), {"id": task_id, "now": datetime.utcnow()})
        if started.rowcount == 0: return
        try:
            if not api_key: raise RuntimeError("DEEPSEEK_API_KEY is not configured")
            async with httpx.AsyncClient(timeout=120) as client:
                response = await client.post(settings.deepseek_api_base_url.rstrip("/") + "/chat/completions", headers={"Authorization": f"Bearer {api_key}"}, json={"model": model, "messages": messages})
                response.raise_for_status()
            status, output, error = "succeeded", response.json()["choices"][0]["message"]["content"], ""
        except asyncio.CancelledError:
            with engine.begin() as connection:
                connection.execute(text("UPDATE agent_tasks SET status='cancelled',updated_at=:now WHERE id=:id AND status IN ('queued','running')"), {"id": task_id, "now": datetime.utcnow()})
            return
        except Exception as exc:
            status, output, error = "failed", "", str(exc)[:500]
        with engine.begin() as connection:
            connection.execute(text("UPDATE agent_tasks SET status=:status,output=:output,error_message=:error,updated_at=:now WHERE id=:id AND status='running'"), {"id": task_id, "status": status, "output": output, "error": error, "now": datetime.utcnow()})
    finally:
        running_agent_tasks.pop(task_id, None)

def collect_directory_context(root: Path) -> str:
    blocks: list[str] = []; total = 0; scanned = 0
    for current, dirs, files in os.walk(root):
        dirs[:] = sorted(item for item in dirs if not item.startswith(".") and item not in CONTEXT_SKIP_DIRS)
        for name in sorted(files):
            if len(blocks) >= CONTEXT_MAX_FILES or total >= CONTEXT_MAX_CHARS or scanned >= CONTEXT_MAX_SCAN: return "".join(blocks)
            scanned += 1
            path = Path(current) / name
            if path.suffix.lower() not in TEXT_EXTENSIONS: continue
            try: content = path.read_text(encoding="utf-8", errors="ignore")[:CONTEXT_MAX_FILE_CHARS]
            except OSError: continue
            block = f"\n\n--- {path.relative_to(root)} ---\n{content}"
            blocks.append(block); total += len(block)
    return "".join(blocks)

@app.post("/api/agent/tasks", status_code=201)
async def create_agent_task(payload: AgentTaskInput) -> dict:
    task_id = str(uuid4()); now = datetime.utcnow(); api_key = deepseek_api_key()
    model = payload.model or settings.deepseek_model
    task_text = payload.prompt
    for file_path in payload.file_paths:
        path = Path(file_path).expanduser().resolve()
        if path.is_dir():
            task_text += f"\n\n=== 目录：{path.name} ===\n" + collect_directory_context(path)
        elif path.is_file() and path.suffix.lower() in TEXT_EXTENSIONS:
            try: task_text += f"\n\n--- {path.name} ---\n{path.read_text(encoding='utf-8', errors='ignore')[:50000]}"
            except OSError: pass
    messages = [{"role": item.role, "content": item.content[-20000:]} for item in payload.history[-12:]]
    messages.append({"role": "user", "content": task_text})
    with engine.begin() as connection:
        connection.execute(text("INSERT INTO agent_tasks (id,prompt,status,model,input_files_json,output_files_json,created_at,updated_at) VALUES (:id,:prompt,'queued',:model,:input_files,'[]',:now,:now)"), {"id": task_id, "prompt": payload.prompt, "model": model, "input_files": json.dumps(payload.file_paths), "now": now})
    running_agent_tasks[task_id] = asyncio.create_task(execute_agent_task(task_id, messages, model, api_key))
    return {"id": task_id, "status": "queued", "output": "", "error": ""}

@app.get("/api/agent/tasks")
def list_agent_tasks() -> list[dict]:
    with engine.connect() as connection:
        rows = connection.execute(text(AGENT_TASK_SELECT + " ORDER BY created_at DESC LIMIT 50")).mappings().all()
    return [agent_task_dict(row) for row in rows]

@app.get("/api/agent/tasks/{task_id}")
def get_agent_task(task_id: str) -> dict:
    with engine.connect() as connection:
        row = connection.execute(text(AGENT_TASK_SELECT + " WHERE id=:id"), {"id": task_id}).mappings().first()
    if not row: raise HTTPException(404, "Task not found")
    return agent_task_dict(row)

@app.post("/api/agent/tasks/{task_id}/cancel")
async def cancel_agent_task(task_id: str) -> dict[str, str]:
    with engine.begin() as connection:
        result = connection.execute(text("UPDATE agent_tasks SET status='cancelled',updated_at=:now WHERE id=:id AND status IN ('queued','running')"), {"id": task_id, "now": datetime.utcnow()})
    if result.rowcount == 0: raise HTTPException(404, "Task not found or already finished")
    runner = running_agent_tasks.pop(task_id, None)
    if runner: runner.cancel()
    return {"id": task_id, "status": "cancelled"}

@app.post("/api/agent/write-preview")
def write_preview(payload: AgentWriteInput) -> dict:
    path = Path(payload.path).expanduser().resolve()
    return {"path": str(path), "exists": path.exists(), "bytes": len(payload.content.encode("utf-8")), "requiresConfirmation": path.exists() and not payload.overwrite}

@app.post("/api/agent/write-confirmed")
def write_confirmed(payload: AgentWriteInput) -> dict[str, str]:
    path = Path(payload.path).expanduser().resolve()
    if path.exists() and not payload.overwrite: raise HTTPException(409, "File exists; explicit overwrite confirmation required")
    path.parent.mkdir(parents=True, exist_ok=True); path.write_text(payload.content, encoding="utf-8")
    if payload.task_id:
        with engine.begin() as connection:
            value = connection.execute(text("SELECT output_files_json FROM agent_tasks WHERE id=:id"), {"id": payload.task_id}).scalar_one_or_none()
            files = parse_file_list(value)
            if str(path) not in files: files.append(str(path))
            connection.execute(text("UPDATE agent_tasks SET output_files_json=:files WHERE id=:id"), {"id": payload.task_id, "files": json.dumps(files)})
    return {"path": str(path), "status": "written"}
