import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';

interface Row {
  id: string;
  name: string;
  author: string;
  kd?: number;
  wins?: number;
  losses?: number;
  matches: number;
  rating?: number;
  is_system: boolean;
}

export function Rankings() {
  const [byKd, setByKd] = useState<Row[] | null>(null);
  const [byWins, setByWins] = useState<Row[] | null>(null);
  const [students, setStudents] = useState<Array<{ id: string; display_name: string; robots: number; wins: number; losses: number }>>([]);

  useEffect(() => {
    api<{ byKd: Row[]; byWins: Row[] }>('/rankings').then((res) => {
      setByKd(res.byKd);
      setByWins(res.byWins);
    }).catch(() => undefined);
    api<{ students: Array<{ id: string; display_name: string; robots: number; wins: number; losses: number }> }>('/leaderboard/students')
      .then((res) => setStudents(res.students))
      .catch(() => undefined);
  }, []);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="upper muted">RANKINGS</div>
          <h1 style={{ marginTop: 8 }}>排行榜</h1>
          <div className="sub">竞技等级与 Python 学习等级分开统计。系统 AI 带 SYSTEM 标记，不计入真人 KD。</div>
        </div>
      </header>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section>
          <h2 style={{ fontSize: 16, marginBottom: 12 }}>KD 榜</h2>
          <Table rows={byKd} metric={(r) => (r.kd ?? 0).toFixed(2)} label="KD" />
        </section>
        <section>
          <h2 style={{ fontSize: 16, marginBottom: 12 }}>胜场榜</h2>
          <Table rows={byWins} metric={(r) => String(r.wins ?? 0)} label="WINS" />
        </section>
      </div>

      <section style={{ marginTop: 36 }}>
        <h2 style={{ fontSize: 16, marginBottom: 12 }}>学生总览</h2>
        <div className="scroll-x">
          <table className="table rank-table">
            <thead><tr><th>#</th><th>学生</th><th>机器人</th><th>胜</th><th>负</th></tr></thead>
            <tbody>
              {students.map((s, i) => (
                <tr key={s.id}>
                  <td className="mono muted">{String(i + 1).padStart(2, '0')}</td>
                  <td style={{ fontWeight: 600 }}>{s.display_name}</td>
                  <td className="mono">{s.robots}</td>
                  <td className="mono">{s.wins}</td>
                  <td className="mono">{s.losses}</td>
                </tr>
              ))}
              {students.length === 0 && <tr><td colSpan={5} className="muted">暂无数据</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Table({ rows, metric, label }: { rows: Row[] | null; metric: (r: Row) => string; label: string }) {
  if (!rows) return <div className="skeleton" style={{ height: 200 }} />;
  if (rows.length === 0) return <div className="empty">还没有排名数据</div>;
  return (
    <div className="scroll-x">
      <table className="table rank-table">
        <thead><tr><th>#</th><th>机器人</th><th>作者</th><th>{label}</th><th>场次</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id}>
              <td className="mono muted">{String(i + 1).padStart(2, '0')}</td>
              <td>
                <Link to={`/bots/${r.id}`} style={{ fontWeight: 600, borderBottom: '1px solid var(--line)' }}>{r.name}</Link>
                {r.is_system && <span className="tag" style={{ marginLeft: 8 }}>SYSTEM</span>}
              </td>
              <td className="muted">{r.author}</td>
              <td className="mono" style={{ fontWeight: 600 }}>{metric(r)}</td>
              <td className="mono muted">{r.matches}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
