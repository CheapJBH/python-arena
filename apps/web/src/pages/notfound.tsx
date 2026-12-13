import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <div className="page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
      <div style={{ textAlign: 'center' }}>
        <div className="mono" style={{ fontSize: 72, fontWeight: 700, letterSpacing: '-0.04em', color: 'var(--line)' }}>404</div>
        <p className="muted" style={{ marginTop: 8 }}>这里没有页面。</p>
        <Link to="/" className="btn" style={{ marginTop: 20 }}>返回作战台</Link>
      </div>
    </div>
  );
}
