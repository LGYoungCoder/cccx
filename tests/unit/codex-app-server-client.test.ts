import { describe, expect, test } from 'vitest';

import { getCodexAppServerSpawnConfig } from '../../electron/codex/app-server-client';

describe('codex app-server client spawn config', () => {
  test('uses codex.cmd through cmd.exe on windows', () => {
    const config = getCodexAppServerSpawnConfig('win32');

    expect(config).toEqual({
      command: 'cmd.exe',
      args: ['/d', '/c', 'codex.cmd', 'app-server']
    });
  });

  test('uses codex binary directly on linux-like platforms', () => {
    const config = getCodexAppServerSpawnConfig('linux');

    expect(config).toEqual({
      command: 'codex',
      args: ['app-server']
    });
  });
});
