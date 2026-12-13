import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, outcomeLabel, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';

interface MatchRow {
  id: string;
  map_name: string;
  outcome: string;
  duration_ms: number;
  created_at: string;
  is_ranked: boolean;
  robot_name: string;
  version_text: string;
  kills: number;
  deaths: number;
  kd_before: number;
  kd_after: number;
  side: string;
  hp_left: number;
  hp_max: number;
  damage_dealt: number;
  opponent_name: string | null;
}

export function Matches() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<MatchRow[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'ranked' | 'training'>('all');

  useEffect(() => {
    api<{ matches: MatchRow[] }>('/matches').then((res) => setRows(res.matches)).catch((e) => setError(e.message));
  }, []);

  const visible = (rows ?? []).filter((r) => (filter === 'all' ? true : filter === 'ranked' ? r.is_ranked : !r.is_ranked));

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="upper muted">MATCH HISTORY</div>
          <h1 style={{ marginTop: 8 }}>比赛记录</h1>
          <div className="sub">{user?.role === 'TEACHER' ? '教师可查看自己账号参与的记录' : '每场比赛双方都会各自留档，旧比赛锁定当时的 AI 版本'}</div>
        </div>
        <div className="seg">
          <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>全部</button>
          <button className={filter === 'ranked' ? 'on' : ''} onClick={() => setFilter('ranked')}>排名</button>
          <button className={filter === 'training' ? 'on' : ''} onClick={() => setFilter('training')}>训练</button>
        </div>
      </header>

      {error && <div className="notice">{error}</div>}
      {!rows && <div className="skeleton" style={{ height: 260 }} />}
      {rows && visible.length === 0 && <div className="empty">没有符合条件的记录。</div>}

      {visible.length > 0 && (
        <div className="scroll-x">
          <table className="table matches-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>机器人</th>
                <th>对手</th>
                <th>地图</th>
                <th>结果</th>
                <th>K/D</th>
                <th>KD 变化</th>
                <th>时长</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((m) => {
                const o = outcomeLabel(m.outcome);
                const won = (m.side === 'RED' && m.outcome.includes('RED')) || (m.side === 'BLUE' && m.outcome.includes('BLUE'));
                const draw = m.outcome.includes('DRAW');
                return (
                  <tr key={m.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/matches/${m.id}`)}>
                    <td className="mono muted" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{timeAgo(m.created_at)}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{m.robot_name}</div>
                      <div className="mono muted" style={{ fontSize: 10 }}>{m.version_text}{m.is_ranked ? '' : ' · 训练'}</div>
                    </td>
                    <td style={{ fontSize: 12 }}>{m.opponent_name ?? '—'}</td>
                    <td className="mono" style={{ fontSize: 11 }}>{m.map_name}</td>
                    <td><span className={`tag ${draw ? '' : won ? 'blue' : 'red'}`}>{won ? '胜' : draw ? '平' : '负'}</span></td>
                    <td className="mono" style={{ fontSize: 12 }}>{m.kills}/{m.deaths}</td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {m.kd_before.toFixed(2)} → <span style={{ color: m.kd_after >= m.kd_before ? 'var(--ok)' : 'var(--accent)' }}>{m.kd_after.toFixed(2)}</span>
                    </td>
                    <td className="mono muted" style={{ fontSize: 11 }}>{(m.duration_ms / 1000).toFixed(0)}s</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
