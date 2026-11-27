# Backend

```bash
uv sync
uv run alembic -c alembic.ini upgrade head
uv run uvicorn app.main:app --reload --port 8765
```

通过 `DATABASE_URL` 配置本地或远程 MySQL。
