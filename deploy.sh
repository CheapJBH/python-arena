#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "== 检查环境"
command -v node >/dev/null || { echo "缺少 Node.js 20+"; exit 1; }
command -v docker >/dev/null || { echo "缺少 Docker"; exit 1; }

echo "== 安装依赖"
corepack enable >/dev/null 2>&1 || true
pnpm install

echo "== 启动数据库"
docker compose up -d db
sleep 6

if [ ! -f apps/server/.env ]; then
  cp .env.example apps/server/.env
  echo "已生成 apps/server/.env"
fi

echo "== 迁移与种子"
pnpm --filter @arena/server migrate
pnpm --filter @arena/server seed

echo "== 构建 Python 沙箱"
docker build -t arena-worker:1 apps/worker

echo "== 构建前端"
pnpm --filter @arena/web build

echo "== 启动服务 http://0.0.0.0:8787"
pnpm --filter @arena/server start
