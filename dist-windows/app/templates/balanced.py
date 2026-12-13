# 综合走位：中距离绕圈，随时准备撤
def orbit(state, target, radius=190, step=0.46):
    me = state["self"]
    ang = math.atan2(me["y"] - target["y"], me["x"] - target["x"]) + step
    move_to(*safe_point(state, target["x"] + math.cos(ang) * radius, target["y"] + math.sin(ang) * radius))


def think(state):
    me = state["self"]
    hp = me["hp"] / me["max_hp"]
    enemies = visible_enemies(state["enemies"])
    allies = state.get("allies") or []
    if not enemies:
        explore(state)
        return

    # 血量健康就点残血，掉血了先打离自己最近的
    target = weakest_enemy(enemies) if hp > 0.5 else nearest_enemy(enemies)
    d = distance(me, target)
    blocked = line_blocked(state, me["x"], me["y"], target["x"], target["y"])

    # 残血优先保命
    if hp < 0.3:
        retreat(state)
        if me["cooldowns"]["skill"] <= 0 and me["energy"] > 20:
            skill()
        if not blocked and d < 300:
            attack(target["id"])
        return

    if blocked:
        sidestep(state, me["x"], me["y"], target["x"], target["y"])
    elif d > 300:
        move_to(target["x"], target["y"])
    elif d < 120:
        retreat(state)
    else:
        orbit(state, target, 185)

    if not blocked:
        attack(target["id"])
        if d < 380:
            attack(target["id"], "secondary")

    # 队友掉血、自己安全时去接应
    if allies and hp > 0.6:
        helper = lowest_hp_ally(allies)
        if helper and distance(me, helper) > 320 and d > 260:
            move_to(helper["x"], helper["y"])

    if d < 240 and me["cooldowns"]["skill"] <= 0 and (me["energy"] > 55 or hp < 0.5):
        skill()
