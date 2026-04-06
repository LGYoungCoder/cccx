import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import type { SessionView } from '../../src/types/session.js';

const execFileAsync = promisify(execFile);

export interface TerminalWindowCandidate {
  id: string;
  title: string;
  processName: string;
  scoreHint: number;
}

const TERMINAL_PROCESS_NAMES = new Set([
  'windowsterminal',
  'wt',
  'cmd',
  'powershell',
  'pwsh',
  'conhost',
  'gnome-terminal',
  'konsole',
  'x-terminal-emulator',
  'alacritty',
  'kitty',
  'wezterm'
]);

function joinPowerShellScript(lines: string[]): string {
  return lines.join('\n');
}

export function buildTerminalSearchTerms(session: SessionView): string[] {
  return Array.from(
    new Set(
      [
        'codex',
        session.workspaceName,
        session.workspacePath,
        session.terminalTitle
      ].filter((value): value is string => Boolean(value?.trim()))
    )
  );
}

function scoreCandidate(candidate: TerminalWindowCandidate, session: SessionView): number {
  const title = candidate.title.toLowerCase();
  const processName = candidate.processName.toLowerCase();
  const workspaceName = session.workspaceName.toLowerCase();
  const workspacePath = session.workspacePath.toLowerCase();
  const terminalTitle = session.terminalTitle?.toLowerCase() ?? '';
  let score = candidate.scoreHint;

  if (session.terminalWindowId && candidate.id === session.terminalWindowId) {
    score += 100;
  }

  if (TERMINAL_PROCESS_NAMES.has(processName)) {
    score += 3;
  }

  if (title.includes('codex')) {
    score += 5;
  }

  if (workspaceName && title.includes(workspaceName)) {
    score += 6;
  }

  if (workspacePath && title.includes(workspacePath)) {
    score += 8;
  }

  if (terminalTitle && title.includes(terminalTitle)) {
    score += 12;
  }

  return score;
}

export function pickBestTerminalWindow(
  candidates: TerminalWindowCandidate[],
  session: SessionView
): TerminalWindowCandidate | null {
  let best: TerminalWindowCandidate | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const candidate of candidates) {
    const score = scoreCandidate(candidate, session);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  return bestScore > 0 ? best : null;
}

export function buildWindowsCandidateListScript(): string {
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
    '    title = $title',
    '    processName = $process.ProcessName',
    '    scoreHint = 0',
    '  }) | Out-Null',
    '  return $true',
    '}',
    '[void][Win32]::EnumWindows($callback, [IntPtr]::Zero)',
    '$items | ConvertTo-Json -Compress'
  ]);
}

async function listWindowsCandidates(): Promise<TerminalWindowCandidate[]> {
  const script = buildWindowsCandidateListScript();
  const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', script], {
    windowsHide: true,
    maxBuffer: 1024 * 1024 * 4
  });
  const parsed = JSON.parse(stdout || '[]') as TerminalWindowCandidate | TerminalWindowCandidate[];

  return Array.isArray(parsed) ? parsed : [parsed];
}

export function buildWindowsFocusScript(candidateId: string): string {
  return joinPowerShellScript([
    'Add-Type @\'',
    'using System;',
    'using System.Runtime.InteropServices;',
    'public static class Win32Focus {',
    '  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);',
    '  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);',
    '}',
    '\'@',
    `$handle = [IntPtr]::new(${candidateId})`,
    '[void][Win32Focus]::ShowWindowAsync($handle, 9)',
    '$ok = [Win32Focus]::SetForegroundWindow($handle)',
    'if ($ok) { "true" } else { "false" }'
  ]);
}

async function focusWindowsWindow(candidateId: string): Promise<boolean> {
  const script = buildWindowsFocusScript(candidateId);
  const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', script], {
    windowsHide: true
  });

  return stdout.trim() === 'true';
}

async function listLinuxCandidates(): Promise<TerminalWindowCandidate[]> {
  const { stdout } = await execFileAsync('wmctrl', ['-lx']);
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/\s+/, 5);
      const id = parts[0] ?? '';
      const processName = parts[2]?.split('.').pop() ?? '';
      const title = parts[4] ?? '';
      return {
        id,
        title,
        processName,
        scoreHint: 0
      };
    });
}

async function focusLinuxWindow(candidateId: string): Promise<boolean> {
  try {
    await execFileAsync('wmctrl', ['-ia', candidateId]);
    return true;
  } catch {
    try {
      await execFileAsync('xdotool', ['windowactivate', candidateId]);
      return true;
    } catch {
      return false;
    }
  }
}

export async function focusSessionTerminal(session: SessionView): Promise<boolean> {
  try {
    if (process.platform === 'win32') {
      if (session.terminalWindowId) {
        const focused = await focusWindowsWindow(session.terminalWindowId);
        if (focused) {
          return true;
        }
      }

      const candidates = await listWindowsCandidates();
      const best = pickBestTerminalWindow(candidates, session);
      if (!best) {
        return false;
      }

      return focusWindowsWindow(best.id);
    }

    if (process.platform === 'linux') {
      const candidates = await listLinuxCandidates();
      const best = pickBestTerminalWindow(candidates, session);
      if (!best) {
        return false;
      }

      return focusLinuxWindow(best.id);
    }
  } catch {
    return false;
  }

  return false;
}
