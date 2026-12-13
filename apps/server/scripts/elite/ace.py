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


def lead_point(target, vx, vy, dist, speed=900.0):
    t = dist / speed
    return target["x"] + vx * t, target["y"] + vy * t


def orbit_to(state, x, y, radius, step):
    me = state["self"]
    ang = math.atan2(me["y"] - y, me["x"] - x) + step
    move_to(*safe_point(state, x + math.cos(ang) * radius, y + math.sin(ang) * radius))


def think(state):
    me = state["self"]
    hp = me["hp"] / me["max_hp"]
    enemies = visible_enemies(state["enemies"])
    if not enemies:
        explore(state)
        return

    # 优先打残血，其次最近
    target = weakest_enemy(enemies)
    near = nearest_enemy(enemies)
    if near["distance"] < 200:
        target = near

    d = distance(me, target)
    vx, vy = velocity(me, target)
    aim_x, aim_y = lead_point(target, vx, vy, d)
    blocked = line_blocked(state, me["x"], me["y"], target["x"], target["y"])

    # 血量危险先脱战，靠护盾/烟雾拖时间
    if hp < 0.32:
        retreat(state)
        if me["cooldowns"]["skill"] <= 0 and me["energy"] > 20:
            skill()
        if not blocked and d < 340:
            attack(target["id"])
        return

    if blocked:
        sidestep(state, me["x"], me["y"], target["x"], target["y"])
    elif d > 320:
        move_to(aim_x, aim_y)
    elif d < 180:
        retreat(state)
    else:
        orbit_to(state, target["x"], target["y"], 300, 0.32)

    if not blocked:
        if d < 430:
            attack(target["id"], "secondary")
        if d < 340:
            attack(target["id"])

    # 超载留到能打满输出的时候
    if d < 260 and me["cooldowns"]["skill"] <= 0 and me["energy"] > 60 and hp > 0.5:
        skill()
