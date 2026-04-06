import { describe, expect, test } from 'vitest';

import {
  buildWindowsCandidateListScript,
  buildTerminalSearchTerms,
  buildWindowsFocusScript,
  pickBestTerminalWindow,
  type TerminalWindowCandidate
} from '../../electron/system/terminal-focus';
import type { SessionView } from '../../src/types/session';

const session: SessionView = {
  id: 'session-1',
  source: 'external',
  workspaceName: 'cccx',
  workspacePath: 'F:/04_develop/cccx',
  status: 'waiting_approval',
  summary: '等待确认运行构建脚本',
  detail: 'npm run build',
  startedAt: 1,
  updatedAt: 2,
  recentEvents: [],
  terminalWindowId: '99',
  terminalTitle: '⠴ cccx',
  terminalProcessName: 'WindowsTerminal'
};

describe('terminal focus helpers', () => {
  test('会从会话元数据构建稳定搜索词', () => {
    expect(buildTerminalSearchTerms(session)).toEqual([
      'codex',
      'cccx',
      'F:/04_develop/cccx',
      '⠴ cccx'
    ]);
  });

  test('优先命中已经记录过窗口 id 的终端', () => {
    const candidates: TerminalWindowCandidate[] = [
      {
        id: '1',
        title: 'Windows PowerShell',
        processName: 'powershell',
        scoreHint: 0
      },
      {
        id: '99',
        title: 'Codex - cccx - npm run build',
        processName: 'WindowsTerminal',
        scoreHint: 0
      }
    ];

    expect(pickBestTerminalWindow(candidates, session)?.id).toBe('99');
  });

  test('Windows 聚焦脚本保留 here-string 换行结构', () => {
    const script = buildWindowsFocusScript('99');

    expect(script).toContain("Add-Type @'\nusing System;");
    expect(script).toContain("}\n'@");
    expect(script).not.toContain("Add-Type @';");
  });

  test('Windows 候选窗口脚本不会写入 PowerShell 内置 PID 变量', () => {
    const script = buildWindowsCandidateListScript();

    expect(script).toContain('$windowPid = 0');
    expect(script).not.toContain('$pid = 0');
  });
});
