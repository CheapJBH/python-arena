import { spawn } from 'node:child_process';

export interface SyntaxIssue {
  line: number;
  column: number;
  message: string;
  type: string;
}

const PY_CHECK = String.raw`
import ast, json, sys
code = sys.stdin.read()
try:
    ast.parse(code)
    print(json.dumps({"ok": True, "issues": []}))
except SyntaxError as e:
    print(json.dumps({"ok": False, "issues": [{
        "line": int(e.lineno or 0),
        "column": int(e.offset or 0),
        "message": str(e.msg),
        "type": type(e).__name__,
        "text": (e.text or "").rstrip()
    }]}))
`;

function run(cmd: string, args: string[], input: string, timeout = 5000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const proc = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
    }, timeout);
    proc.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
    proc.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
    proc.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
    proc.on('error', () => {
      clearTimeout(timer);
      resolve({ code: 1, stdout, stderr: 'python unavailable' });
    });
    proc.stdin.write(input);
    proc.stdin.end();
  });
}

export async function checkSyntax(code: string): Promise<{ ok: boolean; issues: SyntaxIssue[] }> {
  const res = await run('python3', ['-I', '-c', PY_CHECK], code);
  try {
    const parsed = JSON.parse(res.stdout.trim()) as { ok: boolean; issues: SyntaxIssue[] };
    return parsed;
  } catch {
    return { ok: false, issues: [{ line: 0, column: 0, message: res.stderr.slice(0, 200) || '检查服务不可用', type: 'ToolError' }] };
  }
}

const PY_FORMAT = String.raw`
import sys
try:
    import black
except ImportError:
    print("ERR:black-not-installed")
    sys.exit(2)
code = sys.stdin.read()
try:
    out = black.format_str(code, mode=black.Mode(line_length=100))
    sys.stdout.write(out)
except Exception as e:
    sys.stderr.write(str(e))
    sys.exit(1)
`;

export async function formatCode(code: string): Promise<{ ok: boolean; code: string; error?: string }> {
  const res = await run('python3', ['-c', PY_FORMAT], code, 8000);
  if (res.code === 0) return { ok: true, code: res.stdout };
  if (res.stdout.startsWith('ERR:black-not-installed')) {
    return { ok: false, code, error: 'black 未安装，无法格式化' };
  }
  return { ok: false, code, error: res.stderr.slice(0, 300) || '格式化失败' };
}
