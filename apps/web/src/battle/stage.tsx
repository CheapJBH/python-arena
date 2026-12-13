import { useEffect, useMemo, useRef, useState } from 'react';
import Phaser from 'phaser';
import { ArenaScene } from './scene';
import { Playback, type Replay } from './playback';
import { clock, outcomeLabel, winnerName } from '../lib/api';
import { initAudio, isSfxOn, playSfx, toggleSfx } from './sfx';

interface Props {
  replay: Replay;
  onFinished?: () => void;
  autoNext?: boolean;
  onNext?: () => void;
  showLog?: boolean;
  seekable?: boolean;
}

interface Hud {
  time: number;
  red: { name: string; hp: number; max: number; alive: number };
  blue: { name: string; hp: number; max: number; alive: number };
  over: boolean;
}

interface LogLine {
  id: number;
  t: number;
  text: string;
  tone: 'red' | 'blue' | 'mute';
}

export function BattleStage({ replay, onFinished, autoNext, onNext, showLog = true, seekable = false }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const [round, setRound] = useState(0);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [hud, setHud] = useState<Hud | null>(null);
  const [finished, setFinished] = useState(false);
  const [log, setLog] = useState<LogLine[]>([]);
  const [full, setFull] = useState(false);
  const [sfx, setSfx] = useState(isSfxOn());
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ArenaScene | null>(null);
  const [dragging, setDragging] = useState(false);
  const logId = useRef(0);
  const finishedRef = useRef(false);
  const redName = useRef<HTMLDivElement | null>(null);
  const blueName = useRef<HTMLDivElement | null>(null);
  const redFill = useRef<HTMLElement | null>(null);
  const blueFill = useRef<HTMLElement | null>(null);
  const redMeta = useRef<HTMLDivElement | null>(null);
  const blueMeta = useRef<HTMLDivElement | null>(null);
  const clockRef = useRef<HTMLSpanElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onChange = () => {
      setFull(!!document.fullscreenElement);
      window.setTimeout(() => gameRef.current?.scale.refresh(), 80);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  function toggleFull() {
    if (!document.fullscreenElement) {
      stageRef.current?.requestFullscreen?.().catch(() => undefined);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
    }
  }

  const playback = useMemo(() => new Playback(replay), [replay, round]);

  useEffect(() => {
    finishedRef.current = false;
    setFinished(false);
    setLog([]);
    setPaused(false);
    setHud(null);

    const host = hostRef.current;
    if (!host) return;
    const scene = new ArenaScene(playback);
    sceneRef.current = scene;
    playback.onEvent = (e) => {
      scene.handleEvent(e);
      if (e.kind === 'death') {
        const robot = playback.battle.robots.find((r) => r.id === e.robot);
        if (robot) pushLog({ t: playback.battle.elapsed, text: `${robot.name} 被击毁`, tone: robot.side === 'RED' ? 'red' : 'blue' });
        playSfx('death');
      } else if (e.kind === 'skill') {
        const robot = playback.battle.robots.find((r) => r.id === e.robot);
        if (robot) pushLog({ t: playback.battle.elapsed, text: `${robot.name} 释放技能 ${robot.loadout.skill}`, tone: robot.side === 'RED' ? 'red' : 'blue' });
        playSfx('skill');
      } else if (e.kind === 'damage') {
        playSfx('hit');
      } else if (e.kind === 'shoot') {
        playSfx('shoot');
      } else if (e.kind === 'explosion') {
        playSfx('boom');
      }
    };
    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent: host,
      width: 960,
      height: 600,
      backgroundColor: '#08080a',
      banner: false,
      audio: { noAudio: true },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [scene],
      fps: { target: 60, forceSetTimeOut: false },
      render: { antialias: true },
    });
    gameRef.current = game;
    return () => {
      game.destroy(true);
      gameRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playback]);

  function pushLog(line: Omit<LogLine, 'id'>): void {
    logId.current += 1;
    setLog((prev) => [...prev.slice(-60), { ...line, id: logId.current }]);
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      const b = playback.battle;
      const reds = b.robots.filter((r) => r.side === 'RED');
      const blues = b.robots.filter((r) => r.side === 'BLUE');
      setHud({
        time: b.elapsed,
        red: {
          name: reds.map((r) => r.name).join(' · ') || 'RED',
          hp: reds.reduce((s, r) => s + Math.max(0, r.hp), 0),
          max: reds.reduce((s, r) => s + r.maxHp, 0) || 1,
          alive: reds.filter((r) => r.alive).length,
        },
        blue: {
          name: blues.map((r) => r.name).join(' · ') || 'BLUE',
          hp: blues.reduce((s, r) => s + Math.max(0, r.hp), 0),
          max: blues.reduce((s, r) => s + r.maxHp, 0) || 1,
          alive: blues.filter((r) => r.alive).length,
        },
        over: b.over,
      });
      if (b.over && !finishedRef.current) {
        finishedRef.current = true;
        setFinished(true);
        playSfx('win');
        onFinished?.();
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [playback, onFinished]);

  useEffect(() => {
    let raf = 0;
    let lastSec = -1;
    const tick = () => {
      const b = playback.battle;
      let rh = 0;
      let rm = 0;
      let ra = 0;
      let bh = 0;
      let bm = 0;
      let ba = 0;
      for (const r of b.robots) {
        if (r.side === 'RED') {
          rh += Math.max(0, r.hp);
          rm += r.maxHp;
          if (r.alive) ra += 1;
        } else {
          bh += Math.max(0, r.hp);
          bm += r.maxHp;
          if (r.alive) ba += 1;
        }
      }
      if (redFill.current) redFill.current.style.width = `${Math.max(0, Math.min(100, (rh / (rm || 1)) * 100))}%`;
      if (blueFill.current) blueFill.current.style.width = `${Math.max(0, Math.min(100, (bh / (bm || 1)) * 100))}%`;
      if (redMeta.current) redMeta.current.textContent = `${Math.round(rh)} / ${rm} · ${ra} 存活`;
      if (blueMeta.current) blueMeta.current.textContent = `${Math.round(bh)} / ${bm} · ${ba} 存活`;
      const sec = Math.floor(b.elapsed);
      if (clockRef.current && sec !== lastSec) {
        clockRef.current.textContent = clock(b.elapsed);
        lastSec = sec;
      }
      const p = Math.min(1, (b.elapsed * 1000) / Math.max(1, replay.durationMs));
      if (fillRef.current) fillRef.current.style.width = `${p * 100}%`;
      if (knobRef.current) knobRef.current.style.left = `${p * 100}%`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playback, replay]);

  useEffect(() => {
    const boot = () => initAudio();
    window.addEventListener('pointerdown', boot, { once: true });
    return () => window.removeEventListener('pointerdown', boot);
  }, []);

  useEffect(() => {
    playback.speed = speed;
  }, [playback, speed]);

  useEffect(() => {
    playback.paused = paused;
  }, [playback, paused]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log]);

  const result = hud?.over ? outcomeLabel(playback.battle.outcome) : null;
  const winner = hud?.over ? winnerName(replay.fighters, playback.battle.outcome) : null;
  const progress = hud ? Math.min(1, hud.time / Math.max(0.1, replay.durationMs / 1000)) : 0;

  function seekAt(clientX: number, el: HTMLElement) {
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    playback.seek(ratio);
    sceneRef.current?.resetVisuals();
    setFinished(false);
    setLog([]);
    finishedRef.current = false;
  }

  return (
    <div className={`stage-shell${full ? ' is-full' : ''}`} ref={stageRef}>
      <div className="arena-stage">
        <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} />
        <div className="arena-hud">
          <div className="hud-top">
            <div className="hud-side">
              <div className="nm" ref={redName}>{hud?.red.name ?? ''}</div>
              <div className="hp"><i ref={redFill} style={{ width: '0%' }} /></div>
              <div className="mono" ref={redMeta} style={{ fontSize: 10, color: '#85837d', marginTop: 4 }} />
            </div>
            <div className="hud-clock">
              <span ref={clockRef}>0:00</span>
              <span style={{ color: '#5c5b57' }}> / {clock(replay.durationMs / 1000)}</span>
            </div>
            <div className="hud-side right">
              <div className="nm" ref={blueName}>{hud?.blue.name ?? ''}</div>
              <div className="hp"><i ref={blueFill} style={{ width: '0%' }} /></div>
              <div className="mono" ref={blueMeta} style={{ fontSize: 10, color: '#85837d', marginTop: 4 }} />
            </div>
          </div>
        </div>
        {full && (
          <button className="exit-full" onClick={toggleFull} aria-label="退出全屏">退出全屏</button>
        )}
        {result && (
          <div
            style={{
              position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'rgba(8,8,10,0.62)', color: '#f2f1ee', zIndex: 10, animation: 'fadeIn 0.35s ease both',
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <div className="upper" style={{ color: '#8b8a84' }}>BATTLE OVER</div>
              <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 8, color: result.tone === 'red' ? '#e5675e' : result.tone === 'blue' ? '#93a1b5' : '#f2f1ee' }}>
                {winner}
              </div>
              <div className="mono" style={{ fontSize: 12, color: '#85837d', marginTop: 8 }}>{clock(playback.battle.elapsed)} · 战斗结束</div>
              {autoNext && onNext && (
                <div className="mono" style={{ fontSize: 11, color: '#6c6b66', marginTop: 14 }}>准备下一场…</div>
              )}
            </div>
          </div>
        )}
      </div>

      {seekable && (
        <div
          className="seekbar"
          role="slider"
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
            seekAt(e.clientX, e.currentTarget);
          }}
          onPointerMove={(e) => {
            if (dragging) seekAt(e.clientX, e.currentTarget);
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') playback.seek(progress + 0.05);
            if (e.key === 'ArrowLeft') playback.seek(progress - 0.05);
          }}
        >
          <div className="seekbar-fill" ref={fillRef} style={{ width: '0%' }} />
          <div className="seekbar-knob" ref={knobRef} style={{ left: '0%' }} />
        </div>
      )}

      <div className="arena-controls">
        <button className="btn sm" onClick={() => setPaused((p) => !p)} disabled={finished}>
          {paused ? '继续' : '暂停'}
        </button>
        <button className="btn sm ghost" onClick={() => setRound((r) => r + 1)}>重播</button>
        <div className="seg">
          {[1, 2, 4].map((s) => (
            <button key={s} className={speed === s ? 'on' : ''} onClick={() => setSpeed(s)}>{s}x</button>
          ))}
        </div>
        <button
          className="btn sm ghost"
          onClick={() => {
            initAudio();
            setSfx(toggleSfx());
          }}
        >
          {sfx ? '音效' : '静音'}
        </button>
        <button className="btn sm ghost" onClick={toggleFull}>{full ? '退出全屏' : '全屏'}</button>
        <div className="mono muted grow" style={{ fontSize: 11, textAlign: 'right' }}>
          {replay.fighters.map((f) => `${f.name} ${f.versionText}`).join('  vs  ')}
        </div>
      </div>

      {showLog && (
        <div className="battle-log" ref={logRef} style={{ background: '#0b0b0c', padding: '12px 14px', height: 128, overflow: 'auto' }}>
          {log.length === 0 && <div style={{ color: '#56555a' }}>等待战斗事件…</div>}
          {log.map((l) => (
            <div key={l.id} className={l.tone}>
              <span className="t">{clock(l.t)}</span>
              {l.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
