import type { FastifyInstance } from 'fastify';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';

const GH = 'https://github.com/CheapJBH/python-arena/releases/latest/download';
const MIRROR_DIR = 'http://8.137.216.136/download/pyarena';

const SOURCES = [
  process.env.UPDATE_URL,
  `${GH}/latest.json`,
  `https://ghproxy.net/${GH}/latest.json`,
  `https://gh-proxy.com/${GH}/latest.json`,
  `${MIRROR_DIR}/latest.json`,
].filter((x): x is string => Boolean(x));

const ROOT = process.cwd();
const UPDATE_DIR = path.join(ROOT, 'update');
const PKG = path.join(UPDATE_DIR, 'package.zip');
const STAGE = path.join(UPDATE_DIR, 'stage');
const VERSION_FILE = path.join(ROOT, 'version.json');

type Manifest = { version: string; url: string; notes?: string; size?: number };

type State = {
  status: 'idle' | 'downloading' | 'ready' | 'applying' | 'error';
  received: number;
  total: number;
  message?: string;
  version?: string;
};

let state: State = { status: 'idle', received: 0, total: 0 };
let manifest: Manifest | null = null;

function cmp(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

async function localVersion(): Promise<string> {
  for (const file of [VERSION_FILE, path.join(ROOT, 'package.json')]) {
    try {
      const raw = JSON.parse(await readFile(file, 'utf8')) as { version?: string };
      if (raw.version) return raw.version;
    } catch {
      continue;
    }
  }
  return process.env.APP_VERSION ?? '0.0.0';
}

async function fetchManifest(): Promise<Manifest & { source: string }> {
  const errors: string[] = [];
  for (const src of SOURCES) {
    try {
      const res = await fetch(src, { signal: AbortSignal.timeout(6000), redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = JSON.parse(await res.text()) as Manifest;
      if (!data.version || !data.url) throw new Error('清单格式错误');
      return { ...data, source: src };
    } catch (e) {
      errors.push(`${src} → ${(e as Error).message}`);
    }
  }
  throw new Error(`更新源不可用（${errors.join('；')}）`);
}

function mirrors(url: string): string[] {
  const name = url.split('/').pop() ?? 'package.zip';
  return [`${url}`, `https://ghproxy.net/${url}`, `https://gh-proxy.com/${url}`, `${MIRROR_DIR}/${name}`];
}

async function download(urls: string[], m: Manifest): Promise<void> {
  await mkdir(UPDATE_DIR, { recursive: true });
  await rm(STAGE, { recursive: true, force: true });
  const errors: string[] = [];
  for (const url of urls) {
    try {
      state = { status: 'downloading', received: 0, total: m.size ?? 0, version: m.version };
      const res = await fetch(url, { signal: AbortSignal.timeout(900000), redirect: 'follow' });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const total = Number(res.headers.get('content-length') ?? m.size ?? 0);
      state.total = total;
      const out = createWriteStream(PKG);
      let received = 0;
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        received += chunk.byteLength;
        state.received = received;
        if (!out.write(chunk)) await new Promise<void>((resolve) => out.once('drain', () => resolve()));
      }
      await new Promise<void>((resolve, reject) => out.end((err?: Error | null) => (err ? reject(err) : resolve())));
      if (received < 4096) throw new Error('文件不完整');
      state = { status: 'ready', received, total: total || received, version: m.version };
      return;
    } catch (e) {
      errors.push(`${url} → ${(e as Error).message}`);
      await rm(PKG, { force: true });
    }
  }
  throw new Error(errors.join('；'));
}

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: 'ignore' });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} 退出码 ${code}`))));
  });
}

async function apply(): Promise<void> {
  await rm(STAGE, { recursive: true, force: true });
  await mkdir(STAGE, { recursive: true });
  if (process.platform === 'win32') {
    await run('powershell', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Expand-Archive -LiteralPath '${PKG}' -DestinationPath '${STAGE}' -Force`,
    ]);
    const script = path.join(ROOT, 'apply-update.cmd');
    const body = [
      '@echo off',
      'chcp 65001 >nul',
      'cd /d "%~dp0"',
      'timeout /t 2 >nul',
      ':wait',
      `tasklist /fi "pid eq ${process.pid}" | find "${process.pid}" >nul && (timeout /t 2 >nul & goto wait)`,
      'set tries=0',
      ':copy',
      'robocopy "%~dp0update\\stage" "%~dp0" /E /IS /IT /NFL /NDL /NJH /NJS /NP >nul',
      'if errorlevel 8 (set /a tries+=1 & if %tries% lss 5 (timeout /t 2 >nul & goto copy))',
      'rmdir /s /q "%~dp0update\\stage"',
      'del /q "%~dp0update\\package.zip"',
      'start "" "%~dp0start.bat"',
      'exit',
      '',
    ].join('\r\n');
    await writeFile(script, body, 'utf8');
    spawn('cmd.exe', ['/c', 'apply-update.cmd'], { cwd: ROOT, detached: true, stdio: 'ignore' }).unref();
  } else {
    await run('unzip', ['-o', '-q', PKG, '-d', STAGE]);
    const script = path.join(ROOT, 'apply-update.sh');
    const body = [
      '#!/bin/bash',
      'sleep 2',
      'while pgrep -f "app/server.mjs" >/dev/null; do sleep 1; done',
      'cp -r update/stage/. .',
      'rm -rf update/stage update/package.zip',
      'nohup node app/server.mjs >/dev/null 2>&1 &',
      '',
    ].join('\n');
    await writeFile(script, body, 'utf8');
    spawn('bash', [script], { cwd: ROOT, detached: true, stdio: 'ignore' }).unref();
  }
  state = { ...state, status: 'applying' };
  setTimeout(() => process.exit(0), 1500);
}

export default async function updateRoutes(app: FastifyInstance): Promise<void> {
  app.get('/update/check', async () => {
    const current = await localVersion();
    try {
      const m = await fetchManifest();
      manifest = m;
      return {
        current,
        latest: m.version,
        hasUpdate: cmp(m.version, current) > 0,
        notes: m.notes ?? '',
        size: m.size ?? 0,
        source: m.source,
      };
    } catch (e) {
      return { current, latest: current, hasUpdate: false, notes: '', size: 0, error: (e as Error).message };
    }
  });

  app.get('/update/status', async () => state);

  app.post('/update/download', async (_request, reply) => {
    if (state.status === 'downloading' || state.status === 'applying') {
      return reply.code(409).send({ error: '正在进行中' });
    }
    try {
      const m = manifest ?? (await fetchManifest());
      manifest = m;
      void download(mirrors(m.url), m).catch((e) => {
        state = { status: 'error', received: state.received, total: state.total, message: (e as Error).message };
      });
      return { ok: true, version: m.version };
    } catch (e) {
      return reply.code(502).send({ error: (e as Error).message });
    }
  });

  app.post('/update/apply', async (_request, reply) => {
    if (state.status !== 'ready') return reply.code(409).send({ error: '还没有下载完成' });
    try {
      await apply();
      return { ok: true };
    } catch (e) {
      return reply.code(500).send({ error: (e as Error).message });
    }
  });
}
