import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

type Info = { current: string; latest: string; hasUpdate: boolean; notes?: string; size?: number };
type Status = { status: 'idle' | 'downloading' | 'ready' | 'applying' | 'error'; received: number; total: number; message?: string };

const bar: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '9px 18px',
  background: '#0b0b0c',
  color: '#f2f1ee',
  fontFamily: 'var(--mono, ui-monospace, monospace)',
  fontSize: 12,
  letterSpacing: '0.02em',
  borderBottom: '1px solid #232326',
};

const btn: React.CSSProperties = {
  border: '1px solid #3a3a3e',
  background: 'transparent',
  color: '#f2f1ee',
  padding: '5px 12px',
  fontSize: 12,
  cursor: 'pointer',
};

export function UpdateBar() {
  const [info, setInfo] = useState<Info | null>(null);
  const [st, setSt] = useState<Status | null>(null);
  const [hidden, setHidden] = useState(false);
  const polling = useRef(false);

  useEffect(() => {
    const last = Number(localStorage.getItem('arena_update_checked') ?? 0);
    if (Date.now() - last < 21600000) return;
    api<Info>('/update/check')
      .then((r) => {
        localStorage.setItem('arena_update_checked', String(Date.now()));
        if (r.hasUpdate) setInfo(r);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!st || st.status !== 'downloading' || polling.current) return;
    polling.current = true;
    const timer = window.setInterval(() => {
      api<Status>('/update/status')
        .then((s) => {
          setSt(s);
          if (s.status !== 'downloading') {
            polling.current = false;
            window.clearInterval(timer);
          }
        })
        .catch(() => undefined);
    }, 700);
    return () => {
      polling.current = false;
      window.clearInterval(timer);
    };
  }, [st]);

  if (!info || hidden) return null;

  const pct = st && st.total > 0 ? Math.min(99, Math.round((st.received / st.total) * 100)) : 0;

  async function start() {
    setSt({ status: 'downloading', received: 0, total: info?.size ?? 0 });
    await api('/update/download', { method: 'POST' }).catch((e) =>
      setSt({ status: 'error', received: 0, total: 0, message: e instanceof Error ? e.message : '下载失败' }),
    );
  }

  async function restart() {
    setSt({ status: 'applying', received: 0, total: 0 });
    await api('/update/apply', { method: 'POST' }).catch(() => undefined);
    window.setTimeout(() => window.location.reload(), 7000);
  }

  return (
    <div style={bar}>
      <span style={{ color: '#8b8a84' }}>UPDATE</span>
      <span>
        新版本 <b>v{info.latest}</b>
        {info.notes ? <span style={{ color: '#8b8a84' }}> · {info.notes}</span> : null}
      </span>
      <div style={{ flex: 1 }} />
      {st?.status === 'downloading' && <span style={{ color: '#8b8a84' }}>下载中 {pct}%</span>}
      {st?.status === 'ready' && <button style={btn} onClick={restart}>重启并更新</button>}
      {st?.status === 'applying' && <span style={{ color: '#8b8a84' }}>正在替换，服务会重启…</span>}
      {st?.status === 'error' && <span style={{ color: '#e5675e' }}>{st.message ?? '更新失败'}</span>}
      {!st && <button style={btn} onClick={start}>立即更新</button>}
      <button style={{ ...btn, border: 'none', color: '#6c6b66' }} onClick={() => setHidden(true)} aria-label="关闭">
        ×
      </button>
    </div>
  );
}
