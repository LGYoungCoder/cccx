import { spawn } from 'node:child_process';

import { app, clipboard, ipcMain, Notification, shell } from 'electron';

import type { SessionSnapshot, SessionView } from '../src/types/session.js';
import { CodexAppServerClient } from './codex/app-server-client.js';
import { debugLog, resetDebugLog } from './debug-log.js';
import { createNotificationPayload, shouldNotify } from './notifications/notify.js';
import { createEmptySnapshot, listSessionsByPriority, mergeSessionSnapshots, pickPrimarySession, reduceSessionEvent } from './state/session-store.js';
import { startExternalCodexMonitor } from './system/external-codex-monitor.js';
import { focusSessionTerminal } from './system/terminal-focus.js';
import { createTrayController } from './tray/create-tray.js';
import { createWidgetWindow } from './windows/create-windows.js';

let widgetWindow: Awaited<ReturnType<typeof createWidgetWindow>> | null = null;
let trayController: Awaited<ReturnType<typeof createTrayController>> | null = null;
let internalSnapshot = createEmptySnapshot();
let externalSessions: SessionView[] = [];
let snapshot = createEmptySnapshot();
let codexClient: CodexAppServerClient | null = null;
let stopExternalMonitor: (() => void) | null = null;

function syncSnapshot(previousPrimary: SessionView | null) {
  snapshot = mergeSessionSnapshots(internalSnapshot, externalSessions);
  const nextPrimary = pickPrimarySession(snapshot);
  const sessions = listSessionsByPriority(snapshot);

  widgetWindow?.webContents.send('companion:snapshot', snapshot);
  trayController?.update(nextPrimary, sessions);

  if (nextPrimary && shouldNotify(previousPrimary, nextPrimary) && Notification.isSupported()) {
    const payload = createNotificationPayload(nextPrimary);
    new Notification(payload).show();
  }
}

function pushEvent(event: Parameters<typeof reduceSessionEvent>[1]) {
  debugLog('main', 'pushEvent', {
    type: event.type,
    sessionId: event.sessionId,
    summary: event.summary
  });

  const previousPrimary = pickPrimarySession(snapshot);
  internalSnapshot = reduceSessionEvent(internalSnapshot, event);

  widgetWindow?.webContents.send('companion:session', event);
  syncSnapshot(previousPrimary);
}

function updateExternalSessions(nextExternalSessions: SessionView[]) {
  const previousPrimary = pickPrimarySession(snapshot);
  externalSessions = nextExternalSessions;
  debugLog('main', 'externalSessions:update', {
    count: nextExternalSessions.length,
    sessionIds: nextExternalSessions.map((session) => session.id)
  });
  syncSnapshot(previousPrimary);
}

function showWidgetWindow() {
  widgetWindow?.show();
  widgetWindow?.focus();
}

function hideWidgetWindow() {
  widgetWindow?.hide();
}

function getSessionById(sessionId?: string | null): SessionView | null {
  if (!sessionId) {
    return pickPrimarySession(snapshot);
  }

  return snapshot.sessions[sessionId] ?? pickPrimarySession(snapshot);
}

function focusSession(sessionId: string) {
  showWidgetWindow();
  widgetWindow?.webContents.send('companion:select-session', { sessionId });
}

function copySessionDetail(session: SessionView | null) {
  if (session?.detail) {
    clipboard.writeText(session.detail);
  }
}

function openTerminal(workspacePath: string) {
  if (!workspacePath) {
    return;
  }

  if (process.platform === 'win32') {
    spawn('cmd.exe', ['/c', 'start', 'cmd', '/K', `cd /d "${workspacePath}"`], {
      detached: true,
      stdio: 'ignore'
    }).unref();
    return;
  }

  const candidates: Array<{ command: string; args: string[] }> = [
    { command: 'x-terminal-emulator', args: ['--working-directory', workspacePath] },
    { command: 'gnome-terminal', args: ['--working-directory', workspacePath] },
    { command: 'konsole', args: ['--workdir', workspacePath] }
  ];

  for (const candidate of candidates) {
    try {
      const child = spawn(candidate.command, candidate.args, {
        detached: true,
        stdio: 'ignore'
      });
      child.unref();
      return;
    } catch {
      continue;
    }
  }

  void shell.openPath(workspacePath);
}

async function focusOrOpenTerminal(session: SessionView) {
  const focused = await focusSessionTerminal(session);
  if (!focused && session.workspacePath) {
    openTerminal(session.workspacePath);
  }
}

async function handleCommand(command: string, payload?: Record<string, unknown>) {
  const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId : null;
  const current = getSessionById(sessionId);
  if (!current && !['quit', 'toggle-panel', 'hide-widget'].includes(command)) {
    return;
  }

  switch (command) {
    case 'inspect-session':
      if (current) {
        focusSession(current.id);
      }
      break;
    case 'focus-terminal':
      await focusOrOpenTerminal(current!);
      break;
    case 'open-terminal':
      if (current?.source === 'external') {
        await focusOrOpenTerminal(current);
      } else {
        openTerminal(current!.workspacePath);
      }
      break;
    case 'open-workspace':
      if (current?.workspacePath) {
        void shell.openPath(current.workspacePath);
      }
      break;
    case 'toggle-panel':
    case 'view-details':
    case 'view-result':
    case 'view-error':
      showWidgetWindow();
      break;
    case 'copy-detail':
      copySessionDetail(current);
      break;
    case 'hide-widget':
      hideWidgetWindow();
      break;
    case 'mute':
    case 'session-count':
    case 'session-section':
    case 'settings':
      break;
    case 'quit':
      app.quit();
      break;
    default:
      break;
  }
}

async function bootstrap() {
  resetDebugLog();
  debugLog('main', 'bootstrap:start', { cwd: process.cwd() });

  widgetWindow = await createWidgetWindow();
  debugLog('main', 'widgetWindow:created');

  trayController = await createTrayController({
    onAction: handleCommand,
    onShowWindow: showWidgetWindow
  });
  debugLog('main', 'tray:created');

  syncSnapshot(null);
  stopExternalMonitor = startExternalCodexMonitor({
    onSessions: updateExternalSessions
  });

  codexClient = new CodexAppServerClient({
    cwd: process.cwd(),
    onSessionEvent: pushEvent
  });
  debugLog('main', 'codexClient:created');

  try {
    debugLog('main', 'codexClient:start:begin');
    await codexClient.start();
    debugLog('main', 'codexClient:start:resolved');
  } catch (error) {
    debugLog('main', 'codexClient:start:failed', {
      message: error instanceof Error ? error.message : String(error)
    });
  }
}

app.whenReady().then(() => {
  debugLog('main', 'app:ready');
  ipcMain.handle('companion:get-snapshot', () => {
    debugLog('main', 'snapshot:requested', {
      primarySessionId: snapshot.primarySessionId,
      sessionCount: Object.keys(snapshot.sessions).length
    });
    return snapshot as SessionSnapshot;
  });
  return bootstrap();
});

app.on('before-quit', () => {
  debugLog('main', 'app:before-quit');
  stopExternalMonitor?.();
  codexClient?.stop();
});

ipcMain.on('companion:command', (_event, data: { command: string; payload?: Record<string, unknown> }) => {
  debugLog('main', 'command', data);
  void handleCommand(data.command, data.payload);
});
