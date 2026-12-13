# 我的工作台（Ming Dashboard）

本地优先的个人工作台：统一管理日程、待办、文件搜索、办公 Agent、番茄钟和图片处理。前端为 React + TypeScript + Vite 的独立 Web 应用，可嵌入 DeepSeek Harness 或 Obsidian，也可直接以浏览器方式开发调试；后端为 FastAPI + MySQL。

## 功能

| 模块       | 已实现                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------ |
| 工作台首页 | 问候语、时钟（12/24 小时制）、今日概览、即将开始的日程、快速操作、首页待办                                   |
| 日历       | 月视图、日程增删改、全天事件、重复规则/提醒/地点/备注/分类/颜色字段、跳转到今天                              |
| 待办事项   | 按时间自动分类（进行中/即将到期/已完成/未完成）、优先级、起止时间、内联编辑、自动保存、软删除                |
| 文件搜索   | 目录授权、手动索引、文件名/路径/内容搜索、匹配片段、预览、打开位置、删除文件、交给 Agent                     |
| 办公 Agent | DeepSeek 流式对话、常用任务模板、附加文件/目录上下文、模型选择、对话历史与续聊、取消任务、结果自动保存与预览 |
| 番茄钟     | 15/25/45/60 分钟时长选择、专注任务名、计时与暂停、当日完成次数                                               |
| 图片处理   | 图片压缩、去水印（遮罩修复）、抠图、任务历史与下载、本地引擎按需安装                                         |
| 音频生成   | 内嵌 Qwen3-TTS，独立启动、暂停预设音色（8101）、声音设计（8102）和声音克隆（8103） |
| 羊毛情报   | AI 免费额度、限时活动与付费价格，支持服务和公司维度检索、榜单、详情及 CSV 导出                           |
| 设置       | DeepSeek API Key 本地保存（数据库存储，环境变量兜底）                                                        |

已知限制见文末。

## 技术栈

- 前端：React 19、TypeScript 5.9、Vite 8
- 后端：FastAPI、SQLAlchemy Core、MySQL、Alembic、Pydantic Settings
- 图片处理：Pillow、pillow-heif、NumPy；AI 能力按需安装 OpenCV / rembg / PyTorch
- 宿主：DeepSeek Harness 插件（内置本地静态服务 + iframe 嵌入）与 Obsidian 插件（ItemView + Electron 目录选择）
- 质量工具：ESLint 10（flat config）、Prettier 3、typescript-eslint

## 目录

```text
apps/frontend         React 前端（Web / Harness 客户端 / Obsidian 三种构建入口）
apps/backend          FastAPI 后端、Alembic 迁移、图片处理模块
adapters/deepseek-harness  Harness 适配器（静态服务、客户端脚本、软链目标）
adapters/obsidian     Obsidian 适配器（main.js、manifest）
infra                 MySQL Docker 配置
scripts               构建、软链接、环境检查脚本
docs                  故障排查、发布检查清单、页面原型
```

## 快速开始

前置：Node.js >= 20.19、pnpm 11、Python >= 3.11；数据库可选 Docker MySQL。

```bash
cp .env.example .env
pnpm install

# 启动本地 MySQL（也可改用已有数据库，修改 DATABASE_URL）
pnpm db:up

# 准备后端
cd apps/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
alembic -c alembic.ini upgrade head
cd ../..

# 启动服务
pnpm dev:backend   # http://127.0.0.1:8765
pnpm dev           # 前端开发服务器
```

「工具箱 → 音频生成」使用同一台 Mac 上 `~/AI/Qwen3-TTS` 目录中的三个 `.command` 脚本和原生 Gradio 页面，端口从脚本读取。切换页面不会停止模型。暂停会终止对应服务并中断当前生成，再次启动时重新加载模型。启动失败时可查看后端终端输出。

图片 AI 能力（抠图、AI 修复）体积较大，可在「图片处理」页顶部按需安装，或手动执行：

```bash
cd apps/backend
source .venv/bin/activate
pip install -e '.[image-ml]'
```

## 羊毛情报

在侧栏选择「资讯区 → 羊毛情报」。页面优先读取现有后端的 `/api/wool` 接口，后端不可用时使用随前端构建打包的快照。情报模块使用 JSON 数据，无需数据库迁移。

原始情报与公司映射位于 `apps/backend/app/wool/data`。更新原始数据后，在仓库根目录执行：

```bash
python3 apps/backend/app/wool/build_dataset.py
```

后端会读取更新后的数据。重新执行 `pnpm build` 可同步更新 Web、Harness 和 Obsidian 构建中的内置快照。

## 构建与宿主接入

```bash
pnpm build            # 前端 + Harness + Obsidian 构建
pnpm link:harness     # 软链到 MING_HARNESS_DIR/dsh-ming-dashboard
pnpm link:obsidian    # 软链到 MING_OBSIDIAN_PLUGINS_DIR/obs-ming-dashboard
```

- 构建产物位于 `adapters/deepseek-harness/build` 和 `adapters/obsidian/build`。
- 软链脚本只会替换软链接，遇到普通目录会拒绝操作；卸载使用 `pnpm unlink:harness` / `pnpm unlink:obsidian`。
- 单独构建：`pnpm build:harness`、`pnpm build:obsidian`。

## 配置

复制 `.env.example` 后按需修改：

| 变量                        | 说明                                     | 默认值                                                    |
| --------------------------- | ---------------------------------------- | --------------------------------------------------------- |
| `DATABASE_URL`              | MySQL 连接串                             | `mysql+pymysql://ming:ming@127.0.0.1:3306/ming_dashboard` |
| `DEEPSEEK_API_KEY`          | DeepSeek API Key（也可在页面设置中保存） | 空                                                        |
| `DEEPSEEK_API_BASE_URL`     | DeepSeek API 地址                        | `https://api.deepseek.com`                                |
| `DEEPSEEK_MODEL`            | 默认模型                                 | `deepseek-chat`                                           |
| `MING_AGENT_OUTPUT_DIR`     | Agent 回答默认保存目录（未选工作空间时） | `~/Documents/ming-agent`                                  |
| `MING_HARNESS_DIR`          | Harness 插件目录                         | 见 `.env.example`                                         |
| `MING_OBSIDIAN_PLUGINS_DIR` | Obsidian 插件目录                        | 见 `.env.example`                                         |
| `MING_OBSIDIAN_PLUGIN_ID`   | Obsidian 插件目录名                      | `obs-ming-dashboard`                                      |
| `MING_IMAGE_DATA_DIR`       | 图片任务与历史目录                       | `apps/backend/.data/image`                                |
| `MING_IMAGE_MODEL_DIR`      | AI 模型缓存目录                          | `apps/backend/.data/image/models`                         |
| `MING_IMAGE_MAX_UPLOAD_MB`  | 图片上传上限                             | `30`                                                      |
| `MING_IMAGE_MAX_PIXELS`     | 图片像素上限                             | `50000000`                                                |
| `MING_IMAGE_TTL_HOURS`      | 图片任务保留时长                         | `24`                                                      |
| `MING_IMAGE_LAMA_DEVICE`    | AI 修复运行设备                          | `cpu`                                                     |

插件标识：

- DeepSeek Harness：包名 `@local/dsh-ming-dashboard`，软链目录 `dsh-ming-dashboard`
- Obsidian：`obs-ming-dashboard`（显示名「我的工作台」）

后端地址解析顺序：`http(s)` 环境下优先读取 `apps/frontend/public/runtime.json` 的 `apiBaseUrl`，否则回退到 `http://127.0.0.1:8765`。

## 常用命令

| 命令                                       | 说明                           |
| ------------------------------------------ | ------------------------------ |
| `pnpm dev`                                 | 前端开发服务器                 |
| `pnpm dev:backend`                         | 启动后端（`--reload-dir app`） |
| `pnpm build`                               | 构建前端与两种宿主包           |
| `pnpm link:harness` / `pnpm link:obsidian` | 软链构建产物到宿主目录         |
| `pnpm db:up` / `pnpm db:down`              | 启停本地 MySQL                 |
| `pnpm db:migrate`                          | 执行数据库迁移                 |
| `pnpm doctor`                              | 检查前后端与宿主目录是否存在   |
| `pnpm lint` / `pnpm lint:fix`              | ESLint 检查 / 自动修复         |
| `pnpm format` / `pnpm format:check`        | Prettier 格式化 / 校验         |
| `pnpm typecheck`                           | TypeScript 类型检查            |

## 代码质量

- 代码风格由 [.prettierrc.json](.prettierrc.json) 定义，规则由 [eslint.config.js](eslint.config.js) 定义。
- [.vscode/settings.json](.vscode/settings.json) 已开启保存时自动格式化与 ESLint 修复，推荐安装 Prettier、ESLint 扩展（见 `.vscode/extensions.json`）。
- TypeScript 固定在 5.9.x：当前 typescript-eslint 尚不支持 TypeScript 7。

## API 概览

| 前缀                                                                        | 说明                                                       |
| --------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `/api/health`、`/api/version`、`/api/health/database`、`/api/config/public` | 健康检查与公开配置                                         |
| `/api/settings/deepseek`                                                    | 读取/保存 DeepSeek API Key（返回脱敏预览）                 |
| `/api/todos`                                                                | 待办增删改查、完成、恢复（软删除）                         |
| `/api/calendar/events`                                                      | 日程增删改查                                               |
| `/api/dashboard/summary`                                                    | 首页待办与今日日程统计                                     |
| `/api/files/*`                                                              | 目录浏览与选择、授权目录、索引、搜索、预览、打开、删除     |
| `/api/agent/*`                                                              | 任务创建/查询/取消、SSE 流式输出、对话历史、结果写入与预览 |
| `/api/image/*`                                                              | 引擎状态与安装、压缩、去水印、抠图、历史与任务文件         |

## 文档

- [需求计划.md](需求计划.md)：范围、现状、里程碑与验收标准
- [docs/troubleshooting.md](docs/troubleshooting.md)：常见问题排查
- [docs/release-checklist.md](docs/release-checklist.md)：发布检查清单
- [docs/design/pages-prototype.html](docs/design/pages-prototype.html)：页面原型

## 已知限制

- 日历仅提供月视图；重复规则与提醒当前只保存字段，不做实例展开和系统通知。
- 文件索引为手动触发，内容搜索仅支持文本类扩展名，PDF/DOCX 暂未解析。
- 办公 Agent 仅支持文本类文件与目录上下文；回答会自动保存为 Markdown/HTML，优先存入选中的工作空间，未选择时保存到 `~/Documents/ming-agent`。
- 番茄钟完成次数保存在内存，刷新页面后重置。
- 图片 AI 组件依赖本机虚拟环境，首次使用需下载模型权重。
- 宿主以 iframe 嵌入时，系统目录选择由后端代为弹出（macOS 使用 AppleScript）。
