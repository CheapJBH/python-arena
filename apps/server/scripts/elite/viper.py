_track = {}


def velocity(me, target):
    key = me["id"] + ":" + target["id"]
    prev = _track.get(key)
    vx = 0.0
    vy = 0.0
    if prev:
        vx = (target["x"] - prev[0]) * 10.0
        vy = (target["y"] - prev[1]) * 10.0
    _track[key] = (target["x"], target["y"])
    return vx, vy


def think(state):
    me = state["self"]
    hp = me["hp"] / me["max_hp"]
    enemies = visible_enemies(state["enemies"])
    if not enemies:
        explore(state)
        return

    target = nearest_enemy(enemies)
    d = distance(me, target)
    vx, vy = velocity(me, target)
    blocked = line_blocked(state, me["x"], me["y"], target["x"], target["y"])

    # 刺客：血少时拉开距离等技能，血健康就贴脸
    if hp < 0.25 and d < 160:
        retreat(state)
        if me["cooldowns"]["skill"] <= 0 and me["energy"] > 15:
            skill()
        return

    if blocked:
        sidestep(state, me["x"], me["y"], target["x"], target["y"])
    elif d > 90:
        # 预判落点切入，避免追着尾巴跑
        move_to(*safe_point(state, target["x"] + vx * 0.18, target["y"] + vy * 0.18))
    else:
        # 贴身绕小圈，让对面散射炮打空
        ang = math.atan2(me["y"] - target["y"], me["x"] - target["x"]) + 0.8
        move_to(*safe_point(state, target["x"] + math.cos(ang) * 85, target["y"] + math.sin(ang) * 85))

    if not blocked:
        attack(target["id"])
        if d < 200:
            attack(target["id"], "secondary")

    if d < 150 and me["cooldowns"]["skill"] <= 0 and me["energy"] > 30:
        skill()
