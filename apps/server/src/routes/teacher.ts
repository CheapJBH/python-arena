import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { one, q } from '../db';
import { requireUser } from '../auth';
import type { CurrentUser } from '../auth';

function requireTeacher(request: Parameters<typeof requireUser>[0], reply: Parameters<typeof requireUser>[1]): CurrentUser | null {
  const user = requireUser(request, reply);
  if (!user) return null;
  if (user.role !== 'TEACHER' && user.role !== 'ADMIN') {
    reply.code(403).send({ error: '需要教师权限' });
    return null;
  }
  return user;
}

function joinCode(): string {
  return 'A' + randomBytes(3).toString('hex').toUpperCase();
}

export default async function teacherRoutes(app: FastifyInstance): Promise<void> {
  app.get('/teacher/classes', async (request, reply) => {
    const user = requireTeacher(request, reply);
    if (!user) return;
    const rows = await q(
      `SELECT c.id, c.name, c.join_code, c.created_at,
              (SELECT COUNT(*)::int FROM class_members cm WHERE cm.class_id = c.id) AS students
         FROM classes c WHERE c.teacher_id = $1 ORDER BY c.created_at DESC`,
      [user.id],
    );
    return { classes: rows };
  });

  app.post('/teacher/classes', async (request, reply) => {
    const user = requireTeacher(request, reply);
    if (!user) return;
    const schema = z.object({ name: z.string().trim().min(1).max(40) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '请输入班级名称' });
    const row = await one<{ id: string; join_code: string }>(
      'INSERT INTO classes (teacher_id, name, join_code) VALUES ($1,$2,$3) RETURNING id, join_code',
      [user.id, parsed.data.name, joinCode()],
    );
    return { id: row?.id, joinCode: row?.join_code };
  });

  app.get('/teacher/classes/:id', async (request, reply) => {
    const user = requireTeacher(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const cls = await one<{ id: string; name: string; join_code: string; teacher_id: string }>(
      'SELECT id, name, join_code, teacher_id FROM classes WHERE id = $1',
      [id],
    );
    if (!cls || (cls.teacher_id !== user.id && user.role !== 'ADMIN')) return reply.code(404).send({ error: '班级不存在' });
    const students = await q(
      `SELECT u.id, u.display_name, u.username, u.python_level,
              COUNT(DISTINCT r.id)::int AS robots,
              COALESCE(SUM(ms.matches),0)::int AS matches,
              COALESCE(SUM(ms.wins),0)::int AS wins,
              COALESCE(SUM(ms.kd),0)::numeric AS kd
         FROM class_members cm
         JOIN users u ON u.id = cm.student_id
         LEFT JOIN robots r ON r.owner_id = u.id
         LEFT JOIN matchmaking_stats ms ON ms.robot_id = r.id
        WHERE cm.class_id = $1
        GROUP BY u.id, u.display_name, u.username, u.python_level
        ORDER BY u.display_name`,
      [id],
    );
    const assignments = await q(
      `SELECT a.id, a.title, a.due_at, a.published, a.knowledge_points,
              (SELECT COUNT(*)::int FROM assignment_submissions s WHERE s.assignment_id = a.id) AS submissions,
              (SELECT COUNT(*)::int FROM class_members cm WHERE cm.class_id = a.class_id) AS total
         FROM assignments a WHERE a.class_id = $1 ORDER BY a.created_at DESC`,
      [id],
    );
    return { class: cls, students, assignments };
  });

  app.post('/teacher/classes/:id/members', async (request, reply) => {
    const user = requireTeacher(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const schema = z.object({ username: z.string().trim().min(1) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '请输入学生用户名' });
    const cls = await one<{ teacher_id: string }>('SELECT teacher_id FROM classes WHERE id = $1', [id]);
    if (!cls || cls.teacher_id !== user.id) return reply.code(404).send({ error: '班级不存在' });
    const student = await one<{ id: string; role: string }>(
      'SELECT id, role FROM users WHERE username_lower = $1',
      [parsed.data.username.toLowerCase()],
    );
    if (!student) return reply.code(404).send({ error: '找不到该用户' });
    if (student.role !== 'STUDENT') return reply.code(400).send({ error: '只能添加学生账号' });
    await q('INSERT INTO class_members (class_id, student_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, student.id]);
    return { ok: true };
  });

  app.delete('/teacher/classes/:id/members/:studentId', async (request, reply) => {
    const user = requireTeacher(request, reply);
    if (!user) return;
    const { id, studentId } = request.params as { id: string; studentId: string };
    const cls = await one<{ teacher_id: string }>('SELECT teacher_id FROM classes WHERE id = $1', [id]);
    if (!cls || cls.teacher_id !== user.id) return reply.code(404).send({ error: '班级不存在' });
    await q('DELETE FROM class_members WHERE class_id = $1 AND student_id = $2', [id, studentId]);
    return { ok: true };
  });

  app.post('/teacher/assignments', async (request, reply) => {
    const user = requireTeacher(request, reply);
    if (!user) return;
    const schema = z.object({
      classId: z.string().uuid(),
      title: z.string().trim().min(1).max(100),
      body: z.string().max(4000).default(''),
      knowledgePoints: z.array(z.string()).max(10).default([]),
      dueAt: z.string().datetime().nullable().optional(),
      publish: z.boolean().default(true),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '任务参数错误' });
    const d = parsed.data;
    const cls = await one<{ teacher_id: string }>('SELECT teacher_id FROM classes WHERE id = $1', [d.classId]);
    if (!cls || cls.teacher_id !== user.id) return reply.code(404).send({ error: '班级不存在' });
    const row = await one<{ id: string }>(
      `INSERT INTO assignments (class_id, title, body, knowledge_points, due_at, published)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [d.classId, d.title, d.body, d.knowledgePoints, d.dueAt ?? null, d.publish],
    );
    return { id: row?.id };
  });

  app.patch('/teacher/assignments/:id', async (request, reply) => {
    const user = requireTeacher(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const schema = z.object({ published: z.boolean() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '参数错误' });
    const row = await one<{ teacher_id: string }>(
      'SELECT c.teacher_id FROM assignments a JOIN classes c ON c.id = a.class_id WHERE a.id = $1',
      [id],
    );
    if (!row || row.teacher_id !== user.id) return reply.code(403).send({ error: '无权修改' });
    await q('UPDATE assignments SET published = $2 WHERE id = $1', [id, parsed.data.published]);
    return { ok: true };
  });

  app.get('/teacher/classes/:id/overview', async (request, reply) => {
    const user = requireTeacher(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const cls = await one<{ teacher_id: string }>('SELECT teacher_id FROM classes WHERE id = $1', [id]);
    if (!cls || cls.teacher_id !== user.id) return reply.code(404).send({ error: '班级不存在' });
    const kd = await q(
      `SELECT u.display_name, r.name AS robot, ms.kd, ms.wins, ms.losses, ms.matches
         FROM class_members cm JOIN users u ON u.id = cm.student_id
         JOIN robots r ON r.owner_id = u.id JOIN matchmaking_stats ms ON ms.robot_id = r.id
        WHERE cm.class_id = $1 AND ms.matches > 0
        ORDER BY ms.kd DESC LIMIT 20`,
      [id],
    );
    const recent = await q(
      `SELECT m.id, m.created_at, m.outcome, mp.robot_name, mp.kills, mp.deaths, mp.kd_after, u.display_name
         FROM class_members cm JOIN users u ON u.id = cm.student_id
         JOIN match_participants mp ON mp.author_id = u.id
         JOIN matches m ON m.id = mp.match_id
        WHERE cm.class_id = $1 ORDER BY m.created_at DESC LIMIT 20`,
      [id],
    );
    const activity = await q(
      `SELECT u.display_name, COUNT(cs.id)::int AS submissions, MAX(cs.created_at) AS last_submit
         FROM class_members cm JOIN users u ON u.id = cm.student_id
         LEFT JOIN code_submissions cs ON cs.user_id = u.id
        WHERE cm.class_id = $1 GROUP BY u.display_name ORDER BY submissions DESC`,
      [id],
    );
    return { kd, recent, activity };
  });

  app.get('/me/assignments', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const rows = await q(
      `SELECT a.id, a.title, a.body, a.due_at, a.knowledge_points, a.published, c.name AS class_name,
              s.id AS submission_id, s.created_at AS submitted_at, s.note
         FROM assignments a
         JOIN classes c ON c.id = a.class_id
         JOIN class_members cm ON cm.class_id = c.id AND cm.student_id = $1
         LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = $1
        WHERE a.published ORDER BY a.due_at NULLS LAST`,
      [user.id],
    );
    return { assignments: rows };
  });

  app.post('/assignments/:id/submit', async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const schema = z.object({ versionId: z.string().uuid(), note: z.string().max(500).default('') });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: '提交参数错误' });
    const access = await one(
      `SELECT 1 AS x FROM assignments a JOIN class_members cm ON cm.class_id = a.class_id
        WHERE a.id = $1 AND cm.student_id = $2`,
      [id, user.id],
    );
    if (!access) return reply.code(403).send({ error: '不属于该任务' });
    const version = await one<{ id: string }>(
      `SELECT v.id FROM robot_versions v JOIN robots r ON r.id = v.robot_id
        WHERE v.id = $1 AND r.owner_id = $2`,
      [parsed.data.versionId, user.id],
    );
    if (!version) return reply.code(400).send({ error: '请选择自己已发布的版本' });
    await q(
      `INSERT INTO assignment_submissions (assignment_id, student_id, version_id, note)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (assignment_id, student_id)
       DO UPDATE SET version_id = $3, note = $4, created_at = now()`,
      [id, user.id, parsed.data.versionId, parsed.data.note],
    );
    return { ok: true };
  });
}
