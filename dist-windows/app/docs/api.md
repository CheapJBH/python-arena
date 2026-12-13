# HTTP API

所有接口前缀 `/api`，使用 Cookie 会话（`arena_session`，HttpOnly）。权限在后端校验。

## 认证

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/auth/register` | `{username, password, displayName?, teacherCode?}` |
| POST | `/auth/login` | `{username, password}` |
| POST | `/auth/logout` | 退出 |
| GET | `/auth/me` | 当前用户 |
| PATCH | `/auth/me` | `{displayName?, pythonLevel?}` |

## 机器人

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/robots` | 我的机器人（含统计） |
| POST | `/robots` | `{name, chassis, loadout}` |
| GET | `/robots/:id` | 详情 + 版本列表 |
| PATCH | `/robots/:id` | 改名 / 底盘 / 装备 |
| DELETE | `/robots/:id` | 删除 |
| PUT | `/robots/:id/draft` | 保存草稿 `{code}` |
| POST | `/robots/:id/publish` | 发布版本 `{code, note, loadout?}` |
| GET | `/robots/:id/versions` | 版本列表 |
| GET | `/robots/:id/versions/:vid` | 版本详情 |

名称唯一冲突返回 409 并带 `suggestions`。

## 竞技

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/arena/battle` | `{robotId, training?}` 匹配并跑完一场，返回回放 |
| POST | `/arena/training` | 用草稿代码对系统 AI 跑一场，不写统计 |
| POST | `/arena/random` | 随机两台机器人跑一场，不入库 |
| GET | `/matches` | 我的比赛 |
| GET | `/matches/:id` | 比赛详情 |
| GET | `/matches/:id/replay` | 回放事件流 |
| GET | `/rankings` | KD 榜 / 胜场榜 |
| GET | `/leaderboard/students` | 学生总览 |
| GET | `/me/overview` | 首页聚合数据 |

## 代码工具

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/code/check` | `{code}` 真实 `ast.parse` 检查 |
| POST | `/code/format` | `{code}` Black 格式化 |
| POST | `/code/explain` | `{code}` 逐行中文解释 |

## 模板与目录

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/catalog` | 地图、模板名、引擎版本 |
| GET | `/templates` | 5 个官方模板源码 |

## 教师

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/teacher/classes` | 我的班级 |
| POST | `/teacher/classes` | 创建班级 |
| GET | `/teacher/classes/:id` | 学生 + 任务 |
| POST | `/teacher/classes/:id/members` | `{username}` 加入班级 |
| DELETE | `/teacher/classes/:id/members/:studentId` | 移出 |
| POST | `/teacher/assignments` | 创建任务 |
| PATCH | `/teacher/assignments/:id` | 发布 / 下架 |
| GET | `/teacher/classes/:id/overview` | KD、最近比赛、提交活跃度 |

## 学生任务

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/me/assignments` | 我的任务 |
| POST | `/assignments/:id/submit` | `{versionId, note}` 提交版本 |

## 回放结构

```json
{
  "engineVersion": "1.0.0",
  "seed": 123456,
  "map": "INDUSTRIAL",
  "durationMs": 62000,
  "fighters": [
    { "robotId": "...", "name": "NIGHTFALL", "side": "RED", "chassis": "ASSAULT", "loadout": {}, "authorName": "学生A", "isSystem": false, "versionText": "V1.2" }
  ],
  "actions": [
    { "tick": 3, "robot": "...", "actions": [{ "t": "move", "x": 400, "y": 300 }] }
  ]
}
```
