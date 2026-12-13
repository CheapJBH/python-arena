import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, q } from '../db';
import { requireUser } from '../auth';
import { checkSyntax, formatCode } from '../battle/pycheck';

export default async function codeRoutes(app: FastifyInstance): Promise<void> {
  app.post('/check', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const schema = z.object({ code: z.string().max(200000) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '参数错误' });
    const result = await checkSyntax(parsed.data.code);
    return result;
  });

  app.post('/format', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const schema = z.object({ code: z.string().max(200000) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '参数错误' });
    const result = await formatCode(parsed.data.code);
    return result;
  });

  app.post('/explain', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const schema = z.object({ code: z.string().max(200000) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '参数错误' });
    const lines = parsed.data.code.split('\n');
    const explained = lines.map((line, index) => ({ line: index + 1, code: line, hint: hintFor(line) })).filter((x) => x.hint);
    return { explained };
  });
}

const DICT: Array<[RegExp, string]> = [
  [/^\s*def\s+\w+\(/, '定义一个函数。缩进块内的代码只有在函数被调用时执行。'],
  [/^\s*if\s+/, '条件判断：条件为真时执行缩进块内的代码。'],
  [/^\s*elif\s+/, '否则如果：前面的条件不成立时，再判断这一条。'],
  [/^\s*else\s*:/, '否则分支：以上条件都不成立时执行。'],
  [/^\s*for\s+.+\s+in\s+/, '循环：对序列中的每个元素执行一次缩进块。'],
  [/^\s*while\s+/, '循环：条件成立期间反复执行，注意设置退出条件。'],
  [/^\s*return\b/, '返回：把结果交给调用方，并立刻结束当前函数。'],
  [/^\s*import\s+/, '导入模块，使用其中的函数与类。'],
  [/^\s*class\s+/, '定义类：把数据与行为组织在一起。'],
  [/^\s*try\s*:/, '异常处理：尝试执行，出错时转到 except。'],
  [/^\s*except\b/, '捕获异常，避免程序直接崩溃。'],
  [/nearest_enemy\(/, 'nearest_enemy：从敌人列表按距离选出最近的敌人。'],
  [/distance\(/, 'distance：计算两个对象之间的直线距离。'],
  [/move_to\(/, 'move_to：让机器人移动到指定坐标。'],
  [/attack\(/, 'attack：攻击指定目标，需要目标在武器射程内。'],
  [/skill\(/, 'skill：释放机器人装备的主动技能，受冷却与能量限制。'],
  [/retreat\(/, 'retreat：远离最近的敌人。'],
  [/explore\(/, 'explore：向地图另一侧探索。'],
  [/state\.self/, 'state.self：当前机器人自身的状态。'],
  [/state\.enemies/, 'state.enemies：当前可见与已知的敌人列表。'],
  [/state\.allies/, 'state.allies：队友列表，团队模式才有内容。'],
  [/state\.time_left/, 'state.time_left：本场剩余秒数。'],
];

function hintFor(line: string): string | null {
  if (!line.trim()) return null;
  for (const [pattern, hint] of DICT) {
    if (pattern.test(line)) return hint;
  }
  return null;
}
