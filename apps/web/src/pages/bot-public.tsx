import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CHASSIS } from '@arena/shared';
import type { ChassisId } from '@arena/shared';
import { api, timeAgo } from '../lib/api';
import { ChassisMark } from '../components/chassis-mark';

interface PublicBot {
  id: string;
  name: string;
  chassis: ChassisId;
  author: string;
  kd: number;
  wins: number;
  losses: number;
  matches: number;
  rating: number;
  is_system: boolean;
}

interface BotMatch {
  id: string;
  map_name: string;
  outcome: string;
  duration_ms: number;
  created_at: string;
  is_ranked: boolean;
  robot_name: string;
  kills: number;
  deaths: number;
  side: string;
  opponent: string | null;
}

export function BotPublic() {
  const { id } = useParams<{ id: string }>();
  const [bot, setBot] = useState<PublicBot | null>(null);
  const [matches, setMatches] = useState<BotMatch[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    api<{ robot: PublicBot; matches: BotMatch[] }>(`/bots/${id}/public`)
      .then((res) => {
        setBot(res.robot);
        setMatches(res.matches);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="page"><div className="notice">{error}</div></div>;
  if (!bot) return <div className="page"><div className="skeleton" style={{ height: 260 }} /></div>;

  const total = bot.wins + bot.losses;
  const wr = total > 0 ? (bot.wins / total) * 100 : 0;

  return (
    <div className="page">
      <header className="page-head">
        <div className="row gap-12" style={{ minWidth: 0 }}>
          <ChassisMark chassis={bot.chassis} side="BLUE" size={38} />
          <div style={{ minWidth: 0 }}>
            <div className="upper muted">BOT / {bot.is_system ? 'SYSTEM' : 'PLAYER'}</div>
            <h1 style={{ marginTop: 6 }}>{bot.name}</h1>
            <div className="sub">{CHASSIS[bot.chassis]?.name ?? bot.chassis} · {bot.author}</div>
          </div>
        </div>
        <div className="row gap-8">
          <span className="tag solid">R {Math.round(bot.rating)}</span>
          <span className="tag">KD {Number(bot.kd).toFixed(2)}</span>
        </div>
      </header>

      <div className="stat-row" style={{ marginBottom: 26 }}>
        <div className="stat"><div className="k">MATCHES</div><div className="v">{bot.matches}</div></div>
        <div className="stat"><div className="k">WINS</div><div className="v">{bot.wins}</div></div>
        <div className="stat"><div className="k">LOSSES</div><div className="v">{bot.losses}</div></div>
        <div className="stat"><div className="k">WIN RATE</div><div className="v">{wr.toFixed(0)}<small>%</small></div></div>
      </div>

      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <h2 style={{ fontSize: 16 }}>对战记录</h2>
        <span className="upper muted">{matches.length} 场</span>
      </div>

      <div className="list">
        {matches.map((m) => {
          const won = (m.side === 'RED' && m.outcome.includes('RED')) || (m.side === 'BLUE' && m.outcome.includes('BLUE'));
          const draw = m.outcome.includes('DRAW');
          return (
            <Link key={m.id} to={`/matches/${m.id}`} className="list-item" style={{ gridTemplateColumns: 'minmax(0,1fr) auto auto' }}>
              <div style={{ minWidth: 0 }}>
                <div className="name">vs {m.opponent ?? '未知'}</div>
                <div className="meta">{m.map_name} · {Math.round(m.duration_ms / 1000)} 秒 · {timeAgo(m.created_at)}</div>
              </div>
              <span className={`tag ${draw ? '' : won ? 'blue' : 'red'}`}>{draw ? '平' : won ? '胜' : '负'}</span>
              <span className="mono muted" style={{ fontSize: 11 }}>{m.kills}/{m.deaths}</span>
            </Link>
          );
        })}
        {matches.length === 0 && <div className="empty">还没有比赛记录。</div>}
      </div>
    </div>
  );
}
