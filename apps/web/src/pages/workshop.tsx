import { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CHASSIS, normalizeLoadout } from '@arena/shared';
import type { ChassisId, Loadout } from '@arena/shared';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BattleStage } from '../battle/stage';
import type { Replay } from '../battle/playback';

const CodeEditor = lazy(() => import('../components/editor'));

interface Robot {
  id: string;
  name: string;
  chassis: ChassisId;
  draft_code: string;
  loadout: Loadout | null;
}

interface Template {
  name: string;
  title: string;
  desc: string;
  code: string;
}

interface CheckResult {
  ok: boolean;
  issues: Array<{ line: number; column: number; message: string; type: string; text?: string }>;
}

const ERROR_CN: Record<string, string> = {
  'invalid syntax': '语法错误：检查括号、冒号是否成对，语句是否完整',
  'unexpected indent': '缩进错误：这一行多了缩进',
  'unindent does not match': '缩进错误：缩进层级不一致',
  'expected an indented block': '缩进错误：if / def / for 下面需要缩进代码块',
  'unexpected EOF': '代码没有写完：可能缺少右括号或引号',
  'missing parentheses': '缺少右括号',
  'unterminated string': '字符串没有闭合：缺少引号',
  'invalid character': '出现非法字符：检查是否误输入中文标点',
  'cannot assign to': '不能给这个表达式赋值',
};

function translate(message: string): string {
  const lower = message.toLowerCase();
  const hit = Object.entries(ERROR_CN).find(([key]) => lower.includes(key));
  return hit ? `${hit[1]}（原始信息：${message}）` : message;
}


export default function Workshop() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, patch } = useAuth();
  const [robots, setRobots] = useState<Array<{ id: string; name: string; chassis: ChassisId; latest_version: string | null }>>([]);
  const [robot, setRobot] = useState<Robot | null>(null);
  const [code, setCode] = useState('');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [tab, setTab] = useState<'templates' | 'check' | 'publish'>('templates');
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [lite, setLite] = useState(() => window.matchMedia('(max-width: 900px)').matches);
  const [savedAt, setSavedAt] = useState<string>('');
  const [replay, setReplay] = useState<Replay | null>(null);
  const [training, setTraining] = useState(false);
  const dirty = useRef(false);
  const level = user?.pythonLevel ?? 3;

  useEffect(() => {
    api<{ robots: Array<{ id: string; name: string; chassis: ChassisId; latest_version: string | null }> }>('/robots')
      .then((res) => {
        setRobots(res.robots);
        if (!id && res.robots[0]) navigate(`/workshop/${res.robots[0].id}`, { replace: true });
      })
      .catch((e) => setErr(e.message));
    api<{ templates: Template[] }>('/templates').then((res) => setTemplates(res.templates)).catch(() => undefined);
  }, [id, navigate]);

  useEffect(() => {
    if (!id) return;
    setRobot(null);
    api<{ robot: Robot }>(`/robots/${id}`)
      .then((res) => {
        setRobot(res.robot);
        setCode(res.robot.draft_code);
        dirty.current = false;
      })
      .catch((e) => setErr(e.message));
  }, [id]);


  const saveDraft = useCallback(async () => {
    if (!id) return;
    try {
      await api(`/robots/${id}/draft`, { method: 'PUT', body: { code } });
      dirty.current = false;
      setSavedAt(new Date().toLocaleTimeString('zh-CN', { hour12: false }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : '保存失败');
    }
  }, [id, code]);

  useEffect(() => {
    if (!robot) return;
    const timer = window.setTimeout(() => {
      if (dirty.current) void saveDraft();
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [code, robot, saveDraft]);

  async function runCheck() {
    setBusy(true);
    setErr('');
    try {
      const res = await api<CheckResult>('/code/check', { method: 'POST', body: { code } });
      setCheck(res);
      const mod = await import("../lib/monaco"); mod.markIssues(res.issues.map((i) => ({ line: i.line, column: i.column, message: translate(i.message) })));
      setTab('check');
    } catch (e) {
      setErr(e instanceof Error ? e.message : '检查失败');
    } finally {
      setBusy(false);
    }
  }

  async function runFormat() {
    setBusy(true);
    try {
      const res = await api<{ ok: boolean; code: string; error?: string }>('/code/format', { method: 'POST', body: { code } });
      if (res.ok) {
        setCode(res.code);
        dirty.current = true;
        setMsg('已格式化');
      } else {
        setErr(res.error ?? '格式化失败');
      }
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!id) return;
    setBusy(true);
    setErr('');
    try {
      const chk = await api<CheckResult>('/code/check', { method: 'POST', body: { code } });
      if (!chk.ok) {
        setCheck(chk);
        setTab('check');
        const mod = await import("../lib/monaco"); mod.markIssues(chk.issues.map((i) => ({ line: i.line, column: i.column, message: translate(i.message) })));
        setErr('代码存在语法错误，修复后才能发布');
        return;
      }
      const res = await api<{ versionText: string }>(`/robots/${id}/publish`, { method: 'POST', body: { code, note } });
      setMsg(`已发布 ${res.versionText}`);
      setNote('');
      setTab('publish');
    } catch (e) {
      setErr(e instanceof Error ? e.message : '发布失败');
    } finally {
      setBusy(false);
    }
  }

  async function train() {
    if (!id) return;
    setBusy(true);
    setErr('');
    setTraining(true);
    try {
      await saveDraft();
      const res = await api<{ replay: Replay; failures?: Record<string, number>; outcome: string }>('/arena/training', {
        method: 'POST',
        body: { robotId: id },
      });
      setReplay(res.replay);
      if (res.failures && Object.keys(res.failures).length > 0) {
        setErr('训练场记录了 AI 运行错误，请检查代码');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : '训练失败');
    } finally {
      setBusy(false);
      setTraining(false);
    }
  }

  if (!id) {
    return (
      <div className="page">
        <header className="page-head"><h1>WORKSHOP</h1></header>
        <div className="empty">还没有机器人，先去创建一台。<button className="btn sm" style={{ marginLeft: 12 }} onClick={() => navigate('/robots')}>创建</button></div>
      </div>
    );
  }

  return (
    <div className="page wide" style={{ padding: '14px 16px 20px' }}>
      <div className="row wrap gap-12" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div className="row gap-8 wrap">
          <select className="input" style={{ height: 34, width: 'auto', minWidth: 160 }} value={id} onChange={(e) => navigate(`/workshop/${e.target.value}`)}>
            {robots.map((r) => (
              <option key={r.id} value={r.id}>{r.name} {r.latest_version ? `· ${r.latest_version}` : ''}</option>
            ))}
          </select>
          {robot && <span className="tag">{CHASSIS[robot.chassis].name}</span>}
          <span className={`tag ${savedAt ? 'solid' : ''}`}>{savedAt ? `已保存 ${savedAt}` : '未保存'}</span>
        </div>
        <div className="row wrap gap-8 ws-tools">
          <select className="input" style={{ height: 34, width: 'auto' }} value={level} onChange={(e) => patch({ pythonLevel: Number(e.target.value) }).catch(() => undefined)}>
            {[1, 2, 3, 4, 5].map((l) => (
              <option key={l} value={l}>辅助等级 L{l}</option>
            ))}
          </select>
          <button className="btn sm ghost" onClick={() => { dirty.current = true; runCheck(); }} disabled={busy}>检查</button>
          <button className="btn sm ghost" onClick={runFormat} disabled={busy}>格式化</button>
          <button className="btn sm ghost" onClick={train} disabled={busy || training}>{training ? '对战中…' : '训练场'}</button>
          <button className="btn sm ghost" onClick={() => setLite((v) => !v)}>{lite ? '加载编辑器' : '轻量模式'}</button>
          <button className="btn sm" onClick={publish} disabled={busy}>发布</button>
        </div>
      </div>

      {err && <div className="notice" style={{ marginBottom: 10, padding: '8px 12px', fontSize: 12 }}>{err}</div>}
      {msg && <div className="notice ok" style={{ marginBottom: 10, padding: '8px 12px', fontSize: 12 }}>{msg}</div>}

      <div className="row wrap gap-8 mono muted" style={{ fontSize: 11, marginBottom: 10 }}>
        <span>① 右侧「模板」选一个点应用</span>
        <span>→</span>
        <span>② 检查</span>
        <span>→</span>
        <span>③ 训练场试打</span>
        <span>→</span>
        <span>④ 发布</span>
      </div>

      <div className="workshop">
        <div className="editor-pane">
          {robot ? (
            lite ? (
              <textarea
                className="lite-editor"
                value={code}
                spellCheck={false}
                onChange={(e) => {
                  setCode(e.target.value);
                  dirty.current = true;
                }}
              />
            ) : (
              <Suspense fallback={<div className="skeleton" style={{ height: '100%' }} />}>
                <CodeEditor
                  value={code}
                  level={level}
                  onChange={(v) => {
                    setCode(v);
                    dirty.current = true;
                  }}
                />
              </Suspense>
            )
          ) : (
            <div className="skeleton" style={{ height: '100%' }} />
          )}
        </div>

        <aside className="side-pane">
          <div className="tabs">
            <button className={tab === 'templates' ? 'on' : ''} onClick={() => setTab('templates')}>模板</button>
            <button className={tab === 'check' ? 'on' : ''} onClick={() => setTab('check')}>诊断</button>
            <button className={tab === 'publish' ? 'on' : ''} onClick={() => setTab('publish')}>发布</button>
          </div>
          <div style={{ padding: 18 }}>
            {tab === 'templates' && (
              <div className="stack gap-12">
                <p className="muted" style={{ fontSize: 12, lineHeight: 1.7 }}>官方模板都是完整可运行的 AI。点击应用会覆盖当前编辑器内容。</p>
                {templates.map((t) => (
                  <div key={t.name} style={{ border: '1px solid var(--line)', padding: 12, background: '#fff' }}>
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>{t.title}</span>
                      <button className="btn sm ghost" onClick={() => { setCode(t.code); dirty.current = true; setMsg(`已载入 ${t.title}`); }}>应用</button>
                    </div>
                    <p className="muted" style={{ fontSize: 11, marginTop: 6 }}>{t.desc}</p>
                  </div>
                ))}
                {templates.length === 0 && <div className="empty">模板加载失败</div>}
              </div>
            )}
            {tab === 'check' && (
              <div className="stack gap-12">
                {!check && <div className="muted" style={{ fontSize: 12 }}>点击顶部「检查」运行真实的 Python 语法检查。</div>}
                {check?.ok && <div className="notice ok" style={{ fontSize: 12 }}>语法检查通过。</div>}
                {check?.issues.map((issue, i) => (
                  <div key={i} className="notice" style={{ fontSize: 12 }}>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--accent)' }}>{issue.type} · 第 {issue.line} 行</div>
                    <div style={{ marginTop: 6 }}>{translate(issue.message)}</div>
                    {issue.text && <pre className="mono" style={{ margin: '8px 0 0', fontSize: 11, color: 'var(--mute)', background: 'var(--paper-2)', padding: 8, overflow: 'auto' }}>{issue.text}</pre>}
                    <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>知识点：{issue.type === 'IndentationError' ? '缩进与代码块' : '语法与作用域'}</div>
                  </div>
                ))}
              </div>
            )}
            {tab === 'publish' && (
              <div className="stack gap-16">
                <p className="muted" style={{ fontSize: 12, lineHeight: 1.7 }}>
                  发布后创建一个不可变版本，比赛只引用版本。修改代码不会影响已完成的比赛。
                </p>
                <div className="field">
                  <label>版本说明</label>
                  <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="例如：提高撤退阈值，加入技能判断" />
                </div>
                <button className="btn wide" onClick={publish} disabled={busy}>发布新版本</button>
                <div className="muted" style={{ fontSize: 11, lineHeight: 1.7 }}>
                  当前辅助等级 L{level}。等级只影响提示密度，不影响机器人能力。
                </div>
                {robot && (
                  <div className="stack gap-8" style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }}>
                    <span className="upper muted">当前装备</span>
                    <span className="mono" style={{ fontSize: 11 }}>{robot.loadout ? normalizeLoadout(robot.loadout, robot.chassis).primary : '未配置'}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {replay && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(8,8,10,0.92)', zIndex: 100, overflow: 'auto', padding: '24px 16px' }}>
          <div style={{ maxWidth: 1000, margin: '0 auto' }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
              <span className="mono" style={{ color: '#e8e6df', fontSize: 12 }}>训练场 · DRAFT CODE</span>
              <button className="btn sm" onClick={() => setReplay(null)}>关闭</button>
            </div>
            <BattleStage replay={replay} />
          </div>
        </div>
      )}
    </div>
  );
}
