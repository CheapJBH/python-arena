let ctx: AudioContext | null = null;
let enabled = typeof localStorage !== 'undefined' ? localStorage.getItem('arena_sfx') !== '0' : true;
let lastHit = 0;
let lastBoom = 0;

export function initAudio(): void {
  if (typeof window === 'undefined') return;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      ctx = new Ctor({ latencyHint: 'interactive' });
    } catch {
      return;
    }
  }
  if (ctx.state !== 'running') void ctx.resume();
}

export function isSfxOn(): boolean {
  return enabled;
}

export function toggleSfx(): boolean {
  enabled = !enabled;
  localStorage.setItem('arena_sfx', enabled ? '1' : '0');
  if (enabled) {
    initAudio();
    playSfx('skill');
  }
  return enabled;
}

function tone(freq: number, duration: number, type: OscillatorType, gain: number, slideTo?: number): void {
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), ctx.currentTime + duration);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration + 0.02);
}

let noiseCache: AudioBuffer | null = null;

function noiseBuffer(): AudioBuffer | null {
  if (!ctx) return null;
  if (noiseCache) return noiseCache;
  const frames = Math.floor(ctx.sampleRate * 0.6);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 2;
  }
  noiseCache = buffer;
  return buffer;
}

function noise(duration: number, gain: number, cutoff: number): void {
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const buffer = noiseBuffer();
  if (!buffer) return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(ctx.currentTime, 0, duration);
}

export function playSfx(kind: 'hit' | 'boom' | 'death' | 'win' | 'skill' | 'shoot'): void {
  if (typeof window !== 'undefined') {
    const w = window as unknown as { __sfx?: { calls: number; last: string; state: string } };
    if (!w.__sfx) w.__sfx = { calls: 0, last: '', state: '' };
    w.__sfx.calls += 1;
    w.__sfx.last = kind;
    w.__sfx.state = ctx ? ctx.state : 'none';
  }
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const now = performance.now();
  if (kind === 'shoot') {
    if (now - lastHit < 110) return;
    lastHit = now;
    tone(520 + Math.random() * 120, 0.05, 'square', 0.06, 260);
  } else if (kind === 'hit') {
    if (now - lastHit < 60) return;
    lastHit = now;
    tone(180 + Math.random() * 50, 0.09, 'square', 0.14, 90);
    noise(0.06, 0.06, 1800);
  } else if (kind === 'skill') {
    tone(340, 0.22, 'sawtooth', 0.12, 720);
    tone(680, 0.18, 'sine', 0.08, 1200);
  } else if (kind === 'boom') {
    if (now - lastBoom < 90) return;
    lastBoom = now;
    noise(0.34, 0.24, 1200);
    tone(110, 0.28, 'sine', 0.18, 48);
  } else if (kind === 'death') {
    tone(300, 0.6, 'triangle', 0.2, 60);
    noise(0.5, 0.16, 700);
  } else if (kind === 'win') {
    tone(523, 0.18, 'triangle', 0.16);
    window.setTimeout(() => tone(659, 0.18, 'triangle', 0.16), 130);
    window.setTimeout(() => tone(784, 0.3, 'triangle', 0.18), 260);
  }
}
