import { useMemo, useState } from 'react';
import { DOCS, searchDocs, type DocSection } from './docs-content';

function inline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    return <span key={i}>{part}</span>;
  });
}

function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const lines = text.split('\n');
    const out: Array<{ type: 'p' | 'ul' | 'pre'; text?: string; items?: string[] }> = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i] ?? '';
      if (line.startsWith('```')) {
        const code: string[] = [];
        i += 1;
        while (i < lines.length && !(lines[i] ?? '').startsWith('```')) {
          code.push(lines[i] ?? '');
          i += 1;
        }
        i += 1;
        out.push({ type: 'pre', text: code.join('\n') });
      } else if (line.startsWith('- ')) {
        const items: string[] = [];
        while (i < lines.length && (lines[i] ?? '').startsWith('- ')) {
          items.push((lines[i] ?? '').slice(2));
          i += 1;
        }
        out.push({ type: 'ul', items });
      } else if (line.trim() === '') {
        i += 1;
      } else {
        const para: string[] = [];
        while (i < lines.length && (lines[i] ?? '').trim() !== '' && !(lines[i] ?? '').startsWith('```') && !(lines[i] ?? '').startsWith('- ')) {
          para.push(lines[i] ?? '');
          i += 1;
        }
        out.push({ type: 'p', text: para.join(' ') });
      }
    }
    return out;
  }, [text]);

  return (
    <div className="docs-body">
      {blocks.map((b, i) => {
        if (b.type === 'pre') return <pre key={i}><code>{b.text}</code></pre>;
        if (b.type === 'ul') return <ul key={i}>{b.items?.map((item, j) => <li key={j}>{inline(item)}</li>)}</ul>;
        return <p key={i}>{inline(b.text ?? '')}</p>;
      })}
    </div>
  );
}

export function Docs() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState('variables');
  const results = searchDocs(query);
  const found = DOCS.flatMap((g) => g.sections).find((s) => s.id === active) ?? DOCS[0]?.sections[0];

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="upper muted">DOCS / 离线可用</div>
          <h1 style={{ marginTop: 8 }}>文档中心</h1>
          <div className="sub">Python 基础、ARENA API、进阶算法与竞技规则。全文检索不依赖网络。</div>
        </div>
        <input className="input" placeholder="搜索文档…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 240 }} />
      </header>

      {query.trim() ? (
        <div className="stack gap-16">
          <div className="upper muted">找到 {results.length} 条结果</div>
          {results.map((s) => (
            <button key={s.id} className="panel" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => { setActive(s.id); setQuery(''); }}>
              <div style={{ fontWeight: 600 }}>{s.title}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{s.body.replace(/[`#*>]/g, '').slice(0, 140)}…</div>
            </button>
          ))}
          {results.length === 0 && <div className="empty">没有匹配内容</div>}
        </div>
      ) : (
        <div className="docs-layout">
          <nav className="stack gap-16">
            {DOCS.map((group) => (
              <div key={group.title}>
                <div className="upper muted" style={{ marginBottom: 6 }}>{group.title}</div>
                <div className="stack" style={{ gap: 2 }}>
                  {group.sections.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setActive(s.id)}
                      style={{
                        textAlign: 'left', border: 0, background: 'transparent', cursor: 'pointer',
                        padding: '5px 0 5px 10px', fontSize: 12,
                        borderLeft: `2px solid ${active === s.id ? 'var(--accent)' : 'var(--line)'}`,
                        color: active === s.id ? 'var(--ink)' : 'var(--mute)',
                      }}
                    >
                      {s.title}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </nav>
          <article style={{ minWidth: 0 }}>
            {found && <SectionView key={found.id} section={found} />}
          </article>
        </div>
      )}
    </div>
  );
}

function SectionView({ section }: { section: DocSection }) {
  return (
    <div className="fade-in">
      <h2 style={{ fontSize: 24 }}>{section.title}</h2>
      <Markdown text={section.body} />
    </div>
  );
}
