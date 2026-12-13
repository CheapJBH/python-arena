# PYTHON ARENA

![竞技场](docs/screenshots/03-arena.png)

真实 Python 代码驱动的机器人自动对战平台。学生写 `think(state)`，服务器在隔离 Docker 容器里执行，双方 AI 自动移动、索敌、攻击、放技能，最后保存比赛与回放。

- 前端：React 18 + Vite + Tailwind v4 + Monaco Editor + Phaser 3
- 后端：Fastify 5 + PostgreSQL 16
- 执行：Python 3.12 独立 Worker 容器，无网络、只读、限内存 CPU
- 回放：动作事件流 + 确定性引擎，前端本地重建，不是视频

## 目录

```
apps/web        React 前端
apps/server     Fastify API + 匹配 + 战斗调度
apps/worker     Python 沙箱 runner
packages/shared 角色/武器/地图常量与类型
packages/engine 确定性战斗引擎（服务端与浏览器共用）
database/migrations SQL 迁移
templates/      5 个可运行官方模板
docs/           安装、架构、SDK、部署文档
```

## 快速启动（Linux / WSL2）

一条命令：

```bash
chmod +x deploy.sh && ./deploy.sh
```

手动步骤：

```bash
# 1. 依赖
corepack enable
pnpm install

# 2. 数据库
docker compose up -d db

# 3. 迁移与种子（9 个系统 AI + 演示账号）
pnpm --filter @arena/server migrate
pnpm --filter @arena/server seed

# 4. Python 沙箱镜像
docker build -t arena-worker:1 apps/worker

# 5. 构建前端
pnpm --filter @arena/web build

# 6. 启动服务（8787）
pnpm --filter @arena/server start
```

打开 `http://localhost:8787`。

## 宣传片

[docs/promo-3min.mp4](docs/promo-3min.mp4) · 3 分钟完整版 · 1080p30 · 带配乐与音效

[docs/promo.mp4](docs/promo.mp4) · 31 秒短版

## 界面

| 作战台 | 工作台 |
| --- | --- |
| ![](docs/screenshots/01-home.png) | ![](docs/screenshots/02-workshop.png) |

| 观战 | 排行榜 |
| --- | --- |
| ![](docs/screenshots/03-arena.png) | ![](docs/screenshots/04-rankings.png) |

## Windows 离线版（学校机房）

机房不能联网也能跑。解压后双击 `start.bat`，浏览器自动打开。

- 不需要安装 Node、Python、Docker、数据库
- 数据库用 PGlite（Postgres 的 WASM 版），数据在 `data` 目录，备份就是复制文件夹
- 内置嵌入式 Python 执行学生代码；没有 Docker 时页面顶部会标红提示「本地模式，未做系统级隔离」
- 装了 Docker Desktop 并加载 `arena-worker:1` 镜像时，自动切回容器隔离

安装包由 GitHub Actions 在 Windows runner 上构建：

```
Actions → build-windows → 最新一次运行 → Artifacts → PYTHON-ARENA-windows.zip
```

本地自己构建：

```bash
node scripts/build-windows.mjs
# 然后把 node.exe、嵌入式 Python 放进 dist-windows/，复制 windows/* 到根目录
```

使用说明见 `windows/README.txt`。

## 线上实例

- 地址：`https://py.prescado.com`
- 注册必须填写邀请码，未填或错误无法创建账号
- 教师注册再填写教师专用码

演示账号：

- 学生 `student / Student@2026`
- 教师 `teacher / Teach@2026`

## 常用命令

```bash
pnpm -r typecheck      # 全量类型检查
pnpm --filter @arena/engine test   # 引擎确定性/超时测试
pnpm --filter @arena/web build     # 生产构建
```

## 关键设计

**战斗如何运行**：服务器创建 `Battle`（30 tick/s 固定步长），每 3 tick 向双方 Python 进程发送状态快照，收回动作后应用。单次决策 45ms 硬超时，连续 3 次失败机器人判自毁。战斗结束后把动作流写入 `replays`，前端用同一份引擎重建。

**版本锁定**：`robot_versions` 发布后不可变，比赛引用 `version_id` 与 `code_hash`，作者之后改代码不影响历史比赛。

**KD 与匹配**：收缩估计 `(kills + 2) / (deaths + 3)`，前 5 场定级，匹配按 KD 近似并从数据库挑选，避开近 3 场对手；无真人可匹配时用系统 AI 补位，系统 AI 不计入真人 KD。

**权限**：所有权限在后端校验，教师只能查看自己班级与学生的数据。

## 文档

- `docs/installation.md` 安装
- `docs/architecture.md` 架构与数据流
- `docs/python-sdk.md` 学生 API
- `docs/deployment.md` Windows / 局域网部署
- `docs/api.md` HTTP 接口

## 已知边界

- 正式对战首版为 1v1，引擎已支持多阵营，界面暂只开放单挑。
- 手机浏览器可以编辑代码，但 Monaco 在小屏幕上体验不如桌面。
- 部署机没有 Docker 时无法安全执行学生代码，本版本不提供降级模式。
