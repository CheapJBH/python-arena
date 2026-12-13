import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';

interface Report {
  hours: number;
  stats: { total: number; wins: number; losses: number; draws: number };
  recent: Array<{ id: string; map_name: string; outcome: string; robot_name: string; side: string; created_at: string; duration_ms: number }>;
}

export function ReturnReport({ blocked = false }: { blocked?: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [report, setReport] = useState<Report | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user || blocked) return;
    const key = `arena_report_${user.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    api<Report>('/me/return-report')
      .then((res) => {
        if (res.stats.total > 0) {
          setReport(res);
          setOpen(true);
        }
      })
      .catch(() => undefined);
  }, [user, blocked]);

  useEffect(() => {
    if (blocked) setOpen(false);
  }, [blocked]);

  if (!open || !report) return null;

  const { stats } = report;

  return (
    <div className="modal-back" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="modal" style={{ width: 'min(520px, 100%)' }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
          <span className="upper muted">你不在的时候</span>
          <button className="btn sm ghost" onClick={() => setOpen(false)}>关闭</button>
        </div>

        <h3 style={{ fontSize: 22, marginBottom: 8 }}>
          {report.hours > 0 ? `${report.hours} 小时里` : '刚才'}打了 {stats.total} 场
        </h3>
        <p className="muted" style={{ fontSize: 13 }}>
          {stats.wins} 胜 · {stats.losses} 负{stats.draws > 0 ? ` · ${stats.draws} 平` : ''}
        </p>

        <div className="list" style={{ marginTop: 16 }}>
          {report.recent.map((m) => {
            const won = (m.side === 'RED' && m.outcome.includes('RED')) || (m.side === 'BLUE' && m.outcome.includes('BLUE'));
            const draw = m.outcome.includes('DRAW');
            return (
              <div
                key={m.id}
                className="list-item"
                role="button"
                tabIndex={0}
                style={{ gridTemplateColumns: 'minmax(0,1fr) auto', cursor: 'pointer' }}
                onClick={() => {
                  setOpen(false);
                  navigate(`/matches/${m.id}`);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setOpen(false);
                    navigate(`/matches/${m.id}`);
                  }
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="name" style={{ fontSize: 13 }}>{m.robot_name}</div>
                  <div className="meta">{m.map_name} · {timeAgo(m.created_at)}</div>
                </div>
                <span className={`tag ${draw ? '' : won ? 'blue' : 'red'}`}>{draw ? '平' : won ? '胜' : '负'}</span>
              </div>
            );
          })}
        </div>

        <button className="btn wide" style={{ marginTop: 18 }} onClick={() => { setOpen(false); navigate('/matches'); }}>
          看全部记录
        </button>
      </div>
    </div>
  );
}
