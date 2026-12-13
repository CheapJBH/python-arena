import json
import math
import signal
import sys
import io
import traceback

sys.setrecursionlimit(600)

_ctx = {
    "actions": [],
    "state": None,
}


def _push(action):
    if len(_ctx["actions"]) < 24:
        _ctx["actions"].append(action)


def move_to(x, y):
    _push({"t": "move", "x": float(x), "y": float(y)})


def follow(target):
    if isinstance(target, dict):
        target = target.get("id")
    if target is not None:
        _push({"t": "follow", "id": str(target)})


def stop():
    _push({"t": "stop"})


def attack(target, slot="primary"):
    if isinstance(target, dict):
        target = target.get("id")
    if target is not None:
        _push({"t": "attack", "id": str(target), "slot": "secondary" if slot == "secondary" else "primary"})


def skill():
    _push({"t": "skill"})


def distance(a, b):
    return math.hypot(float(a["x"]) - float(b["x"]), float(a["y"]) - float(b["y"]))


def nearest_enemy(enemies):
    if not enemies:
        return None
    return min(enemies, key=lambda e: float(e.get("distance", 0)))


def visible_enemies(enemies):
    return [e for e in enemies if e.get("visible")]


def weakest_enemy(enemies):
    if not enemies:
        return None
    return min(enemies, key=lambda e: float(e.get("hp", 0)))


def lowest_hp_ally(allies):
    if not allies:
        return None
    return min(allies, key=lambda a: float(a.get("hp", 0)))


def enemy_in_range(enemies, radius):
    return [e for e in enemies if float(e.get("distance", 9999)) <= radius]


def point_blocked(state, x, y):
    obstacles = state["map"]["obstacles"]
    for o in obstacles:
        if o["x"] - 8 <= x <= o["x"] + o["w"] + 8 and o["y"] - 8 <= y <= o["y"] + o["h"] + 8:
            return True
    return False


def line_blocked(state, ax, ay, bx, by, steps=28):
    for i in range(1, steps):
        t = i / steps
        if point_blocked(state, ax + (bx - ax) * t, ay + (by - ay) * t):
            return True
    return False


def sidestep(state, x, y, tx, ty, dist_out=140):
    dx = tx - x
    dy = ty - y
    norm = math.hypot(dx, dy) or 1.0
    px, py = -dy / norm, dx / norm
    a = safe_point(state, x + px * dist_out, y + py * dist_out)
    b = safe_point(state, x - px * dist_out, y - py * dist_out)
    if not point_blocked(state, a[0], a[1]):
        move_to(*a)
    elif not point_blocked(state, b[0], b[1]):
        move_to(*b)
    else:
        move_to(*safe_point(state, tx, ty))


def safe_point(state, x, y):
    w = state["map"]["width"]
    h = state["map"]["height"]
    return max(24, min(w - 24, float(x))), max(24, min(h - 24, float(y)))


def retreat(state):
    enemies = state.get("enemies") or []
    me = state["self"]
    if enemies:
        e = nearest_enemy(enemies)
        dx = float(me["x"]) - float(e["x"])
        dy = float(me["y"]) - float(e["y"])
        norm = math.hypot(dx, dy) or 1.0
        x, y = safe_point(state, float(me["x"]) + dx / norm * 260, float(me["y"]) + dy / norm * 260)
        move_to(x, y)
        return
    stop()


def explore(state):
    me = state["self"]
    w = state["map"]["width"]
    h = state["map"]["height"]
    tx = w - float(me["x"]) if float(me["x"]) < w / 2 else float(me["x"]) - 200
    ty = h / 2 + (float(me["y"]) % 120) - 60
    move_to(*safe_point(state, tx, ty))


class _Timeout(Exception):
    pass


def _alarm(_signum, _frame):
    raise _Timeout("decision timeout")


signal.signal(signal.SIGALRM, _alarm)


def _load(code):
    import builtins as _builtins
    _real_import = _builtins.__import__

    def _safe_import(name, *args, **kwargs):
        root = name.split(".")[0]
        if root in ("socket", "subprocess", "ctypes", "multiprocessing", "http", "urllib",
                    "requests", "ftplib", "smtplib", "asyncio", "resource", "shutil"):
            raise ImportError("module not available in arena sandbox: " + root)
        return _real_import(name, *args, **kwargs)

    safe_builtins = dict(_builtins.__dict__)
    safe_builtins["__import__"] = _safe_import
    ns = {
        "__name__": "student_bot",
        "__builtins__": safe_builtins,
        "math": math,
        "move_to": move_to,
        "follow": follow,
        "stop": stop,
        "attack": attack,
        "skill": skill,
        "distance": distance,
        "nearest_enemy": nearest_enemy,
        "visible_enemies": visible_enemies,
        "weakest_enemy": weakest_enemy,
        "lowest_hp_ally": lowest_hp_ally,
        "enemy_in_range": enemy_in_range,
        "point_blocked": point_blocked,
        "line_blocked": line_blocked,
        "sidestep": sidestep,
        "safe_point": safe_point,
        "retreat": retreat,
        "explore": explore,
    }
    exec(compile(code, "<robot>", "exec"), ns, ns)
    if "think" not in ns or not callable(ns["think"]):
        raise ValueError("missing think(state) function")
    return ns


def main():
    line = sys.stdin.readline()
    if not line:
        return
    try:
        init = json.loads(line)
        ns = _load(init.get("code", ""))
        print(json.dumps({"ok": True, "tick": init.get("tick", 0)}), flush=True)
    except BaseException as exc:
        print(json.dumps({"ok": False, "error": "init: " + type(exc).__name__ + ": " + str(exc)[:300]}), flush=True)
        return

    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        try:
            msg = json.loads(raw)
        except Exception:
            continue
        state = msg.get("state")
        _ctx["actions"] = []
        _ctx["state"] = state
        buffer = io.StringIO()
        old_stdout = sys.stdout
        sys.stdout = buffer
        try:
            signal.setitimer(signal.ITIMER_REAL, 0.045)
            ns["think"](state)
            signal.setitimer(signal.ITIMER_REAL, 0)
            sys.stdout = old_stdout
            print(json.dumps({"ok": True, "actions": _ctx["actions"]}), flush=True)
        except _Timeout:
            sys.stdout = old_stdout
            print(json.dumps({"ok": False, "error": "timeout", "actions": [{"t": "stop"}]}), flush=True)
        except BaseException as exc:
            signal.setitimer(signal.ITIMER_REAL, 0)
            sys.stdout = old_stdout
            tb = traceback.format_exc(limit=2)[-400:]
            print(json.dumps({"ok": False, "error": type(exc).__name__ + ": " + str(exc)[:200], "trace": tb, "actions": [{"t": "stop"}]}), flush=True)


if __name__ == "__main__":
    main()
