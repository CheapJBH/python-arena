import Editor from '@monaco-editor/react';
import { useEffect, useMemo } from 'react';
import { attachPythonHelpers, monaco } from '../lib/monaco';

monaco.editor.defineTheme('arena', {
  base: 'vs',
  inherit: true,
  rules: [
    { token: 'keyword', foreground: 'c0392b' },
    { token: 'string', foreground: '2f7d55' },
    { token: 'comment', foreground: '9a988f', fontStyle: 'italic' },
    { token: 'number', foreground: '2b5fa8' },
    { token: 'type', foreground: '6b4fa0' },
  ],
  colors: {
    'editor.background': '#ffffff',
    'editor.lineHighlightBackground': '#f7f6f3',
    'editorLineNumber.foreground': '#c2c0b8',
    'editorLineNumber.activeForeground': '#77756e',
    'editorIndentGuide.background1': '#eeede9',
    'editor.selectionBackground': '#e6e4de',
    'editorCursor.foreground': '#0b0b0c',
  },
});

export default function CodeEditor({
  value,
  onChange,
  level,
}: {
  value: string;
  onChange: (next: string) => void;
  level: number;
}) {
  const helpers = useMemo(() => attachPythonHelpers(level), [level]);
  useEffect(() => () => helpers.forEach((h) => h.dispose()), [helpers]);

  return (
    <Editor
      height="100%"
      defaultLanguage="python"
      theme="arena"
      value={value}
      onChange={(v) => onChange(v ?? '')}
      options={{
        fontSize: 13,
        fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
        minimap: { enabled: false },
        lineNumbersMinChars: 3,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        wordWrap: 'on',
        tabSize: 4,
        insertSpaces: true,
        padding: { top: 14, bottom: 40 },
        renderLineHighlight: 'line',
        smoothScrolling: true,
        cursorBlinking: 'smooth',
        quickSuggestions: true,
        suggestOnTriggerCharacters: true,
        scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
      }}
    />
  );
}
