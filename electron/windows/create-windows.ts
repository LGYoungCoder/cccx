import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface WidgetBoundsInput {
  screenWidth: number;
  screenHeight: number;
  taskbarHeight: number;
  width: number;
  height: number;
  margin: number;
}

export function getWidgetBounds(input: WidgetBoundsInput) {
  return {
    x: input.screenWidth - input.width - input.margin,
    y: input.screenHeight - input.taskbarHeight - input.height - input.margin
  };
}

export function resolveWindowAssetPaths(baseDir: string) {
  return {
    preloadPath: path.join(baseDir, '..', 'preload.cjs'),
    productionHtmlPath: path.join(baseDir, '..', '..', '..', 'dist', 'index.html')
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function createWidgetWindow() {
  const { BrowserWindow, screen } = await import('electron');
  const display = screen.getPrimaryDisplay();
  const taskbarHeight = Math.max(0, display.bounds.height - display.workArea.height);
  const width = 404;
  const height = 560;
  const bounds = getWidgetBounds({
    screenWidth: display.workArea.width,
    screenHeight: display.bounds.height,
    taskbarHeight,
    width,
    height,
    margin: 12
  });
  const assetPaths = resolveWindowAssetPaths(__dirname);

  const window = new BrowserWindow({
    title: 'Codex 像素球',
    width,
    height,
    x: bounds.x,
    y: bounds.y,
    transparent: true,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: {
      preload: assetPaths.preloadPath,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  window.webContents.on('console-message', (details) => {
    void import('../debug-log.js').then(({ debugLog }) => {
      debugLog('renderer', `console:${details.level}`, details.message);
    });
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    await window.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    await window.loadFile(assetPaths.productionHtmlPath);
  }

  return window;
}
