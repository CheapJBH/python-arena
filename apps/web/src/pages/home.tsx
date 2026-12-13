import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, outcomeLabel, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { CountUp, DecryptedText } from '../components/motion';

interface Overview {
  stats: { robots: number; matches: number; wins: number; losses: number; kills: number; deaths: number };
  recent: Array<{ id: string; map_name: string; outcome: string; duration_ms: number; created_at: string; robot_name: string; kills: number; deaths: number; kd_after: number; is_ranked: boolean; side: string }>;
  versions: Array<{ version_text: string; published_at: string; name: string }>;
  progress: Array<{ topic: string; mastery: number }>;
  assignments: Array<{ id: string; title: string; due_at: string | null; class_name: string; knowledge_points: string[]; submitted: number | null }>;
}

const TOPICS: Record<string, string> = {
  variables: '变量与类型',
  control: '条件与循环',
  functions: '函数',
  collections: '列表与字典',
  classes: '类与对象',
  targeting: '目标选择',
  movement: '移动与路线',
  combat: '战斗决策',
  survival: '生存策略',
};

export function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Overview>('/me/overview').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="page"><div className="notice">{error}</div></div>;

  const s = data?.stats;
  const kd = s ? s.kills / Math.max(1, s.deaths) : 0;
  const winRate = s && s.wins + s.losses > 0 ? (s.wins / (s.wins + s.losses)) * 100 : 0;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="upper muted">OPERATOR / {user?.role === 'STUDENT' ? 'STUDENT' : 'TEACHER'}</div>
          <h1 style={{ marginTop: 10 }}>
            <DecryptedText text={user?.displayName ?? ''} /> <span className="muted" style={{ fontWeight: 400 }}>的作战台</span>
          </h1>
          <div className="sub">辅助等级 L{user?.pythonLevel} · 代码决定结果，等级只影响提示</div>
        </div>
        <div className="row gap-8">
          <button className="btn ghost" onClick={() => navigate('/arena')}>观战</button>
          <button className="btn" onClick={() => navigate('/workshop')}>写代码</button>
        </div>
      </header>

      {!data ? (
        <div className="skeleton" style={{ height: 96 }} />
      ) : (
        <div className="stat-row">
          <div className="stat"><div className="k">ROBOTS</div><div className="v"><CountUp value={s?.robots ?? 0} /></div></div>
          <div className="stat"><div className="k">MATCHES</div><div className="v"><CountUp value={s?.matches ?? 0} /></div></div>
          <div className="stat"><div className="k">WIN RATE</div><div className="v"><CountUp value={winRate} decimals={1} /><small>%</small></div></div>
          <div className="stat"><div className="k">KD</div><div className="v"><CountUp value={kd} decimals={2} /></div></div>
        </div>
      )}

      <div className="grid-2" style={{ marginTop: 32, alignItems: 'start' }}>
        <section>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
            <h2 style={{ fontSize: 18 }}>最近比赛</h2>
            <Link to="/matches" className="upper muted">全部 →</Link>
          </div>
          {data && data.recent.length === 0 && (
            <div className="empty">
              还没有比赛记录。<br />
              <button className="btn sm ghost" style={{ marginTop: 14 }} onClick={() => navigate('/arena')}>打第一场</button>
            </div>
          )}
          <div className="list">
            {data?.recent.map((m) => {
              const draw = m.outcome.includes('DRAW');
              const won = (m.side === 'RED' && m.outcome.includes('RED')) || (m.side === 'BLUE' && m.outcome.includes('BLUE'));
              const o = { text: draw ? '平' : won ? '胜' : '负', tone: draw ? 'mute' : won ? 'blue' : 'red' } as const;
              return (
                <Link key={m.id} to={`/matches/${m.id}`} className="list-item" style={{ gridTemplateColumns: '1fr auto auto' }}>
                  <div>
                    <div className="name">{m.robot_name}</div>
                    <div className="meta">{m.map_name} · {timeAgo(m.created_at)} {!m.is_ranked && '· 非排名'}</div>
                  </div>
                  <span className={`tag ${o.tone}`}>{o.text}</span>
                  <span className="mono muted" style={{ fontSize: 12 }}>{m.kills}/{m.deaths}</span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="stack gap-24">
          <div>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
              <h2 style={{ fontSize: 18 }}>学习进度</h2>
              <Link to="/docs" className="upper muted">文档 →</Link>
            </div>
            {data && data.progress.length === 0 ? (
              <div className="empty">完成任务或在 WORKSHOP 中提交代码后开始记录。</div>
            ) : (
              <div className="stack gap-12">
                {data?.progress.slice(0, 5).map((p) => (
                  <div key={p.topic}>
                    <div className="row" style={{ justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                      <span>{TOPICS[p.topic] ?? p.topic}</span>
                      <span className="mono muted">{p.mastery}%</span>
                    </div>
                    <div className="bar"><i style={{ width: `${p.mastery}%` }} /></div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
              <h2 style={{ fontSize: 18 }}>待办任务</h2>
            </div>
            {data && data.assignments.length === 0 && <div className="empty">暂无任务。</div>}
            <div className="list">
              {data?.assignments.map((a) => (
                <div key={a.id} className="list-item" style={{ gridTemplateColumns: '1fr auto' }}>
                  <div>
                    <div className="name" style={{ fontSize: 13 }}>{a.title}</div>
                    <div className="meta">{a.class_name} · {a.due_at ? new Date(a.due_at).toLocaleDateString('zh-CN') : '无截止'}</div>
                  </div>
                  <span className={`tag ${a.submitted ? 'solid' : ''}`}>{a.submitted ? '已提交' : '待完成'}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="row wrap" style={{ marginTop: 36, gap: 12, justifyContent: 'space-between', borderTop: '1px solid var(--line)', paddingTop: 18 }}>
        <span className="upper muted">已发布版本</span>
        <div className="row wrap gap-8">
          {data?.versions.map((v) => (
            <span key={`${v.name}-${v.version_text}`} className="tag">{v.name} {v.version_text}</span>
          ))}
          {data?.versions.length === 0 && <span className="muted" style={{ fontSize: 12 }}>还没有发布任何版本</span>}
        </div>
      </div>
    </div>
  );
}
