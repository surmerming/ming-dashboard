# 故障排查

## 页面显示后端不可用

1. 确认后端已启动：`curl http://127.0.0.1:8765/api/health`。
2. 检查 `apps/frontend/public/runtime.json` 的 `apiBaseUrl`。
3. 检查宿主是否允许访问本地 HTTP 服务。

## 数据库连接失败

1. 执行 `pnpm db:up` 启动本地 MySQL。
2. 检查 `DATABASE_URL`、端口和账号密码。
3. 执行 `alembic -c apps/backend/alembic.ini upgrade head`。
4. 访问 `/api/health/database` 查看连接错误。

## Harness 没有发现插件

1. 执行 `pnpm build`。
2. 执行 `pnpm link:harness`。
3. 确认 `dsh-ming-dashboard` 是软链接，而不是普通目录。

## Obsidian 没有加载插件

1. 执行 `pnpm build`。
2. 执行 `pnpm link:obsidian`。
3. 在 Obsidian 设置中启用 `我的工作台`。
4. 检查目标目录下是否存在 `manifest.json`、`main.js` 和 `styles.css`。

## Agent 返回未配置 API Key

设置 `DEEPSEEK_API_KEY`，然后重新启动后端。密钥不会写入前端构建产物。

## 目录不再需要索引

调用 `DELETE /api/files/roots/{id}` 移除授权目录。该操作不会删除磁盘上的原始文件。
