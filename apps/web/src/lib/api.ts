export class ApiError extends Error {
  status: number;
  payload: unknown;
  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

type Options = {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
};

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: options.method ?? 'GET',
    headers: options.body ? { 'content-type': 'application/json' } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: 'same-origin',
    signal: options.signal,
  });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error ?? `请求失败 (${res.status})`;
    throw new ApiError(message, res.status, data);
  }
  return data as T;
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return '—';
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  const day = Math.floor(hour / 24);
  if (day < 30) return `${day} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function winnerName(fighters: Array<{ name: string; side: string }>, outcome: string | null | undefined): string {
  if (!outcome) return '—';
  if (outcome.includes('DRAW')) return '平局';
  const side = outcome.includes('RED') ? 'RED' : 'BLUE';
  const hit = fighters.find((f) => f.side === side);
  return hit ? `${hit.name} 胜` : side === 'RED' ? '红方胜' : '蓝方胜';
}

export function outcomeLabel(outcome: string | null | undefined): { text: string; tone: 'red' | 'blue' | 'mute' } {
  if (!outcome) return { text: '进行中', tone: 'mute' };
  if (outcome.includes('DRAW')) return { text: '平局', tone: 'mute' };
  if (outcome.includes('RED')) return { text: '红方胜', tone: 'red' };
  if (outcome.includes('BLUE')) return { text: '蓝方胜', tone: 'blue' };
  return { text: outcome, tone: 'mute' };
}
