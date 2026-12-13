# 贴身绕圈，半径小、转得快，适合突进型机体
def orbit(state, target, radius=120, step=0.62):
    me = state["self"]
    ang = math.atan2(me["y"] - target["y"], me["x"] - target["x"]) + step
    move_to(*safe_point(state, target["x"] + math.cos(ang) * radius, target["y"] + math.sin(ang) * radius))


def think(state):
    me = state["self"]
    enemies = state["enemies"]
    if not enemies:
        explore(state)
        return

    # 优先打残血目标，打不动就退回最近目标
    close = [e for e in enemies if e["distance"] < 520]
    target = weakest_enemy(close) if close else nearest_enemy(enemies)

    d = distance(me, target)
    blocked = line_blocked(state, me["x"], me["y"], target["x"], target["y"])

    if blocked:
        sidestep(state, me["x"], me["y"], target["x"], target["y"])
    elif d > 130:
        move_to(target["x"], target["y"])
    else:
        orbit(state, target, 110)

    # 主武器和副武器分开冷却，能一起打就一起打
    if not blocked:
        if d < 310:
            attack(target["id"])
        if d < 250:
            attack(target["id"], "secondary")

    if d < 190 and me["energy"] > 40 and me["cooldowns"]["skill"] <= 0:
        skill()
