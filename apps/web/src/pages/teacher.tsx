import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, timeAgo } from '../lib/api';

interface ClassRow {
  id: string;
  name: string;
  join_code: string;
  students: number;
  created_at: string;
}

interface Student {
  id: string;
  display_name: string;
  username: string;
  python_level: number;
  robots: number;
  matches: number;
  wins: number;
  kd: number;
}

interface Assignment {
  id: string;
  title: string;
  due_at: string | null;
  published: boolean;
  knowledge_points: string[];
  submissions: number;
  total: number;
}

interface OverviewData {
  kd: Array<{ display_name: string; robot: string; kd: number; wins: number; losses: number; matches: number }>;
  recent: Array<{ id: string; created_at: string; outcome: string; robot_name: string; kills: number; deaths: number; display_name: string }>;
  activity: Array<{ display_name: string; submissions: number; last_submit: string | null }>;
}

export function Teacher() {
  const { classId } = useParams<{ classId?: string }>();
  const navigate = useNavigate();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [name, setName] = useState('');
  const [detail, setDetail] = useState<{ class: { id: string; name: string; join_code: string }; students: Student[]; assignments: Assignment[] } | null>(null);
  const [newStudent, setNewStudent] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskBody, setTaskBody] = useState('');
  const [taskPoints, setTaskPoints] = useState('');
  const [due, setDue] = useState('');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<'students' | 'assignments' | 'observe'>('students');

  const loadClasses = useCallback(() => {
    api<{ classes: ClassRow[] }>('/teacher/classes').then((res) => setClasses(res.classes)).catch((e) => setErr(e.message));
  }, []);

  const loadDetail = useCallback(() => {
    if (!classId) return;
    api<{ class: { id: string; name: string; join_code: string }; students: Student[]; assignments: Assignment[] }>(`/teacher/classes/${classId}`)
      .then((res) => setDetail(res))
      .catch((e) => setErr(e.message));
    api<OverviewData>(`/teacher/classes/${classId}/overview`)
      .then((res) => setOverview(res))
      .catch(() => undefined);
  }, [classId]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    if (classId) loadDetail();
  }, [classId, loadDetail]);

  async function createClass() {
    if (!name.trim()) return;
    try {
      const res = await api<{ id: string }>('/teacher/classes', { method: 'POST', body: { name: name.trim() } });
      setName('');
      loadClasses();
      navigate(`/teacher/${res.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : '创建失败');
    }
  }

  async function addStudent() {
    if (!classId || !newStudent.trim()) return;
    try {
      await api(`/teacher/classes/${classId}/members`, { method: 'POST', body: { username: newStudent.trim() } });
      setNewStudent('');
      loadDetail();
    } catch (e) {
      setErr(e instanceof Error ? e.message : '添加失败');
    }
  }

  async function createTask() {
    if (!classId || !taskTitle.trim()) return;
    try {
      await api('/teacher/assignments', {
        method: 'POST',
        body: {
          classId,
          title: taskTitle.trim(),
          body: taskBody,
          knowledgePoints: taskPoints.split(/[,，\s]+/).filter(Boolean),
          dueAt: due ? new Date(due).toISOString() : null,
          publish: true,
        },
      });
      setTaskTitle('');
      setTaskBody('');
      setTaskPoints('');
      setDue('');
      loadDetail();
    } catch (e) {
      setErr(e instanceof Error ? e.message : '创建失败');
    }
  }

  async function togglePublish(a: Assignment) {
    try {
      await api(`/teacher/assignments/${a.id}`, { method: 'PATCH', body: { published: !a.published } });
      loadDetail();
    } catch (e) {
      setErr(e instanceof Error ? e.message : '操作失败');
    }
  }

  if (!classId) {
    return (
      <div className="page">
        <header className="page-head">
          <div>
            <div className="upper muted">TEACHER WORKSPACE</div>
            <h1 style={{ marginTop: 8 }}>班级</h1>
            <div className="sub">创建班级、邀请学生、布置编程任务并观察学习进度</div>
          </div>
        </header>
        {err && <div className="notice">{err}</div>}
        <div className="row gap-8" style={{ marginBottom: 24 }}>
          <input className="input" placeholder="新班级名称" value={name} onChange={(e) => setName(e.target.value)} style={{ maxWidth: 260 }} />
          <button className="btn" onClick={createClass}>创建班级</button>
        </div>
        <div className="list">
          {classes.map((c) => (
            <Link key={c.id} to={`/teacher/${c.id}`} className="list-item" style={{ gridTemplateColumns: '1fr auto auto' }}>
              <div>
                <div className="name">{c.name}</div>
                <div className="meta">创建于 {timeAgo(c.created_at)}</div>
              </div>
              <span className="mono muted" style={{ fontSize: 12 }}>{c.students} 名学生</span>
              <span className="tag">加入码 {c.join_code}</span>
            </Link>
          ))}
          {classes.length === 0 && <div className="empty">还没有班级</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Link to="/teacher" className="upper muted">← CLASSES</Link>
          <h1 style={{ marginTop: 8 }}>{detail?.class.name ?? '加载中'}</h1>
          <div className="sub">加入码 <span className="mono">{detail?.class.join_code}</span> · 学生注册后由你添加进班级</div>
        </div>
        <div className="row gap-8">
          <input className="input" placeholder="学生用户名" value={newStudent} onChange={(e) => setNewStudent(e.target.value)} style={{ width: 180 }} />
          <button className="btn sm" onClick={addStudent}>加入班级</button>
        </div>
      </header>

      {err && <div className="notice" style={{ marginBottom: 16 }}>{err}</div>}

      <div className="tabs" style={{ marginBottom: 20 }}>
        <button className={tab === 'students' ? 'on' : ''} onClick={() => setTab('students')}>学生</button>
        <button className={tab === 'assignments' ? 'on' : ''} onClick={() => setTab('assignments')}>任务</button>
        <button className={tab === 'observe' ? 'on' : ''} onClick={() => setTab('observe')}>竞技观察</button>
      </div>

      {tab === 'students' && (
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>学生</th><th>用户名</th><th>L</th><th>机器人</th><th>场次</th><th>胜</th><th>KD</th></tr></thead>
            <tbody>
              {detail?.students.map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 600 }}>{s.display_name}</td>
                  <td className="mono muted">{s.username}</td>
                  <td className="mono">{s.python_level}</td>
                  <td className="mono">{s.robots}</td>
                  <td className="mono">{s.matches}</td>
                  <td className="mono">{s.wins}</td>
                  <td className="mono">{Number(s.kd).toFixed(2)}</td>
                </tr>
              ))}
              {detail?.students.length === 0 && <tr><td colSpan={7} className="muted">还没有学生，输入用户名添加</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'assignments' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="panel stack gap-12">
            <h2 style={{ fontSize: 15 }}>布置任务</h2>
            <input className="input" placeholder="任务标题" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
            <textarea className="input" rows={4} placeholder="任务说明" value={taskBody} onChange={(e) => setTaskBody(e.target.value)} />
            <input className="input" placeholder="知识点，逗号分隔，例如：循环, 函数" value={taskPoints} onChange={(e) => setTaskPoints(e.target.value)} />
            <div className="field">
              <label>截止时间</label>
              <input className="input" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
            <button className="btn" onClick={createTask}>发布任务</button>
          </div>
          <div className="list">
            {detail?.assignments.map((a) => (
              <div key={a.id} className="list-item" style={{ gridTemplateColumns: '1fr auto auto' }}>
                <div>
                  <div className="name" style={{ fontSize: 13 }}>{a.title}</div>
                  <div className="meta">{a.due_at ? `截止 ${new Date(a.due_at).toLocaleDateString('zh-CN')}` : '无截止'} · {a.knowledge_points.join(' / ') || '通用'}</div>
                </div>
                <span className="mono muted" style={{ fontSize: 11 }}>{a.submissions}/{a.total}</span>
                <button className={`tag ${a.published ? 'solid' : ''}`} style={{ cursor: 'pointer' }} onClick={() => togglePublish(a)}>{a.published ? '已发布' : '草稿'}</button>
              </div>
            ))}
            {detail?.assignments.length === 0 && <div className="empty">还没有任务</div>}
          </div>
        </div>
      )}

      {tab === 'observe' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div>
            <h2 style={{ fontSize: 15, marginBottom: 12 }}>KD 分布</h2>
            <table className="table">
              <thead><tr><th>学生</th><th>机器人</th><th>KD</th><th>W/L</th></tr></thead>
              <tbody>
                {overview?.kd.map((k, i) => (
                  <tr key={i}><td>{k.display_name}</td><td className="mono" style={{ fontSize: 12 }}>{k.robot}</td><td className="mono">{Number(k.kd).toFixed(2)}</td><td className="mono">{k.wins}/{k.losses}</td></tr>
                ))}
                {(!overview || overview.kd.length === 0) && <tr><td colSpan={4} className="muted">暂无比赛数据</td></tr>}
              </tbody>
            </table>
          </div>
          <div>
            <h2 style={{ fontSize: 15, marginBottom: 12 }}>最近活动</h2>
            <div className="list">
              {overview?.recent.map((r) => (
                <div key={r.id} className="list-item" style={{ gridTemplateColumns: '1fr auto' }}>
                  <div>
                    <div style={{ fontSize: 13 }}>{r.display_name} · {r.robot_name}</div>
                    <div className="meta">{timeAgo(r.created_at)} · {r.kills}/{r.deaths}</div>
                  </div>
                  <span className="tag">{r.outcome}</span>
                </div>
              ))}
              {(!overview || overview.recent.length === 0) && <div className="empty">暂无记录</div>}
            </div>
            <h2 style={{ fontSize: 15, margin: '24px 0 12px' }}>提交活跃度</h2>
            <div className="list">
              {overview?.activity.map((a) => (
                <div key={a.display_name} className="list-item" style={{ gridTemplateColumns: '1fr auto' }}>
                  <span style={{ fontSize: 13 }}>{a.display_name}</span>
                  <span className="mono muted" style={{ fontSize: 11 }}>{a.submissions} 次提交 · {timeAgo(a.last_submit)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
