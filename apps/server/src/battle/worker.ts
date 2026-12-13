import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import path from 'node:path';
import { env } from '../env';

const LOCAL = env.workerMode === 'local';

interface Decision {
  ok: boolean;
  error?: string;
  actions?: unknown[];
}

export class PythonWorker {
  private proc: ChildProcessWithoutNullStreams;
  private buffer = '';
  private pending: ((line: string) => void) | null = null;
  private dead = false;
  readonly id: string;

  constructor(id: string) {
    this.id = id;
    const args = [
      'run', '--rm', '-i',
      '--network', 'none',
      '--memory', '256m', '--memory-swap', '256m',
      '--cpus', '0.5',
      '--pids-limit', '64',
      '--read-only',
      '--tmpfs', '/tmp:rw,size=8m,noexec',
      '--user', '1000:1000',
      '--label', 'arena=worker',
      env.workerImage,
    ];
    if (LOCAL) {
      const script = env.workerScript || path.resolve(process.cwd(), 'worker', 'runner.py');
      this.proc = spawn(env.pythonBin, ['-I', '-B', script], { stdio: ['pipe', 'pipe', 'pipe'] });
    } else {
      this.proc = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    }
    this.proc.stdout.on('data', (chunk: Buffer) => this.onData(chunk));
    this.proc.stderr.on('data', () => undefined);
    this.proc.on('exit', () => {
      this.dead = true;
      this.fail('worker exited');
    });
    this.proc.on('error', () => {
      this.dead = true;
      this.fail('docker unavailable');
    });
  }

  private onData(chunk: Buffer): void {
    this.buffer += chunk.toString('utf8');
    let idx = this.buffer.indexOf('\n');
    while (idx >= 0) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (line) {
        const cb = this.pending;
        if (cb) {
          this.pending = null;
          cb(line);
        }
      }
      idx = this.buffer.indexOf('\n');
    }
  }

  private fail(message: string): void {
    const cb = this.pending;
    if (cb) {
      this.pending = null;
      cb(JSON.stringify({ ok: false, error: message }));
    }
  }

  private request(payload: unknown, timeoutMs: number): Promise<Decision> {
    if (this.dead) return Promise.resolve({ ok: false, error: 'worker dead' });
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending = null;
        resolve({ ok: false, error: 'worker timeout' });
      }, timeoutMs);
      this.pending = (line) => {
        clearTimeout(timer);
        try {
          resolve(JSON.parse(line) as Decision);
        } catch {
          resolve({ ok: false, error: 'protocol error' });
        }
      };
      try {
        this.proc.stdin.write(JSON.stringify(payload) + '\n');
      } catch {
        clearTimeout(timer);
        this.pending = null;
        resolve({ ok: false, error: 'stdin closed' });
      }
    });
  }

  async init(code: string): Promise<Decision> {
    return this.request({ type: 'init', code }, 20000);
  }

  async decide(state: Record<string, unknown>): Promise<Decision> {
    return this.request({ tick: state.tick, state }, 400);
  }

  kill(): void {
    this.dead = true;
    try {
      this.proc.kill('SIGKILL');
    } catch {
      undefined;
    }
  }
}
