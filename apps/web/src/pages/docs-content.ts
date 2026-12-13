export interface DocSection {
  id: string;
  title: string;
  body: string;
}

export interface DocGroup {
  title: string;
  sections: DocSection[];
}

export const DOCS: DocGroup[] = [
  {
    title: 'Python 基础',
    sections: [
      {
        id: 'variables',
        title: '变量与类型',
        body: `变量是给数据起名字。Python 不需要声明类型，赋值即创建。

\`\`\`python
hp = 120          # int
ratio = 0.75      # float
name = "TANK"     # str
alive = True      # bool
\`\`\`

在机器人里最常见的错误是把坐标当成字符串再用。state 里的数值都是数字类型，可以直接运算。

- int 整数
- float 小数
- str 字符串
- bool 真假
- None 空值

判断空值用 \`is None\`，不要用 \`== None\`。`,
      },
      {
        id: 'conditions',
        title: '条件判断',
        body: `条件决定机器人在不同情况下做什么。

\`\`\`python
if me["hp"] < 40:
    retreat(state)
elif me["energy"] > 70:
    skill()
else:
    attack(target["id"])
\`\`\`

注意冒号和缩进。Python 用缩进表示代码块，混用空格和 Tab 会报 IndentationError。

比较运算：\`<\` \`>\` \`<=\` \`>=\` \`==\` \`!=\`。
组合条件：\`and\` \`or\` \`not\`。`,
      },
      {
        id: 'loops',
        title: '循环',
        body: `循环用来处理列表里的每个元素。

\`\`\`python
best = None
best_hp = 999
for enemy in state["enemies"]:
    if enemy["hp"] < best_hp:
        best_hp = enemy["hp"]
        best = enemy
\`\`\`

不要写没有出口的 while。虽然沙箱会强杀死循环，但你的机器人会因此被判崩溃。`,
      },
      {
        id: 'functions',
        title: '函数',
        body: `把重复逻辑包成函数，代码更好改。

\`\`\`python
def should_flee(me):
    return me["hp"] / me["max_hp"] < 0.3

def think(state):
    me = state["self"]
    if should_flee(me):
        retreat(state)
        return
    explore(state)
\`\`\`

入口函数必须叫 \`think\`，接收一个 state 参数。返回值不需要，动作通过 move_to / attack 等函数提交。`,
      },
      {
        id: 'collections',
        title: '列表与字典',
        body: `state 本身是字典，enemies 是字典组成的列表。

\`\`\`python
target = state["enemies"][0]
print(target["hp"])
\`\`\`

常用操作：

- \`len(items)\` 长度
- \`items[0]\` 取第一个
- \`items[-1]\` 取最后一个
- \`items.append(x)\` 追加
- \`sorted(items, key=lambda e: e["distance"])\` 排序

取不存在的键会抛 KeyError。用 \`dict.get("key", default)\` 更安全。`,
      },
      {
        id: 'errors',
        title: '异常处理',
        body: `运行时错误（除以零、取空列表）会让本次决策失败。连续三次失败机器人会被判自毁。

\`\`\`python
def think(state):
    enemies = state.get("enemies") or []
    if not enemies:
        explore(state)
        return
    target = nearest_enemy(enemies)
    if target is None:
        return
    attack(target["id"])
\`\`\`

提前返回比 try/except 更清晰，也更快。`,
      },
      {
        id: 'classes',
        title: '类与对象',
        body: `复杂策略可以把状态封装进类。注意：每次决策都是同一个进程，类的实例状态会保留。

\`\`\`python
class Hunter:
    def __init__(self):
        self.last_target = None

    def run(self, state):
        target = nearest_enemy(state["enemies"])
        if target:
            self.last_target = target["id"]
            attack(target["id"])

hunter = Hunter()

def think(state):
    hunter.run(state)
\`\`\`

利用持久状态可以做记忆、计时和连招，但不要依赖随机数做关键决策。`,
      },
    ],
  },
  {
    title: 'ARENA API',
    sections: [
      {
        id: 'state',
        title: 'state 状态对象',
        body: `每 100 毫秒服务器下发一次状态快照，你的 think 收到的是这一刻的真实数据。

**state.self**

- \`id\` 机器人 id
- \`hp\` / \`max_hp\` 当前与最大生命
- \`energy\` / \`max_energy\` 能量
- \`x\` / \`y\` 坐标
- \`armor\` 装甲值
- \`speed\` 移动速度
- \`radius\` 碰撞半径
- \`cooldowns\` 主副武器与技能剩余冷却
- \`buffs\` 护盾、超载、减速、沉默等剩余时间
- \`weapon\` 主武器完整参数

**state.enemies** 每个敌人包含 id、name、x、y、hp、max_hp、distance、visible、armor。按距离升序。

**state.allies** 队友列表，1v1 时为空。

**state.map** 地图宽高与障碍矩形。

**state.time_left** 剩余秒数。`,
      },
      {
        id: 'movement',
        title: '移动 API',
        body: `\`\`\`python
move_to(x, y)     # 移动到坐标
follow(target)    # 跟随目标，靠近射程自动停
retreat(state)    # 远离最近的敌人
explore(state)    # 没有敌人时向另一侧探索
stop()            # 停止
\`\`\`

机器人会绕开障碍，被卡住时自动侧移。不要每一帧都换目标点，否则会原地抖动。

近距离缠斗时可以直接 move_to 到敌人背后，但注意不要把自己送进对方散射炮的射程。`,
      },
      {
        id: 'combat',
        title: '攻击与武器',
        body: `\`\`\`python
attack(target["id"])                 # 主武器
attack(target["id"], "secondary")    # 副武器
\`\`\`

攻击需要同时满足：目标存活、目标在射程内、冷却结束、能量足够、没有被沉默。

五种武器：

- 激光炮：射程长，冷却短，稳定伤害
- 追踪导弹：自动追踪，命中爆炸
- 散射炮：近距离五连散射
- 机枪：高射速压制
- 电磁脉冲：范围伤害并削弱能量

武器参数在 \`state.self.weapon\` 里，包含 damage、range、cooldown、energy。`,
      },
      {
        id: 'skills',
        title: '技能',
        body: `\`\`\`python
skill()
\`\`\`

技能由机体的主动技能决定：

- DASH：短距离高速突进，用于切入或脱离
- SHIELD：数秒内减伤 70%
- EMP：范围伤害并沉默周围敌人
- SMOKE：提高闪避，投射物容易落空
- OVERDRIVE：伤害与射速提升

技能消耗能量并进入冷却。先看 \`state.self.cooldowns.skill\`，不要在冷却中反复调用。`,
      },
      {
        id: 'radar',
        title: '雷达与可见性',
        body: `敌人有 \`visible\` 字段。雷达范围之外的敌人仍然存在于列表，但你看不清它的状态。

\`\`\`python
visible = visible_enemies(state["enemies"])
if not visible:
    explore(state)
\`\`\`

远程雷达能提前发现敌人，广域雷达覆盖角度更大。雷达模块不增加伤害，只影响信息。`,
      },
      {
        id: 'example',
        title: '完整示例',
        body: `\`\`\`python
def think(state):
    me = state["self"]
    hp_ratio = me["hp"] / me["max_hp"]
    enemies = visible_enemies(state["enemies"])

    if not enemies:
        explore(state)
        return

    target = nearest_enemy(enemies)
    d = distance(me, target)

    if hp_ratio < 0.3:
        retreat(state)
        if me["cooldowns"]["skill"] <= 0:
            skill()
        return

    if d > 300:
        move_to(target["x"], target["y"])
    elif d < 120:
        retreat(state)
    else:
        attack(target["id"])
        if d < 260:
            attack(target["id"], "secondary")

    if d < 220 and me["energy"] > 60:
        skill()
\`\`\`

这个模板覆盖了撤退、接敌、双武器输出和技能时机。`,
      },
    ],
  },
  {
    title: '进阶算法',
    sections: [
      {
        id: 'distance',
        title: '距离与角度',
        body: `\`\`\`python
import math

dx = target["x"] - me["x"]
dy = target["y"] - me["y"]
d = math.hypot(dx, dy)
angle = math.atan2(dy, dx)
\`\`\`

预测敌人位置时用速度乘以时间。没有精确速度时，可以用两帧坐标差推算。`,
      },
      {
        id: 'targeting',
        title: '目标选择',
        body: `选择目标不是永远打最近的。常见策略：

- 打血量最低的，快速减员
- 打伤害最高的，降低团队压力
- 打正在蓄力的，打断威胁
- 打没有护盾的，伤害效率更高

\`\`\`python
def threat_score(enemy, me):
    score = 0
    score += 1000 / (enemy["distance"] + 1)
    score += (1 - enemy["hp"] / enemy["max_hp"]) * 200
    return score

target = max(state["enemies"], key=lambda e: threat_score(e, state["self"]))
\`\`\`

权重可以自己调，但不要用随机数掩盖逻辑问题。`,
      },
      {
        id: 'pathing',
        title: '掩体与移动路线',
        body: `直接朝目标走会撞障碍。用 \`point_blocked(state, x, y)\` 检查坐标。

\`\`\`python
nx = me["x"] + 60
ny = me["y"]
if not point_blocked(state, nx, ny):
    move_to(nx, ny)
\`\`\`

被挡住时沿垂直方向绕行。地图是矩形障碍，最有效的做法是绕到障碍的四个角。`,
      },
      {
        id: 'bfs',
        title: 'BFS 网格寻路',
        body: `把地图切成网格，用广度优先搜索找路径。

\`\`\`python
from collections import deque

def bfs(start, goal, blocked, w, h, cell=40):
    sx, sy = int(start[0] // cell), int(start[1] // cell)
    gx, gy = int(goal[0] // cell), int(goal[1] // cell)
    q = deque([(sx, sy)])
    prev = {(sx, sy): None}
    while q:
        x, y = q.popleft()
        if (x, y) == (gx, gy):
            break
        for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
            nx, ny = x + dx, y + dy
            if not (0 <= nx < w and 0 <= ny < h):
                continue
            if (nx, ny) in prev or blocked(nx, ny):
                continue
            prev[(nx, ny)] = (x, y)
            q.append((nx, ny))
    if (gx, gy) not in prev:
        return None
    path = []
    cur = (gx, gy)
    while cur:
        path.append(cur)
        cur = prev[cur]
    return path[::-1]
\`\`\`

网格太大拖慢决策，40 像素一格足够。单次决策有时间上限，寻路失败就退回直线移动。`,
      },
      {
        id: 'fsm',
        title: '状态机',
        body: `用状态机组织策略，避免 if 嵌套过深。

\`\`\`python
state_name = "HUNT"

def think(state):
    global state_name
    me = state["self"]
    hp = me["hp"] / me["max_hp"]

    if hp < 0.3:
        state_name = "FLEE"
    elif hp > 0.6 and state_name == "FLEE":
        state_name = "HUNT"

    if state_name == "FLEE":
        retreat(state)
    else:
        target = nearest_enemy(state["enemies"])
        if target:
            follow(target)
            attack(target["id"])
\`\`\`

状态切换要加迟滞，否则血量在阈值附近会来回抖动。`,
      },
      {
        id: 'predict',
        title: '简单预测',
        body: `导弹有飞行时间，提前量能提高命中率。

\`\`\`python
def lead_target(me, target, projectile_speed):
    d = distance(me, target)
    t = d / max(1, projectile_speed)
    vx = target.get("vx", 0)
    vy = target.get("vy", 0)
    return target["x"] + vx * t, target["y"] + vy * t
\`\`\`

state 里没有直接给速度时，可以保存上一帧坐标自己算：

\`\`\`python
last = {}

def think(state):
    me = state["self"]
    key = me["id"]
    p = last.get(key)
    if p:
        vx = (me["x"] - p[0]) * 10
        vy = (me["y"] - p[1]) * 10
    last[key] = (me["x"], me["y"])
\`\`\``,
      },
      {
        id: 'debug',
        title: '调试方法',
        body: `1. 用训练场跑 DRAFT 代码，不消耗正式 KD。
2. 点「检查」看真实语法错误。
3. 战斗回放里看动作时间线，确认 AI 是否在正确时机行动。
4. 打印输出会被沙箱捕获，不会污染协议，但不要每帧打印。

常见问题：

- 机器人不动：think 没有被调用或抛异常
- 一直打不中：目标超出武器射程
- 技能不触发：能量不足或冷却中
- 开局就输：AI 初始化失败，检查是否有顶层错误代码`,
      },
    ],
  },
  {
    title: '竞技规则',
    sections: [
      {
        id: 'matchmaking',
        title: '匹配与 KD',
        body: `点击开始对战后，服务器按 KD 收缩值从数据库挑选对手，优先实力接近、近期没有交手的机器人。找不到合适对手时用系统 AI 补位。

KD 采用收缩估计 \`(kills + 2) / (deaths + 3)\`，新机器人不会因为一场比赛出现极端值。前 5 场标记为定级中。

系统 AI 明确标记 SYSTEM BOT，比赛不计入真人 KD。`,
      },
      {
        id: 'versions',
        title: '版本与回放',
        body: `每次发布创建一个不可变版本，比赛记录引用 version_id 和代码哈希。作者之后修改代码不会改变已经完成的比赛。

回放保存的是逐决策动作流，前端用同一套引擎重建战斗。因此回放是真实重放，不是视频，也不是随机动画。

双方作者都会在自己的历史里看到同一场比赛。`,
      },
      {
        id: 'sandbox',
        title: '安全沙箱',
        body: `学生代码在独立 Docker 容器中执行：

- 禁止网络
- 只读文件系统，/tmp 限制 8MB
- 256MB 内存、0.5 CPU、64 进程上限
- 单次决策 45ms 硬超时
- 连续 3 次决策失败，机器人判自毁

代码不能访问数据库、环境变量或其他学生的代码。Node 主进程不执行任何学生 Python。`,
      },
    ],
  },
];

export function searchDocs(query: string): DocSection[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: DocSection[] = [];
  for (const group of DOCS) {
    for (const section of group.sections) {
      if (section.title.toLowerCase().includes(q) || section.body.toLowerCase().includes(q)) {
        out.push(section);
      }
    }
  }
  return out;
}
