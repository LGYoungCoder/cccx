import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import type { SessionStatus, SessionView } from '../../src/types/session.js';
import { debugLog } from '../debug-log.js';

const execFileAsync = promisify(execFile);

const TERMINAL_NAMES = new Set([
  'windowsterminal.exe',
  'cmd.exe',
  'powershell.exe',
  'pwsh.exe',
  'wezterm.exe',
  'conhost.exe'
]);
const SPINNER_PATTERN = /^[\s\u2800-\u28ff]+/;
const ACTIVE_GRACE_MS = 6_000;

export interface ExternalCodexProcess {
  processId: number;
  parentProcessId: number;
  name: string;
  commandLine: string;
  cpuSeconds?: number;
}

export interface ExternalTerminalWindow {
  id: string;
  pid: number;
  processName: string;
  title: string;
}

interface RawSystemProcess {
  ProcessId: number;
  ParentProcessId: number;
  Name: string;
  CommandLine?: string | null;
  CpuSeconds?: number | null;
}

type MonitorOptions = {
  intervalMs?: number;
  onSessions: (sessions: SessionView[]) => void;
};

function joinPowerShellScript(lines: string[]): string {
  return lines.join('\n');
}

function normalizeTitle(title: string): string {
  return title.replace(/\s+/g, ' ').trim();
}

function pickWorkspaceCandidate(title: string): string | null {
  const normalized = normalizeTitle(title)
    .replace(SPINNER_PATTERN, '')
    .replace(/\b(codex|windows terminal|windows powershell|command prompt|powershell)\b/gi, '')
    .replace(/^[\s\-|·:]+|[\s\-|·:]+$/g, '')
    .trim();

  if (!normalized) {
    return null;
  }

  const parts = normalized
    .split(/\s+[|·-]\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const first = parts.find((part) => !/^(run|resume|approve|input)$/i.test(part)) ?? normalized;
  if (/^[A-Za-z]:[\\/]/.test(first) || first.includes('/') || first.includes('\\')) {
    return path.basename(first.replace(/[\\/]+$/, ''));
  }

  return first;
}

function buildWorkspaceName(processId: number, window?: ExternalTerminalWindow | null): string {
  return pickWorkspaceCandidate(window?.title ?? '') ?? `外部会话 ${processId}`;
}

export function inferExternalSessionStatus(
  input: { title?: string | null; cpuSeconds?: number | null },
  previous?: Pick<SessionView, 'status' | 'cpuTotalSeconds' | 'activityAt'> | null,
  now = Date.now()
): SessionStatus {
  const title = normalizeTitle(input.title ?? '');
  if (SPINNER_PATTERN.test(title)) {
    return 'executing';
  }

  const currentCpu = input.cpuSeconds;
  const previousCpu = previous?.cpuTotalSeconds;
  if (
    typeof currentCpu === 'number' &&
    typeof previousCpu === 'number' &&
    currentCpu > previousCpu + 0.01
  ) {
    return 'executing';
  }

  if (
    previous?.status === 'executing' &&
    typeof previous.activityAt === 'number' &&
    now - previous.activityAt <= ACTIVE_GRACE_MS
  ) {
    return 'executing';
  }

  return 'idle';
}

function buildExternalSummary(status: SessionStatus): string {
  return status === 'executing' ? '外部 Codex 正在工作' : '检测到外部 Codex 终端';
}

function buildExternalDetail(process: ExternalCodexProcess, window?: ExternalTerminalWindow | null): string {
  const parts = [`进程 PID ${process.processId}`];

  if (window?.title) {
    parts.unshift(`窗口：${normalizeTitle(window.title)}`);
  }

  if (window?.processName) {
    parts.push(`终端：${window.processName}`);
  }

  return parts.join(' · ');
}

function extractExecutableName(commandLine: string, fallbackName = ''): string {
  const trimmed = commandLine.trim();
  if (trimmed) {
    if (trimmed.startsWith('"')) {
      const closingQuoteIndex = trimmed.indexOf('"', 1);
      const quotedPath = closingQuoteIndex > 1 ? trimmed.slice(1, closingQuoteIndex) : trimmed.slice(1);
      return path.basename(quotedPath).toLowerCase();
    }

    const firstToken = trimmed.split(/\s+/, 1)[0] ?? '';
    if (firstToken) {
      return path.basename(firstToken).toLowerCase();
    }
  }

  return fallbackName.trim().toLowerCase();
}

function isExternalCodexCommand(commandLine: string, name = ''): boolean {
  const executableName = extractExecutableName(commandLine, name);
  return /^codex(?:\.exe)?$/i.test(executableName) && !/\bapp-server\b/i.test(commandLine);
}

export function isExternalCodexProcess(process: ExternalCodexProcess): boolean {
  return isExternalCodexCommand(process.commandLine, process.name);
}

function parseProcessRows(stdout: string): ExternalCodexProcess[] {
  const parsed = JSON.parse(stdout || '[]') as RawSystemProcess | RawSystemProcess[];
  const rows = Array.isArray(parsed) ? parsed : [parsed];

  return rows
    .filter((row) => typeof row?.ProcessId === 'number')
    .map((row) => ({
      processId: row.ProcessId,
      parentProcessId: row.ParentProcessId,
      name: row.Name,
      commandLine: row.CommandLine ?? '',
      cpuSeconds: typeof row.CpuSeconds === 'number' ? row.CpuSeconds : undefined
    }))
    .filter(isExternalCodexProcess);
}

function parseWindows(stdout: string): ExternalTerminalWindow[] {
  const parsed = JSON.parse(stdout || '[]') as
    | { id?: string; pid?: number; processName?: string; title?: string }
    | Array<{ id?: string; pid?: number; processName?: string; title?: string }>;
  const rows = Array.isArray(parsed) ? parsed : [parsed];

  return rows
    .filter((row) => typeof row?.id === 'string' && typeof row?.pid === 'number')
    .map((row) => ({
      id: row.id ?? '',
      pid: row.pid ?? 0,
      processName: row.processName ?? '',
      title: row.title ?? ''
    }));
}

async function listWindowsProcesses(): Promise<RawSystemProcess[]> {
  const script = joinPowerShellScript([
    '$ErrorActionPreference = "Stop"',
    '$cpuById = @{}',
    'Get-Process | ForEach-Object { $cpuById[$_.Id] = $_.CPU }',
    'Get-CimInstance Win32_Process | ForEach-Object {',
    '  [pscustomobject]@{',
    '    ProcessId = $_.ProcessId',
    '    ParentProcessId = $_.ParentProcessId',
    '    Name = $_.Name',
    '    CommandLine = $_.CommandLine',
    '    CpuSeconds = $cpuById[$_.ProcessId]',
    '  }',
    '} | ConvertTo-Json -Compress'
  ]);
  const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', script], {
    windowsHide: true,
    maxBuffer: 1024 * 1024 * 8
  });
  const parsed = JSON.parse(stdout || '[]') as RawSystemProcess | RawSystemProcess[];
  return Array.isArray(parsed) ? parsed : [parsed];
}

export function buildWindowsTerminalWindowsScript(): string {
  return joinPowerShellScript([
    'Add-Type @\'',
    'using System;',
    'using System.Text;',
    'using System.Runtime.InteropServices;',
    'public static class Win32 {',
    '  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);',
    '  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);',
    '  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);',
    '  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);',
    '  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);',
    '}',
    '\'@',
    '$items = New-Object System.Collections.Generic.List[object]',
    '$callback = [Win32+EnumWindowsProc]{',
    '  param($hWnd, $lParam)',
    '  if (-not [Win32]::IsWindowVisible($hWnd)) { return $true }',
    '  $builder = New-Object System.Text.StringBuilder 1024',
    '  [void][Win32]::GetWindowText($hWnd, $builder, $builder.Capacity)',
    '  $title = $builder.ToString()',
    '  if ([string]::IsNullOrWhiteSpace($title)) { return $true }',
    '  $windowPid = 0',
    '  [void][Win32]::GetWindowThreadProcessId($hWnd, [ref]$windowPid)',
    '  try { $process = Get-Process -Id $windowPid -ErrorAction Stop } catch { return $true }',
    '  $items.Add([pscustomobject]@{',
    '    id = $hWnd.ToInt64().ToString()',
    '    pid = [int]$windowPid',
    '    processName = $process.ProcessName',
    '    title = $title',
    '  }) | Out-Null',
    '  return $true',
    '}',
    '[void][Win32]::EnumWindows($callback, [IntPtr]::Zero)',
    '$items | ConvertTo-Json -Compress'
  ]);
}

async function listWindowsTerminalWindows(): Promise<ExternalTerminalWindow[]> {
  const script = buildWindowsTerminalWindowsScript();
  const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', script], {
    windowsHide: true,
    maxBuffer: 1024 * 1024 * 4
  });
  return parseWindows(stdout);
}

function findTerminalWindowForProcess(
  process: ExternalCodexProcess,
  processMap: Map<number, RawSystemProcess>,
  windowsByPid: Map<number, ExternalTerminalWindow>
): ExternalTerminalWindow | null {
  const visited = new Set<number>();
  let currentPid = process.processId;

  while (currentPid && !visited.has(currentPid)) {
    visited.add(currentPid);

    const directWindow = windowsByPid.get(currentPid);
    if (directWindow) {
      return directWindow;
    }

    const current = processMap.get(currentPid);
    if (!current) {
      break;
    }

    currentPid = current.ParentProcessId;
  }

  return null;
}

export function buildExternalSessionView(
  process: ExternalCodexProcess,
  window: ExternalTerminalWindow | null,
  now: number,
  previous?: SessionView | null
): SessionView {
  const status = inferExternalSessionStatus(
    { title: window?.title, cpuSeconds: process.cpuSeconds },
    previous,
    now
  );
  const activityAt =
    status === 'executing' ? now : previous?.status === 'executing' ? previous.activityAt : undefined;

  return {
    id: `external:${process.processId}`,
    source: 'external',
    workspaceName: buildWorkspaceName(process.processId, window),
    workspacePath: '',
    status,
    summary: buildExternalSummary(status),
    detail: buildExternalDetail(process, window),
    startedAt: now,
    updatedAt: now,
    recentEvents: [],
    terminalWindowId: window?.id,
    terminalTitle: window?.title ? normalizeTitle(window.title) : undefined,
    terminalProcessName: window?.processName,
    processId: process.processId,
    activityAt,
    cpuTotalSeconds: process.cpuSeconds
  };
}

function isSameSessionState(left: SessionView, right: SessionView): boolean {
  return (
    left.source === right.source &&
    left.workspaceName === right.workspaceName &&
    left.workspacePath === right.workspacePath &&
    left.status === right.status &&
    left.summary === right.summary &&
    left.detail === right.detail &&
    left.terminalWindowId === right.terminalWindowId &&
    left.terminalTitle === right.terminalTitle &&
    left.terminalProcessName === right.terminalProcessName &&
    left.processId === right.processId
  );
}

export function reconcileExternalSessions(
  previous: SessionView[],
  next: SessionView[],
  now: number
): SessionView[] {
  const previousById = new Map(previous.map((session) => [session.id, session]));

  return next.map((session) => {
    const existing = previousById.get(session.id);
    if (!existing) {
      return session;
    }

    if (isSameSessionState(existing, session)) {
      return {
        ...session,
        startedAt: existing.startedAt,
        updatedAt: existing.updatedAt,
        recentEvents: existing.recentEvents
      };
    }

    return {
      ...session,
      startedAt: existing.startedAt,
      updatedAt: now,
      recentEvents: [
        {
          id: `${session.id}-${now}`,
          summary: session.summary,
          timestamp: now
        },
        ...existing.recentEvents
      ].slice(0, 5)
    };
  });
}

async function scanWindowsExternalSessions(previous: SessionView[]): Promise<SessionView[]> {
  const [rawProcesses, windows] = await Promise.all([listWindowsProcesses(), listWindowsTerminalWindows()]);
  const processMap = new Map(rawProcesses.map((row) => [row.ProcessId, row]));
  const previousById = new Map(previous.map((session) => [session.id, session]));
  const windowsByPid = new Map(
    windows
      .filter((item) => TERMINAL_NAMES.has(`${item.processName}.exe`.toLowerCase()) || item.processName === 'WindowsTerminal')
      .map((item) => [item.pid, item])
  );
  const now = Date.now();
  const next = rawProcesses
    .map((row) => ({
      processId: row.ProcessId,
      parentProcessId: row.ParentProcessId,
      name: row.Name,
      commandLine: row.CommandLine ?? '',
      cpuSeconds: typeof row.CpuSeconds === 'number' ? row.CpuSeconds : undefined
    }))
    .filter(isExternalCodexProcess)
    .map((process) =>
      buildExternalSessionView(
        process,
        findTerminalWindowForProcess(process, processMap, windowsByPid),
        now,
        previousById.get(`external:${process.processId}`) ?? null
      )
    );

  return reconcileExternalSessions(previous, next, now);
}

async function scanLinuxExternalSessions(previous: SessionView[]): Promise<SessionView[]> {
  try {
    const previousById = new Map(previous.map((session) => [session.id, session]));
    const { stdout } = await execFileAsync('ps', ['-eo', 'pid=,ppid=,comm=,args='], {
      maxBuffer: 1024 * 1024 * 4
    });
    const rows = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const match = line.match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/);
        if (!match) {
          return null;
        }

        return {
          processId: Number(match[1]),
          parentProcessId: Number(match[2]),
          name: match[3],
          commandLine: match[4]
        } satisfies ExternalCodexProcess;
      })
      .filter((row): row is ExternalCodexProcess => Boolean(row))
      .filter(isExternalCodexProcess);
    const now = Date.now();
    const next = rows.map((process) =>
      buildExternalSessionView(process, null, now, previousById.get(`external:${process.processId}`) ?? null)
    );
    return reconcileExternalSessions(previous, next, now);
  } catch {
    return previous;
  }
}

async function scanExternalSessions(previous: SessionView[]): Promise<SessionView[]> {
  if (process.platform === 'win32') {
    return scanWindowsExternalSessions(previous);
  }

  if (process.platform === 'linux') {
    return scanLinuxExternalSessions(previous);
  }

  return [];
}

export function startExternalCodexMonitor(options: MonitorOptions): () => void {
  const intervalMs = options.intervalMs ?? 2500;
  let disposed = false;
  let previous: SessionView[] = [];
  let timer: NodeJS.Timeout | null = null;

  const run = async () => {
    try {
      const next = await scanExternalSessions(previous);
      if (disposed) {
        return;
      }

      previous = next;
      options.onSessions(next);
    } catch (error) {
      debugLog('external-monitor', 'scan:failed', {
        message: error instanceof Error ? error.message : String(error)
      });
    } finally {
      if (!disposed) {
        timer = setTimeout(run, intervalMs);
      }
    }
  };

  void run();

  return () => {
    disposed = true;
    if (timer) {
      clearTimeout(timer);
    }
  };
}
