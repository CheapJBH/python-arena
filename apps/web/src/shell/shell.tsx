import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Magnetic } from '../components/motion';
import { Onboarding } from '../components/onboarding';
import { api } from '../lib/api';
import { ReturnReport } from '../components/return-report';
import { UpdateBar } from '../components/update-bar';

const STUDENT_NAV = [
  { to: '/', label: 'HOME', end: true, icon: 'M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5' },
  { to: '/workshop', label: 'WORKSHOP', icon: 'M8 6 3 12l5 6M16 6l5 6-5 6' },
  { to: '/robots', label: 'ROBOTS', icon: 'M6 8h12v10H6zM12 4v4M9 13h.01M15 13h.01' },
  { to: '/arena', label: 'ARENA', icon: 'M4 4l16 16M20 4 4 20M12 2v4M12 18v4' },
  { to: '/matches', label: 'HISTORY', icon: 'M12 7v5l3 2M4 12a8 8 0 1 0 3-6.2M4 4v5h5' },
];

const TEACHER_NAV = [
  { to: '/', label: 'HOME', end: true, icon: 'M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5' },
  { to: '/teacher', label: 'CLASSES', icon: 'M4 6h16v12H4zM8 10h8M8 14h5' },
  { to: '/rankings', label: 'RANKINGS', icon: 'M5 20V10M12 20V4M19 20v-7' },
  { to: '/docs', label: 'DOCS', icon: 'M5 4h9l5 5v11H5zM14 4v5h5' },
  { to: '/matches', label: 'MATCHES', icon: 'M12 7v5l3 2M4 12a8 8 0 1 0 3-6.2M4 4v5h5' },
];

function Mark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" fill="#0b0b0c" />
      <path d="M8 24 16 6l8 18" stroke="#f2f1ee" strokeWidth="2.5" fill="none" />
      <path d="M11.5 18h9" stroke="#d8342a" strokeWidth="2.5" />
    </svg>
  );
}

export function Shell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [help, setHelp] = useState(() => !localStorage.getItem('arena_onboarded'));
  const [localMode, setLocalMode] = useState(false);

  useEffect(() => {
    api<{ workerMode?: string }>('/health')
      .then((res) => setLocalMode(res.workerMode === 'local'))
      .catch(() => undefined);
  }, []);

  if (!user) return null;
  const items = user.role === 'STUDENT' ? STUDENT_NAV : TEACHER_NAV;

  return (
    <div className="app">
      <UpdateBar />
      <header className="topbar">
        <NavLink to="/" className="brand">
          <Mark />
          <span style={{ color: 'var(--ink)' }}><b>PYTHON</b> <span>ARENA</span></span>
        </NavLink>
        <nav className="nav">
          {items.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="nav-user">
          <span className="who muted mono" style={{ fontSize: 11 }}>{user.displayName}</span>
          <button className="btn sm ghost" onClick={() => setHelp(true)} aria-label="帮助" style={{ padding: '0 9px' }}>?</button>
          <Magnetic strength={6}>
            <button
              className="btn sm ghost"
              onClick={() => navigate('/profile')}
              style={{ letterSpacing: '0.08em' }}
            >
              资料
            </button>
          </Magnetic>
          <button
            className="btn sm ghost desktop-only"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            退出
          </button>
        </div>
      </header>
      {localMode && (
        <div className="local-banner">
          本地模式：学生代码在本机 Python 子进程执行，未做系统级隔离，仅建议在受信任内网使用
        </div>
      )}
      <Outlet />
      {help && <Onboarding onClose={() => setHelp(false)} />}
      <ReturnReport blocked={help} />
      <nav className="bottom-nav">
        {items.slice(0, 5).map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square">
              <path d={item.icon} />
            </svg>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
