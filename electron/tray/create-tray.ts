import type { SessionView, TrayMenuAction, TrayMenuModel } from '../../src/types/session.js';
import { getStatusLabel } from '../../src/lib/format.js';

function getBaseItems(): TrayMenuAction[] {
  return [
    { id: 'open-terminal', label: '打开终端' },
    { id: 'toggle-panel', label: '打开面板' },
    { id: 'hide-widget', label: '隐藏桌宠' },
    { id: 'mute', label: '静音提醒 30 分钟' },
    { id: 'settings', label: '设置' },
    { id: 'quit', label: '退出' }
  ];
}

function buildSessionItems(sessions: SessionView[]): TrayMenuAction[] {
  if (sessions.length <= 1) {
    return [];
  }

  const items: TrayMenuAction[] = [
    {
      id: 'session-section',
      label: '活跃会话',
      enabled: false
    }
  ];

  for (const item of sessions.slice(0, 4)) {
    items.push({
      id: 'inspect-session',
      label: `查看 ${item.workspaceName} · ${getStatusLabel(item.status)}`,
      payload: { sessionId: item.id }
    });
  }

  return items;
}

export function buildTrayMenuModel(
  session: SessionView | null,
  sessions: SessionView[] = []
): TrayMenuModel {
  const sessionCount = sessions.length || (session ? 1 : 0);
  const items = getBaseItems();

  if (sessionCount > 1) {
    items.unshift({
      id: 'session-count',
      label: `当前有 ${sessionCount} 个会话`,
      enabled: false
    });
  }

  if (session && (session.status === 'waiting_approval' || session.status === 'waiting_input')) {
    items.unshift({
      id: 'focus-terminal',
      label: '前往当前会话终端',
      payload: { sessionId: session.id }
    });
  }

  const sessionItems = buildSessionItems(sessions);
  const countSuffix = sessionCount > 1 ? ` · ${sessionCount} 个会话` : '';

  return {
    title: session ? `${session.workspaceName} · ${getStatusLabel(session.status)}${countSuffix}` : 'Codex · 正在连接',
    items: [...sessionItems, ...items]
  };
}

function createTrayImageData(): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
      <rect x="1" y="1" width="14" height="14" rx="4" fill="#111827"/>
      <rect x="4" y="4" width="8" height="8" rx="2" fill="#7dd3fc"/>
      <rect x="6" y="6" width="1" height="1" fill="#111827"/>
      <rect x="9" y="6" width="1" height="1" fill="#111827"/>
      <rect x="6" y="9" width="4" height="1" fill="#111827"/>
    </svg>
  `)}`;
}

export async function createTrayController(options: {
  onAction: (action: string, payload?: Record<string, unknown>) => void | Promise<void>;
  onShowWindow: () => void;
}) {
  const { Menu, Tray, nativeImage } = await import('electron');
  const tray = new Tray(nativeImage.createFromDataURL(createTrayImageData()));
  tray.setToolTip('Codex 像素球');

  const update = (session: SessionView | null, sessions: SessionView[] = []) => {
    const model = buildTrayMenuModel(session, sessions);
    const template = [
      {
        label: model.title,
        enabled: false
      },
      { type: 'separator' as const },
      ...model.items.map((item: TrayMenuAction) => ({
        label: item.label,
        enabled: item.enabled ?? true,
        click: () => options.onAction(item.id, item.payload)
      }))
    ];

    tray.setContextMenu(Menu.buildFromTemplate(template));
  };

  tray.on('click', () => {
    options.onShowWindow();
  });

  return {
    tray,
    update
  };
}
