import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const STEPS = [
  {
    title: '这是什么',
    body: '你写 Python，机器人替你上场。它自己移动、索敌、开火，输赢只看代码。',
    action: null,
  },
  {
    title: '做第一台机器人',
    body: 'MY ROBOTS 建一台，选底盘，直接进工作台。',
    action: { label: '去建机器人', to: '/robots' },
  },
  {
    title: '不用从零写',
    body: '工作台右侧选一个官方模板，点「应用」就有完整可跑的 AI。',
    action: { label: '打开工作台', to: '/workshop' },
  },
  {
    title: '先训练再排位',
    body: '「训练场」用草稿代码打一场，不扣分。满意了再点「发布」。',
    action: null,
  },
  {
    title: '看别人怎么打',
    body: 'ARENA 的公开对战可以直接播放，1x / 2x / 4x 随便切。',
    action: { label: '看一场', to: '/arena' },
  },
];

export function Onboarding({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const navigate = useNavigate();
  const step = STEPS[index] as (typeof STEPS)[number];
  const last = index === STEPS.length - 1;

  function go(to: string) {
    localStorage.setItem('arena_onboarded', '1');
    onClose();
    navigate(to);
  }

  function close() {
    localStorage.setItem('arena_onboarded', '1');
    onClose();
  }

  return (
    <div className="modal-back" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="modal" style={{ width: 'min(520px, 100%)' }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 18 }}>
          <span className="upper muted">快速上手 {index + 1} / {STEPS.length}</span>
          <button className="btn sm ghost" onClick={close}>跳过</button>
        </div>

        <h3 style={{ fontSize: 24, marginBottom: 10 }}>{step.title}</h3>
        <p style={{ fontSize: 14, color: '#3a3934', lineHeight: 1.75 }}>{step.body}</p>

        {step.action && (
          <button className="btn" style={{ marginTop: 18 }} onClick={() => go(step.action!.to)}>
            {step.action.label}
          </button>
        )}

        <div className="row" style={{ justifyContent: 'space-between', marginTop: 26, borderTop: '1px solid var(--line)', paddingTop: 16 }}>
          <div className="row gap-4">
            {STEPS.map((_, i) => (
              <span key={i} style={{ width: 18, height: 2, background: i === index ? 'var(--ink)' : 'var(--line)', display: 'block' }} />
            ))}
          </div>
          <div className="row gap-8">
            {index > 0 && <button className="btn sm ghost" onClick={() => setIndex((i) => i - 1)}>上一步</button>}
            <button className="btn sm" onClick={() => (last ? close() : setIndex((i) => i + 1))}>
              {last ? '开始' : '下一步'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
