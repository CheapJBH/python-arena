import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export function Profile() {
  const { user, patch, logout } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.displayName ?? '');
  const [level, setLevel] = useState(user?.pythonLevel ?? 3);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function save() {
    setErr('');
    setMsg('');
    try {
      await patch({ displayName: name.trim() || undefined, pythonLevel: level });
      setMsg('已更新');
    } catch (e) {
      setErr(e instanceof Error ? e.message : '更新失败');
    }
  }

  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <header className="page-head">
        <div>
          <div className="upper muted">PROFILE</div>
          <h1 style={{ marginTop: 8 }}>账号资料</h1>
        </div>
      </header>

      <div className="stack gap-24">
        <div className="panel stack gap-16">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <div className="upper muted">USERNAME</div>
              <div className="mono" style={{ fontSize: 15, marginTop: 4 }}>{user?.username}</div>
            </div>
            <span className="tag solid">{user?.role}</span>
          </div>

          <div className="field">
            <label>显示名称</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
          </div>

          <div className="field">
            <label>代码辅助等级</label>
            <select className="input" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
              <option value={1}>L1 · 详细提示、补全、参考代码</option>
              <option value={2}>L2 · 详细错误说明与修改建议</option>
              <option value={3}>L3 · 正常补全、按需解释</option>
              <option value={4}>L4 · 简洁诊断、API 参考</option>
              <option value={5}>L5 · 仅必要诊断</option>
            </select>
            <p className="muted" style={{ fontSize: 11 }}>等级只改变提示密度，不影响机器人能力，也不代表 Python 水平。</p>
          </div>

          {msg && <div className="notice ok">{msg}</div>}
          {err && <div className="error-text">{err}</div>}
          <div className="row gap-8">
            <button className="btn" onClick={save}>保存</button>
            <button className="btn ghost" onClick={async () => { await logout(); navigate('/login'); }}>退出登录</button>
          </div>
        </div>

        <div className="notice" style={{ fontSize: 12 }}>
          账号与机器人分离。改名不会影响历史比赛；机器人身份由独立 id 决定。
        </div>
      </div>
    </div>
  );
}
