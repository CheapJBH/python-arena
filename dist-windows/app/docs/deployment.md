# 部署

## 方案一：Windows + Docker Desktop（推荐）

学校机房单机部署，学生通过局域网访问。

### 1. 安装

- Docker Desktop for Windows（启用 WSL2 backend）
- Node.js 22 LTS
- Git

安装后在 PowerShell 里确认：

```powershell
docker version
node -v
corepack enable
```

### 2. 取得项目

```powershell
cd C:\
git clone <repo> arena
cd arena
```

### 3. 启动数据库

```powershell
docker compose up -d db
```

### 4. 初始化

```powershell
pnpm install
pnpm --filter @arena/server migrate
pnpm --filter @arena/server seed
docker build -t arena-worker:1 apps/worker
pnpm --filter @arena/web build
```

### 5. 启动服务

```powershell
$env:DATABASE_URL="postgres://arena:arena@127.0.0.1:5433/arena"
$env:PORT="8787"
pnpm --filter @arena/server start
```

### 6. 局域网访问

1. `ipconfig` 查到本机 IPv4，例如 `192.168.1.20`。
2. 防火墙放行 8787：

```powershell
New-NetFirewallRule -DisplayName "PYTHON ARENA" -Direction Inbound -LocalPort 8787 -Protocol TCP -Action Allow
```

3. 学生打开 `http://192.168.1.20:8787`。

### 7. 开机自启

用 NSSM 或任务计划程序把 `pnpm --filter @arena/server start` 注册为服务，并设置 `docker compose up -d db` 开机执行。

## 方案二：WSL2 内运行

```bash
cd /mnt/c/arena
docker compose up -d db
pnpm install && pnpm --filter @arena/web build
docker build -t arena-worker:1 apps/worker
pnpm --filter @arena/server migrate && pnpm --filter @arena/server seed
pnpm --filter @arena/server start
```

Windows 浏览器访问 `http://localhost:8787`。局域网访问需要 WSL2 端口转发：

```powershell
netsh interface portproxy add v4tov4 listenport=8787 listenaddress=0.0.0.0 connectport=8787 connectaddress=(wsl hostname -I).Trim()
```

## 方案三：Linux 服务器 + 反向代理

systemd 单元示例：

```ini
[Unit]
Description=PYTHON ARENA
After=network.target docker.service

[Service]
WorkingDirectory=/opt/python-arena/apps/server
Environment=DATABASE_URL=postgres://arena:arena@127.0.0.1:5433/arena
Environment=PORT=8787
ExecStart=/usr/bin/node /opt/python-arena/node_modules/tsx/dist/cli.mjs src/index.ts
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

Caddy：

```
arena.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

## 离线部署

1. 在有网机器上 `pnpm install`、构建前端、构建 worker 镜像。
2. 导出镜像：`docker save arena-worker:1 -o worker.tar`。
3. 拷贝项目目录（含 `node_modules`、`apps/web/dist`、`worker.tar`）。
4. 目标机器 `docker load -i worker.tar`。
5. 数据库可用本机 PostgreSQL，或同样导出 `postgres:16-alpine`。

平台运行时不访问任何在线 AI 或外部服务，断网可正常战斗。

## 备份

```bash
docker exec arena-db pg_dump -U arena arena > arena.sql
```

恢复：

```bash
docker exec -i arena-db psql -U arena arena < arena.sql
```

## 常见问题

**训练场提示 docker unavailable**
Docker Desktop 未启动，或服务进程用户没有 docker 权限。Windows 下确保 Docker Desktop 正在运行。

**战斗很快结束**
检查是否 AI 初始化失败。历史记录里该机器人会出现 0 动作。用工作台「检查」定位语法错误。

**格式化按钮不可用**
服务器 Python 未安装 `black`：`pip install black`。

**排行榜为空**
机器人还没有比赛。先打一场训练或正式对战。
