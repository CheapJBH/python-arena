import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CHASSIS, DEFAULT_LOADOUTS } from '@arena/shared';
import type { ChassisId, Loadout } from '@arena/shared';
import { api, timeAgo, ApiError } from '../lib/api';
import { LoadoutEditor } from '../components/loadout';

interface RobotRow {
  id: string;
  name: string;
  chassis: ChassisId;
  loadout: Loadout | null;
  rating: number | null;
  kd: number | null;
  kills: number | null;
  deaths: number | null;
  wins: number | null;
  losses: number | null;
  matches: number | null;
  provisional: boolean | null;
  latest_version: string | null;
  latest_published: string | null;
  updated_at: string;
}

const CHASSIS_IDS = Object.keys(CHASSIS) as ChassisId[];

export function Robots() {
  const navigate = useNavigate();
  const [robots, setRobots] = useState<RobotRow[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [chassis, setChassis] = useState<ChassisId>('ASSAULT');
  const [loadout, setLoadout] = useState<Loadout>(DEFAULT_LOADOUTS.ASSAULT);
  const [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [advanced, setAdvanced] = useState(false);

  const load = () => api<{ robots: RobotRow[] }>('/robots').then((res) => setRobots(res.robots)).catch((e) => setError(e.message));

  useEffect(() => {
    void load();
  }, []);

  function pickChassis(id: ChassisId) {
    setChassis(id);
    setLoadout(DEFAULT_LOADOUTS[id]);
  }

  async function create() {
    setBusy(true);
    setError('');
    setSuggestions([]);
    try {
      const res = await api<{ id: string }>('/robots', { method: 'POST', body: { name, chassis, loadout } });
      setCreating(false);
      setName('');
      navigate(`/workshop/${res.id}`);
    } catch (err) {
      const e = err as ApiError;
      setError(e.message);
      const payload = e.payload as { suggestions?: string[] } | null;
      if (payload?.suggestions) setSuggestions(payload.suggestions);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="upper muted">FLEET</div>
          <h1 style={{ marginTop: 8 }}>我的机器人</h1>
          <div className="sub">每台独立版本、独立 KD，可以建多台</div>
        </div>
        <button className="btn" onClick={() => setCreating(true)}>新建机器人</button>
      </header>

      {!robots && <div className="skeleton" style={{ height: 200 }} />}

      {robots && robots.length === 0 && (
        <div className="empty">
          还没有机器人。<br />
          <button className="btn sm" style={{ marginTop: 14 }} onClick={() => setCreating(true)}>创建第一台</button>
        </div>
      )}

      {robots && robots.length > 0 && (
        <div className="list">
          {robots.map((r) => {
            const total = (r.wins ?? 0) + (r.losses ?? 0);
            const wr = total > 0 ? ((r.wins ?? 0) / total) * 100 : 0;
            return (
              <Link key={r.id} to={`/robots/${r.id}`} className="list-item robot-row">
                <div style={{ minWidth: 0 }}>
                  <div className="name">{r.name}</div>
                  <div className="meta">
                    {CHASSIS[r.chassis].name} · {r.latest_version ?? '未发布'} · {r.matches ?? 0} 场 · {wr.toFixed(0)}% 胜 · KD {(r.kd ?? 0).toFixed(2)}
                  </div>
                </div>
                <span className={`tag ${r.provisional ? '' : 'solid'}`}>{r.provisional ? '定级中' : `R ${Math.round(r.rating ?? 1000)}`}</span>
              </Link>
            );
          })}
        </div>
      )}

      {creating && (
        <div className="modal-back" onClick={(e) => e.target === e.currentTarget && setCreating(false)}>
          <div className="modal">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 18 }}>
              <h3 style={{ margin: 0 }}>新建机器人</h3>
              <button className="btn sm ghost" onClick={() => setCreating(false)}>关闭</button>
            </div>
            <div className="stack gap-16">
              <div className="field">
                <label>名称 · 全平台唯一</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如 NIGHTFALL" maxLength={20} />
              </div>
              <div>
                <div className="upper muted" style={{ marginBottom: 8 }}>底盘</div>
                <div className="row wrap gap-4">
                  {CHASSIS_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => pickChassis(id)}
                      className="tag"
                      style={{ height: 34, padding: '0 12px', cursor: 'pointer', background: chassis === id ? 'var(--ink)' : 'transparent', color: chassis === id ? 'var(--paper)' : 'var(--mute)', borderColor: chassis === id ? 'var(--ink)' : 'var(--line)' }}
                    >
                      {CHASSIS[id].name} · {CHASSIS[id].hp}HP
                    </button>
                  ))}
                </div>
                <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>{CHASSIS[chassis].desc}</div>
              </div>
              <button
                type="button"
                className="row gap-8"
                onClick={() => setAdvanced((v) => !v)}
                style={{ border: '1px solid var(--line)', background: 'transparent', padding: '10px 12px', cursor: 'pointer', justifyContent: 'space-between', fontSize: 12 }}
              >
                <span>装备细节（可选）</span>
                <span className="mono muted" style={{ fontSize: 11 }}>{advanced ? '收起' : '默认配置'}</span>
              </button>
              {advanced && <LoadoutEditor value={loadout} onChange={setLoadout} chassis={chassis} />}
              {!advanced && <p className="muted" style={{ fontSize: 11 }}>不展开就用推荐配置，创建后还能改。</p>}
              {error && <div className="error-text">{error}</div>}
              {suggestions.length > 0 && (
                <div className="row wrap gap-4">
                  <span className="muted" style={{ fontSize: 12 }}>可用名称：</span>
                  {suggestions.map((s) => (
                    <button key={s} className="tag" style={{ cursor: 'pointer' }} onClick={() => setName(s)}>{s}</button>
                  ))}
                </div>
              )}
              <button className="btn wide" onClick={create} disabled={busy || name.trim().length < 2}>{busy ? '创建中…' : '创建并进入工作台'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
