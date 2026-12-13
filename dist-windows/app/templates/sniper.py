# 远程风筝走位：始终把距离控制在自己射程边缘
def orbit(state, target, radius=370, step=0.34):
    me = state["self"]
    ang = math.atan2(me["y"] - target["y"], me["x"] - target["x"]) + step
    move_to(*safe_point(state, target["x"] + math.cos(ang) * radius, target["y"] + math.sin(ang) * radius))


def think(state):
    me = state["self"]
    enemies = state["enemies"]
    if not enemies:
        explore(state)
        return

    target = nearest_enemy(enemies)
    d = distance(me, target)
    blocked = line_blocked(state, me["x"], me["y"], target["x"], target["y"])

    if blocked:
        sidestep(state, me["x"], me["y"], target["x"], target["y"])
    elif d < 300:
        # 太近先拉开，远程机体不适合缠斗
        retreat(state)
    elif d > 430:
        move_to(target["x"], target["y"])
    else:
        orbit(state, target, 380)

    # 副武器射程更远，先丢副武器再补主武器
    if not blocked:
        if d < 430:
            attack(target["id"], "secondary")
        if d < 340:
            attack(target["id"])

    if d < 270 and me["cooldowns"]["skill"] <= 0 and me["energy"] > 40:
        skill()
