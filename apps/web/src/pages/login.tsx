import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { DecryptedText, Particles } from '../components/motion';

export function Login() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [teacherCode, setTeacherCode] = useState('');
  const [error, setError] = useState('');
  const [requireInvite, setRequireInvite] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ requireInvite: boolean }>('/auth/config')
      .then((res) => setRequireInvite(res.requireInvite))
      .catch(() => setRequireInvite(false));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(username.trim(), password);
      } else {
        await register({
          username: username.trim(),
          password,
          displayName: displayName.trim() || undefined,
          inviteCode: inviteCode.trim() || undefined,
          teacherCode: teacherCode.trim() || undefined,
        });
      }
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: '100%', display: 'grid', gridTemplateColumns: 'minmax(0,1.15fr) minmax(360px,0.85fr)', background: 'var(--paper)' }} className="login-grid">
      <section style={{ background: 'var(--ink)', color: 'var(--paper)', padding: '48px 44px', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '100vh' }}>
        <Particles count={46} color="rgba(242,241,238,0.34)" />
        <div style={{ position: 'relative' }}>
          <div className="mono" style={{ fontSize: 11, letterSpacing: '0.24em', color: '#77756e' }}>PYTHON ARENA / V1.0</div>
          <h1 style={{ fontSize: 'clamp(40px, 6vw, 84px)', lineHeight: 0.98, marginTop: 28, letterSpacing: '-0.04em' }}>
            <DecryptedText text="写代码。" />
            <br />
            <span style={{ color: '#8d8b85' }}><DecryptedText text="让机器人打。" /></span>
          </h1>
          <p style={{ marginTop: 26, maxWidth: 380, color: '#a9a7a0', fontSize: 14, lineHeight: 1.75 }}>
            真实 Python 代码驱动的自动对战平台。你写决策逻辑，服务器在隔离容器里执行它，然后把它送进竞技场。
          </p>
        </div>
        <div className="mono" style={{ position: 'relative', display: 'flex', gap: 28, fontSize: 10, letterSpacing: '0.16em', color: '#5f5e59' }}>
          <span>30 TICK / S</span>
          <span>10 HZ DECISION</span>
          <span>OFFLINE READY</span>
        </div>
      </section>

      <section style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 28px' }}>
        <form onSubmit={submit} style={{ width: 'min(380px, 100%)', display: 'flex', flexDirection: 'column', gap: 16 }} className="fade-in">
          <div className="tabs" style={{ marginBottom: 6 }}>
            <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>登录</button>
            <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')}>注册</button>
          </div>

          <div className="field">
            <label htmlFor="username">用户名</label>
            <input id="username" className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" placeholder="2-20 位，支持中英文" required />
          </div>
          <div className="field">
            <label htmlFor="password">密码</label>
            <input id="password" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="至少 6 位" required minLength={6} />
          </div>

          {mode === 'register' && (
            <>
              {requireInvite && (
                <div className="field">
                  <label htmlFor="invite">邀请码 · 必填</label>
                  <input id="invite" className="input" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} placeholder="向管理员索取" required />
                </div>
              )}
              <div className="field">
                <label htmlFor="display">显示名称（可选）</label>
                <input id="display" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="排行榜展示用" />
              </div>
              <div className="field">
                <label htmlFor="teacher">教师专用码（学生留空）</label>
                <input id="teacher" className="input" value={teacherCode} onChange={(e) => setTeacherCode(e.target.value)} placeholder="仅教师账号需要" />
              </div>
            </>
          )}

          {error && <div className="error-text">{error}</div>}

          <button className="btn wide" type="submit" disabled={busy}>
            {busy ? '处理中…' : mode === 'login' ? '进入竞技场' : '创建账号'}
          </button>

          <p className="muted" style={{ fontSize: 11, lineHeight: 1.7 }}>
            演示账号：<span className="mono">student / Student@2026</span> · 教师 <span className="mono">teacher / Teach@2026</span>
          </p>
        </form>
      </section>
      <style>{`@media (max-width: 860px){ .login-grid{ grid-template-columns: 1fr !important; } .login-grid > section:first-child{ min-height:auto !important; padding:36px 24px !important; } }`}</style>
    </div>
  );
}
