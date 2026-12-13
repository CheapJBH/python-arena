# 架构

## 请求链路

```
浏览器 (React + Phaser)
   │  HTTP /api
   ▼
Fastify ──► PostgreSQL
   │
   ├─ Matchmaker：按 KD 查候选机器人
   ├─ Battle 调度：30 tick/s 固定步长
   │     ├─ docker run arena-worker:1  (RED)
   │     └─ docker run arena-worker:1  (BLUE)
   └─ persistMatch：比赛 / 参赛者 / 事件 / 回放
```

## 战斗执行

1. `loadFighter` 取机器人最新版本代码、装备、KD。
2. 匹配器选择对手（真人优先，系统 AI 补位）。
3. `runBattle` 启动两个容器，`init` 注入学生代码。
4. 每 3 tick（10Hz）向双方发送状态 JSON，收回动作数组。
5. 动作交给 `Battle.applyActions`，引擎推进 30 tick/s。
6. 决策超时 45ms；连续 3 次失败 → 该机器人自毁。
7. 战斗结束（击毁 / 180 秒超时比血量）后写库。

## 确定性

- 固定步长 1/30 秒，不依赖真实帧率。
- 所有随机（散射、闪避）来自 `mulberry32(seed)`。
- 回放保存：seed、地图、双方装备、逐决策动作流。
- 前端 `Playback` 用同一 `Battle` 重建，逐 tick 应用相同动作。

因此同一 seed + 同一动作流必然得到同一结果，回放不是录屏。

## 数据模型要点

- `robots` 身份；`robot_versions` 不可变版本（`seq` 递增）。
- `matches` + `match_participants`：每场每方一行，双方历史自然同步。
- `replays.events` 存动作流 JSON。
- `matchmaking_stats` 每机器人一行：rating、kd、胜负。
- `system_bots.robot_id` 关联 robots，系统 AI 同样走版本与比赛表。

## 安全边界

Worker 容器：

```
--network none
--read-only --tmpfs /tmp:rw,size=8m,noexec
--memory 256m --cpus 0.5 --pids-limit 64
--user 1000:1000
```

Python 侧：

- `-I` 隔离模式
- 禁止导入 socket / subprocess / ctypes / urllib 等
- 每次决策 `SIGALRM` 45ms
- stdout 被捕获，学生 print 不会污染协议

Node 主进程从不执行学生代码。

## 前端性能

- 首屏不含 Monaco / Phaser；两者都是独立 chunk，进入对应页面才加载。
- 战斗渲染只依赖本地引擎，网络抖动不影响帧率。
- 手机端降低伤害数字池与粒子上限。
