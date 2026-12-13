import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CHASSIS, normalizeLoadout } from '@arena/shared';
import type { ChassisId, Loadout } from '@arena/shared';
import { api, timeAgo } from '../lib/api';
import { LoadoutEditor } from '../components/loadout';

interface Robot {
  id: string;
  name: string;
  chassis: ChassisId;
  draft_code: string;
  loadout: Loadout | null;
  rating: number;
  kd: number;
  kills: number;
  deaths: number;
  wins: number;
  losses: number;
  draws: number;
  matches: number;
  provisional: boolean;
  draft_config?: Partial<Loadout> | null;
}

interface Version {
  id: string;
  seq: number;
  version_text: string;
  note: string;
  code_hash: string;
  published_at: string;
  code_size: string;
}

export function RobotDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [robot, setRobot] = useState<Robot | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [loadout, setLoadout] = useState<Loadout | null>(null);
  const [name, setName] = useState('');
  const [chassis, setChassis] = useState<ChassisId>('ASSAULT');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!id) return;
    try {
      const res = await api<{ robot: Robot; versions: Version[] }>(`/robots/${id}`);
      setRobot(res.robot);
      setVersions(res.versions);
      const lo = normalizeLoadout(res.robot.loadout ?? res.robot.draft_config ?? null, res.robot.chassis);
      setLoadout(lo);
      setName(res.robot.name);
      setChassis(res.robot.chassis);
    } catch (e) {
      setErr(e instanceof Error ? e.message : '加载失败');
    }
  }

  useEffect(() => {
    void load();
  }, [id]);

  async function save() {
    if (!id || !loadout) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await api(`/robots/${id}`, { method: 'PATCH', body: { name, chassis, loadout } });
      setMsg('已保存');
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!id) return;
    if (!window.confirm('删除后比赛记录会保留但机器人不可恢复，确定？')) return;
    try {
      await api(`/robots/${id}`, { method: 'DELETE' });
      navigate('/robots');
    } catch (e) {
      setErr(e instanceof Error ? e.message : '删除失败');
    }
  }

  if (!robot) {
    return <div className="page"><div className="skeleton" style={{ height: 300 }} /></div>;
  }

  const total = robot.wins + robot.losses;
  const wr = total > 0 ? (robot.wins / total) * 100 : 0;

  return (
    <div className="page">
      <header className="page-head">
        <div style={{ minWidth: 0 }}>
          <Link to="/robots" className="upper muted">← MY ROBOTS</Link>
          <h1 style={{ marginTop: 10 }}>{robot.name}</h1>
          <div className="sub">{CHASSIS[robot.chassis].name} · {robot.provisional ? '定级中' : `RATING ${Math.round(robot.rating)}`}</div>
        </div>
        <div className="row wrap gap-8">
          <button className="btn ghost" onClick={() => navigate(`/workshop/${robot.id}`)}>打开工作台</button>
          <button className="btn" onClick={() => navigate(`/arena?robot=${robot.id}`)}>开始对战</button>
        </div>
      </header>

      <div className="stat-row" style={{ marginBottom: 28 }}>
        <div className="stat"><div className="k">MATCHES</div><div className="v">{robot.matches}</div></div>
        <div className="stat"><div className="k">WIN RATE</div><div className="v">{wr.toFixed(0)}<small>%</small></div></div>
        <div className="stat"><div className="k">KD</div><div className="v">{robot.kd.toFixed(2)}</div></div>
        <div className="stat"><div className="k">KILLS / DEATHS</div><div className="v" style={{ fontSize: 22 }}>{robot.kills}<span className="muted"> / </span>{robot.deaths}</div></div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="panel">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 18 }}>
            <h2 style={{ fontSize: 16 }}>机体与装备</h2>
            <button className="btn sm" onClick={save} disabled={busy}>{busy ? '保存中…' : '保存修改'}</button>
          </div>
          <div className="stack gap-16">
            <div className="field">
              <label>名称</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} />
            </div>
            <div>
              <div className="upper muted" style={{ marginBottom: 8 }}>底盘</div>
              <div className="row wrap gap-4">
                {(Object.keys(CHASSIS) as ChassisId[]).map((cid) => (
                  <button key={cid} type="button" className="tag" onClick={() => setChassis(cid)}
                    style={{ height: 32, padding: '0 10px', cursor: 'pointer', background: chassis === cid ? 'var(--ink)' : 'transparent', color: chassis === cid ? 'var(--paper)' : 'var(--mute)' }}>
                    {CHASSIS[cid].name}
                  </button>
                ))}
              </div>
            </div>
            {loadout && <LoadoutEditor value={loadout} onChange={setLoadout} chassis={chassis} />}
            {msg && <div className="notice ok">{msg}</div>}
            {err && <div className="error-text">{err}</div>}
            <button className="btn danger sm" onClick={remove} style={{ alignSelf: 'flex-start' }}>删除机器人</button>
          </div>
        </section>

        <section>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
            <h2 style={{ fontSize: 16 }}>版本历史</h2>
            <span className="upper muted">{versions.length} 个版本</span>
          </div>
          <div className="list">
            {versions.map((v) => (
              <div key={v.id} className="list-item" style={{ gridTemplateColumns: 'auto 1fr auto' }}>
                <span className="tag solid" style={{ fontFamily: 'var(--font-mono)' }}>{v.version_text}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13 }}>{v.note || '无版本说明'}</div>
                  <div className="meta mono">{v.code_hash} · {Number(v.code_size)} 字节</div>
                </div>
                <span className="meta">{timeAgo(v.published_at)}</span>
              </div>
            ))}
            {versions.length === 0 && <div className="empty">还没有发布版本，先在 WORKSHOP 里发布。</div>}
          </div>
          <div className="notice warn" style={{ marginTop: 18, fontSize: 12 }}>
            已发布版本不可修改。修改代码后需要重新发布，旧比赛仍然锁定旧版本。
          </div>
        </section>
      </div>
    </div>
  );
}
