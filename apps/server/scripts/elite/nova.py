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
    enemies = state["enemies"]
    if not enemies:
        explore(state)
        return

    target = nearest_enemy(enemies)
    d = distance(me, target)
    vx, vy = velocity(me, target)
    blocked = line_blocked(state, me["x"], me["y"], target["x"], target["y"])

    # 炮台：被贴脸就退，血量低先开烟雾
    if d < 260:
        retreat(state)
        if me["cooldowns"]["skill"] <= 0 and me["energy"] > 20:
            skill()
    elif d > 460:
        move_to(*safe_point(state, target["x"] + vx * 0.2, target["y"] + vy * 0.2))
    else:
        ang = math.atan2(me["y"] - target["y"], me["x"] - target["x"]) + 0.28
        move_to(*safe_point(state, target["x"] + math.cos(ang) * 400, target["y"] + math.sin(ang) * 400))

    if blocked:
        sidestep(state, me["x"], me["y"], target["x"], target["y"])
        return

    if d < 470:
        attack(target["id"], "secondary")
    if d < 380:
        attack(target["id"])

    if d < 300 and me["cooldowns"]["skill"] <= 0 and me["energy"] > 35 and hp < 0.75:
        skill()
