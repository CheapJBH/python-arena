import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, clock, outcomeLabel, winnerName } from '../lib/api';
import { BattleStage } from '../battle/stage';
import type { Replay } from '../battle/playback';
import { ChassisMark } from '../components/chassis-mark';

interface RobotRow {
  id: string;
  name: string;
  chassis: string;
  latest_version: string | null;
  kd: number | null;
  matches: number | null;
}

interface BattleResponse {
  matchId: string | null;
  outcome: string | null;
  durationMs: number;
  isRanked: boolean;
  replay: Replay;
  opponent?: { name: string; author: string; isSystem: boolean; rating: number };
  failures?: Record<string, number>;
}

interface PublicBattle {
  id: string;
  map_name: string;
  outcome: string;
  duration_ms: number;
  created_at: string;
  red_name: string | null;
  blue_name: string | null;
  red_chassis: string | null;
  blue_chassis: string | null;
  red_weapon: string | null;
  blue_weapon: string | null;
}

export function Arena() {
  const { matchId } = useParams<{ matchId?: string }>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [robots, setRobots] = useState<RobotRow[]>([]);
  const [robotId, setRobotId] = useState(params.get('robot') ?? '');
  const [mode, setMode] = useState<'ranked' | 'training'>('ranked');
  const [tab, setTab] = useState<'fight' | 'watch'>('fight');
  const [source, setSource] = useState<'fight' | 'watch' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [battle, setBattle] = useState<BattleResponse | null>(null);
  const [publicBattles, setPublicBattles] = useState<PublicBattle[]>([]);
  const [ranking, setRanking] = useState<Array<{ id: string; name: string; kd: number; matches: number; is_system: boolean }>>([]);
  const [autoNext, setAutoNext] = useState(true);
  const [countdown, setCountdown] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const autoNextRef = useRef(autoNext);

  useEffect(() => {
    api<{ robots: RobotRow[] }>('/robots')
      .then((res) => {
        setRobots(res.robots);
        if (!params.get('robot') && res.robots[0]) setRobotId(res.robots[0].id);
      })
      .catch((e) => setError(e.message));
    api<{ battles: PublicBattle[] }>('/battles/public')
      .then((res) => setPublicBattles(res.battles))
      .catch(() => undefined);
    api<{ byKd: Array<{ id: string; name: string; kd: number; matches: number; is_system: boolean }> }>('/rankings')
      .then((res) => setRanking(res.byKd.slice(0, 8)))
      .catch(() => undefined);
  }, [params]);

  useEffect(() => {
    autoNextRef.current = autoNext;
  }, [autoNext]);

  useEffect(() => {
    if (tab !== 'watch' || battle) return;
    const timer = window.setInterval(() => {
      api<{ battles: PublicBattle[] }>('/battles/public')
        .then((res) => setPublicBattles(res.battles))
        .catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [tab, battle]);

  useEffect(() => {
    if (!matchId) return;
    setLoading(true);
    setTab('watch');
    setSource('watch');
    Promise.all([
      api<{ replay: Replay }>(`/matches/${matchId}/replay`),
      api<{ match: { outcome: string; is_ranked: boolean; duration_ms: number } }>(`/matches/${matchId}`).catch(() => null),
    ])
      .then(([replayRes, matchRes]) => {
        setBattle({
          matchId,
          outcome: matchRes?.match.outcome ?? null,
          durationMs: replayRes.replay.durationMs,
          isRanked: matchRes?.match.is_ranked ?? false,
          replay: replayRes.replay,
        });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [matchId]);

  const fight = useCallback(async (random = false) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setCountdown(null);
    setError('');
    setLoading(true);
    setSource(random ? 'watch' : 'fight');
    try {
      const res = random
        ? await api<BattleResponse>('/arena/random', { method: 'POST' })
        : await api<BattleResponse>('/arena/battle', { method: 'POST', body: { robotId, training: mode === 'training' } });
      setBattle(res);
      if (res.matchId) navigate(`/arena/${res.matchId}`, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : '对战失败');
    } finally {
      setLoading(false);
    }
  }, [robotId, mode, navigate]);

  const onFinished = useCallback(() => {
    if (!autoNextRef.current) return;
    if (mode === 'training') return;
    if (source === 'watch') return;
    setCountdown(6);
  }, [mode, source]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      void fight(false);
      return;
    }
    const t = window.setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [countdown, fight]);

  const result = battle?.outcome ? outcomeLabel(battle.outcome) : null;

  function renderBattle() {
    if (!battle) return null;
    return (
      <div className="arena-layout">
        <div>
          <BattleStage
            replay={battle.replay}
            onFinished={onFinished}
            autoNext={autoNext && source === 'fight' && mode === 'ranked'}
            onNext={() => fight(false)}
            seekable={source === 'watch'}
          />
          {countdown !== null && autoNext && (
            <div className="row" style={{ justifyContent: 'space-between', padding: '10px 0' }}>
              <span className="muted" style={{ fontSize: 12 }}>{countdown} 秒后自动开始下一场</span>
              <button className="btn sm ghost" onClick={() => setCountdown(null)}>取消</button>
            </div>
          )}
        </div>
        <aside className="stack gap-16">
          <div className="panel">
            <div className="upper muted" style={{ marginBottom: 12 }}>本场信息</div>
            <div className="stack gap-8 mono" style={{ fontSize: 12 }}>
              <Row k="地图" v={battle.replay.map} />
              <Row k="阵容" v={battle.replay.fighters.map((f) => f.name).join(' vs ')} />
              <Row k="时长" v={clock(battle.durationMs / 1000)} />
              <Row k="结果" v={winnerName(battle.replay.fighters, battle.outcome)} />
              <Row k="类型" v={battle.replay.fighters.every((f) => f.isSystem) ? '公开对战' : battle.isRanked ? '正式排名' : battle.matchId ? '训练记录' : '随机观战'} />
              {battle.opponent && <Row k="对手" v={`${battle.opponent.name}${battle.opponent.isSystem ? ' · SYSTEM' : ''}`} />}
            </div>
          </div>
          {source === 'fight' && (
            <div className="panel">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="upper muted">自动下一场</span>
                <button className={`tag ${autoNext ? 'solid' : ''}`} onClick={() => setAutoNext((v) => !v)} style={{ cursor: 'pointer' }}>
                  {autoNext ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          )}
          <div className="panel">
            <div className="upper muted" style={{ marginBottom: 8 }}>参战机体</div>
            {battle.replay.fighters.map((f) => (
              <div key={f.robotId} className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                <span style={{ fontSize: 12 }}>{f.name}</span>
                <span className="mono muted" style={{ fontSize: 10 }}>{f.side} · {f.versionText}</span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    );
  }

  return (
    <div className="page wide" style={{ padding: '10px 12px 28px' }}>
      <div className="row wrap gap-12 arena-head" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <div>
          <div className="upper muted">ARENA</div>
          <h1 style={{ fontSize: 24, marginTop: 4 }}>竞技场</h1>
        </div>
        <div className="tabs" style={{ borderBottom: 0 }}>
          <button className={tab === 'fight' ? 'on' : ''} onClick={() => setTab('fight')}>对战</button>
          <button className={tab === 'watch' ? 'on' : ''} onClick={() => setTab('watch')}>观战</button>
        </div>
      </div>

      {error && <div className="notice" style={{ marginBottom: 12 }}>{error}</div>}

      {tab === 'fight' && (
        <>
          <div className="row wrap gap-8 arena-tools" style={{ marginBottom: 12 }}>
            <select className="input" style={{ height: 34, width: 'auto', minWidth: 170 }} value={robotId} onChange={(e) => setRobotId(e.target.value)}>
              {robots.map((r) => (
                <option key={r.id} value={r.id}>{r.name} {r.matches ? `· ${r.matches}场` : ''}</option>
              ))}
            </select>
            <div className="seg">
              <button className={mode === 'ranked' ? 'on' : ''} onClick={() => setMode('ranked')}>正式匹配</button>
              <button className={mode === 'training' ? 'on' : ''} onClick={() => setMode('training')}>训练场</button>
            </div>
            <button className="btn sm" onClick={() => fight(false)} disabled={loading || !robotId}>{loading ? '结算中…' : '开始对战'}</button>
          </div>

          {loading && source === 'fight' && (
            <div className="arena-stage" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ textAlign: 'center', color: '#8b8a84' }}>
                <div className="mono" style={{ fontSize: 12, letterSpacing: '0.18em' }}>SIMULATING</div>
                <div style={{ marginTop: 10, fontSize: 13 }}>正在结算…</div>
              </div>
            </div>
          )}

          {!loading && source === 'fight' && battle && renderBattle()}

          {!loading && source !== 'fight' && (
            <div className="empty" style={{ padding: 48 }}>
              选一台机器人，点「开始对战」。<br />
              <span className="muted" style={{ fontSize: 12 }}>正式匹配按 KD 找对手，对方不需要在线。</span>
            </div>
          )}
        </>
      )}

      {tab === 'watch' && (
        <>
          <div className="row wrap gap-8" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            {source === 'watch' && battle ? (
              <button
                className="btn sm ghost"
                onClick={() => {
                  setBattle(null);
                  setSource(null);
                  navigate('/arena', { replace: true });
                }}
              >
                ← 返回列表
              </button>
            ) : (
              <span className="upper muted">公开对战 · {publicBattles.length}</span>
            )}
            <button className="btn sm ghost" onClick={() => fight(true)} disabled={loading}>随机来一场</button>
          </div>

          {loading && source === 'watch' && (
            <div className="arena-stage" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="mono" style={{ color: '#8b8a84', fontSize: 12, letterSpacing: '0.18em' }}>SIMULATING</div>
            </div>
          )}

          {!loading && source === 'watch' && battle && renderBattle()}

          {!loading && source !== 'watch' && (
            <div className="list">
              {publicBattles.map((b) => {
                const o = outcomeLabel(b.outcome);
                return (
                  <div
                    key={b.id}
                    className="list-item watch-row"
                    role="button"
                    tabIndex={0}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate(`/arena/${b.id}`)}
                    onKeyDown={(e) => e.key === 'Enter' && navigate(`/arena/${b.id}`)}
                  >
                    <div className="row gap-8" style={{ minWidth: 0, justifyContent: 'space-between' }}>
                      <ChassisMark chassis={b.red_chassis} side="RED" />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="name">
                          {b.red_name ?? 'RED'} <span className="muted" style={{ fontWeight: 400 }}>vs</span> {b.blue_name ?? 'BLUE'}
                          {(/^(ACE|VIPER|NOVA)-/.test(b.red_name ?? '') || /^(ACE|VIPER|NOVA)-/.test(b.blue_name ?? '')) && (
                            <span className="tag" style={{ marginLeft: 6, height: 17, fontSize: 9 }}>ELITE</span>
                          )}
                        </div>
                        <div className="meta">{b.map_name} · {Math.round(b.duration_ms / 1000)} 秒</div>
                      </div>
                      <ChassisMark chassis={b.blue_chassis} side="BLUE" />
                    </div>
                    <span className={`tag ${o.tone}`}>{winnerName([{ name: b.red_name ?? 'RED', side: 'RED' }, { name: b.blue_name ?? 'BLUE', side: 'BLUE' }], b.outcome)}</span>
                    <span className="mono muted watch-go" style={{ fontSize: 11 }}>观看 →</span>
                  </div>
                );
              })}
              {publicBattles.length === 0 && <div className="empty">还没有公开对战。</div>}
            </div>
          )}

          {ranking.length > 0 && (
            <section style={{ marginTop: 26 }}>
              <div className="upper muted" style={{ marginBottom: 10 }}>KD 排行榜</div>
              <div className="list">
                {ranking.map((r, i) => (
                  <div key={r.id} className="list-item" style={{ gridTemplateColumns: '28px minmax(0,1fr) auto auto' }}>
                    <span className="mono muted" style={{ fontSize: 11 }}>{String(i + 1).padStart(2, '0')}</span>
                    <Link to={`/bots/${r.id}`} style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', borderBottom: '1px solid var(--line)', justifySelf: 'start' }}>
                      {r.name}
                      {r.is_system && <span className="tag" style={{ marginLeft: 6, height: 16, fontSize: 9 }}>SYS</span>}
                    </Link>
                    <span className="mono" style={{ fontSize: 12 }}>KD {Number(r.kd).toFixed(2)}</span>
                    <span className="mono muted" style={{ fontSize: 11 }}>{r.matches} 场</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
      <span className="muted">{k}</span>
      <span style={{ textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '62%' }}>{v}</span>
    </div>
  );
}
