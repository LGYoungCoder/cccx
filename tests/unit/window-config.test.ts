import path from 'node:path';
import { describe, expect, test } from 'vitest';

import { getWidgetBounds, resolveWindowAssetPaths } from '../../electron/windows/create-windows';

describe('widget bounds', () => {
  test('anchors widget to bottom right corner', () => {
    const bounds = getWidgetBounds({
      screenWidth: 1920,
      screenHeight: 1080,
      taskbarHeight: 48,
      width: 360,
      height: 420,
      margin: 12
    });

    expect(bounds.x).toBe(1548);
    expect(bounds.y).toBe(600);
  });

  test('resolves preload and production html relative to windows bundle directory', () => {
    const baseDir = path.join('F:', '04_develop', 'cccx', 'dist-electron', 'electron', 'windows');
    const paths = resolveWindowAssetPaths(baseDir);

    expect(paths.preloadPath).toBe(
      path.join('F:', '04_develop', 'cccx', 'dist-electron', 'electron', 'preload.cjs')
    );
    expect(paths.productionHtmlPath).toBe(
      path.join('F:', '04_develop', 'cccx', 'dist', 'index.html')
    );
  });
});
