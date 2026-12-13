# Python SDK

入口函数固定：

```python
def think(state):
    ...
```

每个决策周期调用一次（10Hz）。动作通过函数提交，不需要 return。

## state

### self

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | str | 机器人 id |
| name | str | 名称 |
| x / y | float | 坐标 |
| hp / max_hp | float | 生命 |
| energy / max_energy | float | 能量 |
| armor | float | 装甲 |
| speed | float | 移动速度 |
| radius | float | 碰撞半径 |
| cooldowns | dict | primary / secondary / skill 剩余秒 |
| buffs | dict | shield / overdrive / smoke / slow / silence |
| weapon | dict | 主武器完整参数 |
| radar_range | float | 雷达范围 |
| alive | bool | 是否存活 |

### enemies

列表，按距离升序。每项：

`id, name, x, y, hp, max_hp, distance, visible, armor, alive`

### allies

同队机器人列表（1v1 为空）。

### map

`width, height, obstacles`，obstacles 为 `{x, y, w, h}` 矩形。

### time_left

剩余秒数。

## 动作 API

| 函数 | 说明 |
| --- | --- |
| `move_to(x, y)` | 移动到坐标，自动绕障 |
| `follow(target)` | 跟随目标，靠近射程自动停 |
| `attack(target, slot="primary")` | 攻击，slot 可 secondary |
| `skill()` | 释放主动技能 |
| `retreat(state)` | 远离最近敌人 |
| `explore(state)` | 无敌人时探索 |
| `stop()` | 停止移动 |

## 查询辅助

| 函数 | 说明 |
| --- | --- |
| `distance(a, b)` | 直线距离 |
| `nearest_enemy(enemies)` | 最近敌人 |
| `weakest_enemy(enemies)` | 血量最低 |
| `visible_enemies(enemies)` | 雷达内敌人 |
| `enemy_in_range(enemies, r)` | 指定距离内 |
| `lowest_hp_ally(allies)` | 队友最低血量 |
| `point_blocked(state, x, y)` | 坐标是否被障碍占据 |
| `safe_point(state, x, y)` | 把坐标限制在地图内 |

## 主动技能

| 技能 | 效果 | 冷却 |
| --- | --- | --- |
| DASH | 短距离高速突进 | 6s |
| SHIELD | 减伤 70% | 12s |
| EMP | 范围伤害 + 沉默 | 14s |
| SMOKE | 提高闪避 | 12s |
| OVERDRIVE | 伤害和射速提升 | 16s |

技能受能量与冷却限制，调用失败不会报错，但也不会生效。判断 `state["self"]["cooldowns"]["skill"] <= 0`。

## 失败处理

- 抛出异常 → 本次决策记一次失败。
- 连续 3 次失败 → 机器人自毁。
- 单次超过 45ms → 记超时，同样计数。

## 最小可用示例

```python
def think(state):
    target = nearest_enemy(state["enemies"])
    if target is None:
        explore(state)
        return
    if distance(state["self"], target) > 240:
        move_to(target["x"], target["y"])
    else:
        attack(target["id"])
```
