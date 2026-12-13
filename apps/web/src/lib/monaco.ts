import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import { loader } from '@monaco-editor/react';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution';

declare global {
  interface Window {
    MonacoEnvironment?: monaco.Environment;
  }
}

window.MonacoEnvironment = {
  getWorker() {
    return new editorWorker();
  },
};

loader.config({ monaco });

export const API_DOC: Record<string, { name: string; type: string; desc: string }> = {
  'state.self': { name: 'state.self', type: 'dict', desc: '当前机器人状态：hp、max_hp、energy、x、y、armor、speed、cooldowns、buffs、weapon。' },
  'state.enemies': { name: 'state.enemies', type: 'list', desc: '敌人列表，每项包含 id、x、y、hp、distance、visible、armor。按距离升序。' },
  'state.allies': { name: 'state.allies', type: 'list', desc: '队友列表，1v1 为空，团队模式才有内容。' },
  'state.time_left': { name: 'state.time_left', type: 'float', desc: '本场剩余秒数。超时后按剩余生命比例判定胜负。' },
  'state.map': { name: 'state.map', type: 'dict', desc: '地图宽高与障碍矩形列表 obstacles。' },
  move_to: { name: 'move_to(x, y)', type: 'function', desc: '移动到坐标。机器人会尝试绕开障碍。' },
  follow: { name: 'follow(target)', type: 'function', desc: '持续跟随目标，靠近到武器射程附近自动停下。' },
  attack: { name: 'attack(target, slot="primary")', type: 'function', desc: '攻击目标，需要目标在武器射程内且冷却就绪。slot 可为 primary 或 secondary。' },
  skill: { name: 'skill()', type: 'function', desc: '释放装备的主动技能，消耗能量并进入冷却。' },
  distance: { name: 'distance(a, b)', type: 'function', desc: '计算两个坐标对象的直线距离。' },
  nearest_enemy: { name: 'nearest_enemy(enemies)', type: 'function', desc: '返回距离最近的敌人，空列表返回 None。' },
  visible_enemies: { name: 'visible_enemies(enemies)', type: 'function', desc: '过滤出在雷达范围内的敌人。' },
  weakest_enemy: { name: 'weakest_enemy(enemies)', type: 'function', desc: '返回生命值最低的敌人。' },
  enemy_in_range: { name: 'enemy_in_range(enemies, radius)', type: 'function', desc: '返回指定距离内的敌人列表。' },
  retreat: { name: 'retreat(state)', type: 'function', desc: '朝远离最近敌人的方向移动。' },
  explore: { name: 'explore(state)', type: 'function', desc: '向地图另一侧移动，用于没有敌人时的探索。' },
  lowest_hp_ally: { name: 'lowest_hp_ally(allies)', type: 'function', desc: '返回血量最低的队友。' },
  point_blocked: { name: 'point_blocked(state, x, y)', type: 'function', desc: '判断坐标是否落在障碍物上。' },
};

export function attachPythonHelpers(level: number): monaco.IDisposable[] {
  const hover = monaco.languages.registerHoverProvider('python', {
    provideHover(model, position) {
      const word = model.getWordAtPosition(position);
      if (!word) return null;
      const line = model.getLineContent(position.lineNumber);
      const key = Object.keys(API_DOC).find((k) => line.includes(k.split('.')[0] ?? k) && (k.includes(word.word) || line.includes(k)));
      if (!key) return null;
      const doc = API_DOC[key];
      const body = level <= 2
        ? `**${doc.name}**  \n类型：\`${doc.type}\`  \n${doc.desc}  \n\n提示：不确定时先写最小可运行逻辑，再逐步加条件。`
        : `**${doc.name}** — ${doc.desc}`;
      return { contents: [{ value: body }] };
    },
  });

  const completion = monaco.languages.registerCompletionItemProvider('python', {
    triggerCharacters: ['.', '('],
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      const suggestions = Object.entries(API_DOC).map(([key, doc]) => ({
        label: key,
        kind: doc.type === 'function' ? monaco.languages.CompletionItemKind.Function : monaco.languages.CompletionItemKind.Field,
        insertText: doc.type === 'function' ? `${key.split('.')[0]}($0)` : key,
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        documentation: doc.desc,
        detail: doc.type,
        range,
      }));
      return { suggestions };
    },
  });

  return [hover, completion];
}

export function markIssues(issues: Array<{ line: number; column: number; message: string }>): void {
  const model = monaco.editor.getModels()[0];
  if (!model) return;
  monaco.editor.setModelMarkers(model, 'arena', issues.map((i) => ({
    severity: monaco.MarkerSeverity.Error,
    message: i.message,
    startLineNumber: Math.max(1, i.line),
    startColumn: Math.max(1, i.column),
    endLineNumber: Math.max(1, i.line),
    endColumn: Math.max(1, i.column) + 1,
  })));
}

export { monaco };
