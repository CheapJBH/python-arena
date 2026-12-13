import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, clock, winnerName, timeAgo } from '../lib/api';
import { BattleStage } from '../battle/stage';
import type { Replay } from '../battle/playback';

interface Participant {
  robot_id: string;
  robot_name: string;
  author_name: string;
  version_text: string;
  side: string;
  hp_left: number;
  hp_max: number;
  damage_dealt: number;
  kills: number;
  deaths: number;
  survived: boolean;
  kd_before: number;
  kd_after: number;
}

interface Match {
  id: string;
  map_name: string;
  outcome: string;
  duration_ms: number;
  created_at: string;
  is_ranked: boolean;
  engine_version: string;
  seed: number;
  participants: Participant[];
}

export function MatchDetail() {
  const { id } = useParams<{ id: string }>();
  const [match, setMatch] = useState<Match | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [replay, setReplay] = useState<Replay | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    api<{ match: Match; participants: Participant[] }>(`/matches/${id}`)
      .then((res) => {
        setMatch(res.match);
        setParticipants(res.participants);
      })
      .catch((e) => setError(e.message));
    api<{ replay: Replay }>(`/matches/${id}/replay`)
      .then((res) => setReplay(res.replay))
      .catch(() => undefined);
  }, [id]);

  if (error) return <div className="page"><div className="notice">{error}</div></div>;
  if (!match) return <div className="page"><div className="skeleton" style={{ height: 380 }} /></div>;

  const outcome = winnerName(participants.map((p) => ({ name: p.robot_name, side: p.side })), match.outcome);

  return (
    <div className="page wide" style={{ padding: '20px 20px 40px' }}>
      <div className="row wrap" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <Link to="/matches" className="upper muted">← HISTORY</Link>
          <h1 style={{ fontSize: 26, marginTop: 8 }}>战斗回放</h1>
          <div className="mono muted" style={{ fontSize: 11, marginTop: 4 }}>
            {match.map_name} · {timeAgo(match.created_at)} · {clock(match.duration_ms / 1000)} · {match.is_ranked ? 'RANKED' : 'UNRANKED'}
          </div>
        </div>
        <div className="row gap-8">
          <span className="tag" style={{ height: 28, fontSize: 11 }}>{outcome}</span>
          <Link to="/arena" className="btn sm ghost">再来一场</Link>
        </div>
      </div>

      <div className="arena-layout">
        <div>
          {replay ? <BattleStage replay={replay} /> : <div className="skeleton" style={{ aspectRatio: '8 / 5' }} />}
        </div>
        <aside className="stack gap-16">
          <div className="panel">
            <div className="upper muted" style={{ marginBottom: 12 }}>战斗统计</div>
            <div className="stack gap-12">
              {participants.map((p) => (
                <div key={p.robot_id}>
                  <div className="row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ fontWeight: 600 }}>{p.robot_name}</span>
                    <span className="mono muted" style={{ fontSize: 10 }}>{p.version_text}</span>
                  </div>
                  <div className="muted" style={{ fontSize: 11 }}>{p.author_name}</div>
                  <div className="bar" style={{ marginTop: 8 }}>
                    <i style={{ width: `${(p.hp_left / Math.max(1, p.hp_max)) * 100}%`, background: p.side === 'RED' ? 'var(--red)' : 'var(--blue)' }} />
                  </div>
                  <div className="row mono muted" style={{ justifyContent: 'space-between', fontSize: 10, marginTop: 4 }}>
                    <span>HP {Math.round(p.hp_left)} / {Math.round(p.hp_max)}</span>
                    <span>DMG {Math.round(p.damage_dealt)}</span>
                  </div>
                  <div className="row mono" style={{ justifyContent: 'space-between', fontSize: 10, marginTop: 2 }}>
                    <span className="muted">K/D {p.kills}/{p.deaths}</span>
                    <span className="muted">KD {p.kd_before.toFixed(2)} → {p.kd_after.toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="panel">
            <div className="upper muted" style={{ marginBottom: 10 }}>技术信息</div>
            <div className="mono muted" style={{ fontSize: 10, lineHeight: 2 }}>
              <div>ENGINE {match.engine_version}</div>
              <div>SEED {match.seed}</div>
              <div>MATCH {match.id.slice(0, 18)}</div>
              <div>回放通过动作事件流重建，不存视频</div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
