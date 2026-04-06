import { describe, expect, test } from 'vitest';

import {
  buildExternalSessionView,
  buildWindowsTerminalWindowsScript,
  inferExternalSessionStatus,
  isExternalCodexProcess,
  reconcileExternalSessions,
  type ExternalCodexProcess,
  type ExternalTerminalWindow
} from '../../electron/system/external-codex-monitor';
import type { SessionView } from '../../src/types/session';

describe('external codex monitor helpers', () => {
  test('会把带旋转标题的外部终端识别为执行中', () => {
    expect(inferExternalSessionStatus({ title: '⠴ cccx' })).toBe('executing');
    expect(inferExternalSessionStatus({ title: 'cccx' })).toBe('idle');
  });

  test('cmd 标题不转圈时，如果 codex CPU 累积持续增长，也会识别为执行中', () => {
    expect(
      inferExternalSessionStatus(
        { title: 'cccx', cpuSeconds: 12.5 },
        {
          status: 'idle',
          cpuTotalSeconds: 12.1,
          activityAt: 1_000
        } as SessionView,
        2_000
      )
    ).toBe('executing');
  });

  test('外部 codex 刚有过活动时会短暂保持执行中，避免 cmd 场景闪回待命', () => {
    expect(
      inferExternalSessionStatus(
        { title: 'cccx', cpuSeconds: 12.5 },
        {
          status: 'executing',
          cpuTotalSeconds: 12.5,
          activityAt: 8_000
        } as SessionView,
        11_000
      )
    ).toBe('executing');

    expect(
      inferExternalSessionStatus(
        { title: 'cccx', cpuSeconds: 12.5 },
        {
          status: 'executing',
          cpuTotalSeconds: 12.5,
          activityAt: 1_000
        } as SessionView,
        12_000
      )
    ).toBe('idle');
  });

  test('会过滤 app-server 进程，并构建外部终端会话', () => {
    const process: ExternalCodexProcess = {
      processId: 40312,
      parentProcessId: 5368,
      name: 'codex.exe',
      commandLine: 'codex.exe resume 019d4eff-a893-78d3-9bec-1f4509fe5af9'
    };
    const window: ExternalTerminalWindow = {
      id: '8842',
      pid: 5368,
      processName: 'WindowsTerminal',
      title: '⠴ cccx'
    };

    const session = buildExternalSessionView(process, window, 1_712_222_333_000);

    expect(session).toMatchObject({
      id: 'external:40312',
      source: 'external',
      workspaceName: 'cccx',
      status: 'executing',
      terminalWindowId: '8842',
      terminalTitle: '⠴ cccx',
      processId: 40312
    });
    expect(session.summary).toContain('外部 Codex 正在工作');
  });

  test('同一个外部会话未变化时保留原始更新时间', () => {
    const previous: SessionView[] = [
      {
        id: 'external:40312',
        source: 'external',
        workspaceName: 'cccx',
        workspacePath: '',
        status: 'executing',
        summary: '外部 Codex 正在工作',
        detail: '窗口：⠴ cccx',
        startedAt: 100,
        updatedAt: 120,
        recentEvents: [],
        terminalWindowId: '8842',
        terminalTitle: '⠴ cccx',
        terminalProcessName: 'WindowsTerminal',
        processId: 40312
      }
    ];
    const next: SessionView[] = [
      {
        ...previous[0]
      }
    ];

    const reconciled = reconcileExternalSessions(previous, next, 300);

    expect(reconciled[0]?.startedAt).toBe(100);
    expect(reconciled[0]?.updatedAt).toBe(120);
  });

  test('Windows 窗口枚举脚本保留 here-string 换行结构', () => {
    const script = buildWindowsTerminalWindowsScript();

    expect(script).toContain("Add-Type @'\nusing System;");
    expect(script).toContain("}\n'@");
    expect(script).not.toContain("Add-Type @';");
    expect(script).toContain('$windowPid = 0');
    expect(script).not.toContain('$pid = 0');
  });

  test('只把真正的 codex 可执行进程识别为外部会话，不把 node 包装进程算进去', () => {
    const nodeWrapper: ExternalCodexProcess = {
      processId: 35704,
      parentProcessId: 25288,
      name: 'node.exe',
      commandLine:
        '"C:\\Program Files\\nodejs\\node.exe" "C:\\Program Files\\nodejs\\node_modules\\@openai\\codex\\bin\\codex.js" resume 019d4eff'
    };
    const codexBinary: ExternalCodexProcess = {
      processId: 40312,
      parentProcessId: 35704,
      name: 'codex.exe',
      commandLine:
        'C:\\Users\\LiuGan\\AppData\\Roaming\\nvm\\v22.12.0\\node_modules\\@openai\\codex\\node_modules\\@openai\\codex-win32-x64\\vendor\\x86_64-pc-windows-msvc\\codex\\codex.exe resume 019d4eff'
    };

    expect(isExternalCodexProcess(nodeWrapper)).toBe(false);
    expect(isExternalCodexProcess(codexBinary)).toBe(true);
  });
});
