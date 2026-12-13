# 安装

## 前置条件

| 组件 | 版本 | 说明 |
| --- | --- | --- |
| Node.js | 20 / 22 LTS | 运行后端与构建前端 |
| pnpm | 9+ | `corepack enable` 即可 |
| PostgreSQL | 15 / 16 | 也可用 Docker |
| Docker | 24+ | 执行学生 Python 代码 |
| Python | 3.12 | 仅用于语法检查与 Black 格式化 |

## 步骤

```bash
git clone <repo> python-arena
cd python-arena
cp .env.example apps/server/.env
pnpm install
```

### 数据库

```bash
docker compose up -d db
```

或使用已有 PostgreSQL：

```sql
CREATE USER arena WITH PASSWORD 'arena';
CREATE DATABASE arena OWNER arena;
```

修改 `apps/server/.env` 里的 `DATABASE_URL`。

### 迁移与种子

```bash
pnpm --filter @arena/server migrate
pnpm --filter @arena/server seed
```

种子会创建：

- 管理员 `arena-system`（系统 AI 的持有者）
- 教师 `teacher / Teach@2026`
- 学生 `student / Student@2026`
- 9 个系统机器人（ROOKIE-01 ~ CHAMPION-09）

### Python 沙箱

```bash
docker build -t arena-worker:1 apps/worker
```

### 前端

```bash
pnpm --filter @arena/web build
```

### 启动

```bash
pnpm --filter @arena/server start
# 或开发模式
pnpm --filter @arena/server dev
pnpm --filter @arena/web dev
```

生产模式由 Fastify 直接托管 `apps/web/dist`，同源无跨域。

### 格式化工具

`Black` 用于「格式化」按钮。部署机 Python 需安装：

```bash
pip install black
```

未安装时按钮会提示不可用，不影响战斗。

## 验证

```bash
curl http://localhost:8787/api/health
# {"ok":true,"engine":"1.0.0"}
```

注册学生 → 创建机器人 → 工作台 → 训练场，能看到真实战斗即安装成功。
