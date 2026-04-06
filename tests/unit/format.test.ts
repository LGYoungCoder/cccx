import { describe, expect, test } from 'vitest';

import {
  formatDuration,
  getActionLabel,
  getSessionSourceLabel,
  getStatusLabel
} from '../../src/lib/format';

describe('format helpers', () => {
  test('会把秒数格式化成 mm:ss', () => {
    expect(formatDuration(90_000)).toBe('01:30');
  });

  test('会把状态映射为中文标签', () => {
    expect(getStatusLabel('connecting')).toBe('连接中');
    expect(getStatusLabel('editing')).toBe('改代码');
    expect(getStatusLabel('waiting_input')).toBe('等输入');
  });

  test('会把注意力状态映射为用户动作文案', () => {
    expect(getActionLabel('connecting')).toBe('正在连接本地 Codex');
    expect(getActionLabel('waiting_approval')).toBe('等待终端确认');
    expect(getActionLabel('waiting_input')).toBe('等待终端输入');
  });

  test('会把会话来源映射为中文标签', () => {
    expect(getSessionSourceLabel('internal')).toBe('内部桌宠会话');
    expect(getSessionSourceLabel('external')).toBe('外部终端会话');
  });
});
