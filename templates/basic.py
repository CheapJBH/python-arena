# 绕圈走位：以目标为圆心沿圆周移动，避免站着挨打
def orbit(state, target, radius=160, step=0.5):
    me = state["self"]
    # 自己在目标哪个方向，每帧偏移一点角度，形成绕圈
    ang = math.atan2(me["y"] - target["y"], me["x"] - target["x"]) + step
    x = target["x"] + math.cos(ang) * radius
    y = target["y"] + math.sin(ang) * radius
    move_to(*safe_point(state, x, y))


def think(state):
    me = state["self"]

    # 只处理雷达范围内的敌人，看不见就先去探路
    enemies = visible_enemies(state["enemies"])
    if not enemies:
        explore(state)
        return

    target = nearest_enemy(enemies)
    d = distance(me, target)

    # 中间隔着障碍时先侧移绕开，不要对着墙输出
    blocked = line_blocked(state, me["x"], me["y"], target["x"], target["y"])

    if blocked:
        sidestep(state, me["x"], me["y"], target["x"], target["y"])
    elif d > 240:
        # 距离太远先贴近
        move_to(target["x"], target["y"])
    else:
        # 进入射程后绕圈，让对面打不准
        orbit(state, target, 155)

    # 移动和攻击可以同一帧提交，不用二选一
    if not blocked and d < 330:
        attack(target["id"])

    # 能量够、技能冷却好了就放
    if d < 260 and me["energy"] > 55 and me["cooldowns"]["skill"] <= 0:
        skill()
