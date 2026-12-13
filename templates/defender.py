# 防守型走位：保持中距离绕圈，不主动贴脸
def orbit(state, target, radius=230, step=-0.42):
    me = state["self"]
    ang = math.atan2(me["y"] - target["y"], me["x"] - target["x"]) + step
    move_to(*safe_point(state, target["x"] + math.cos(ang) * radius, target["y"] + math.sin(ang) * radius))


def think(state):
    me = state["self"]
    hp = me["hp"] / me["max_hp"]
    enemies = visible_enemies(state["enemies"])
    if not enemies:
        explore(state)
        return

    target = nearest_enemy(enemies)
    d = distance(me, target)
    blocked = line_blocked(state, me["x"], me["y"], target["x"], target["y"])

    # 血量低于 35% 先撤，边撤边开技能保命
    if hp < 0.35:
        retreat(state)
        if me["cooldowns"]["skill"] <= 0 and me["energy"] > 20:
            skill()
        if not blocked and d < 320:
            attack(target["id"])
        return

    if blocked:
        sidestep(state, me["x"], me["y"], target["x"], target["y"])
    elif d < 140:
        # 被贴身就后撤，别让对方近战武器吃满
        retreat(state)
    elif d > 340:
        move_to(target["x"], target["y"])
    else:
        orbit(state, target, 250)

    if not blocked:
        if d < 330:
            attack(target["id"])
        if d < 250:
            attack(target["id"], "secondary")

    # 血量掉到七成以下就开技能，越打越硬
    if d < 230 and hp < 0.72 and me["cooldowns"]["skill"] <= 0 and me["energy"] > 45:
        skill()
