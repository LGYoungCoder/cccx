import type { SessionEvent } from '../../src/types/session.js';

export function createMockEventSequence(workspaceName: string): SessionEvent[] {
  const now = Date.now();
  const workspacePath = 'F:/04_develop/cccx';
  const sessionId = `mock-${workspaceName}`;

  return [
    {
      type: 'session.started',
      sessionId,
      workspaceName,
      workspacePath,
      summary: 'Codex 已上线',
      detail: '等待任务',
      timestamp: now
    },
    {
      type: 'task.analyzing',
      sessionId,
      workspaceName,
      workspacePath,
      summary: '正在分析项目结构',
      detail: '读取目录与入口文件',
      timestamp: now + 3_000
    },
    {
      type: 'task.editing',
      sessionId,
      workspaceName,
      workspacePath,
      summary: '正在修改登录页',
      detail: '更新组件和样式',
      timestamp: now + 7_000
    },
    {
      type: 'task.executing',
      sessionId,
      workspaceName,
      workspacePath,
      summary: '正在运行测试',
      detail: '执行 npm test',
      timestamp: now + 11_000
    },
    {
      type: 'task.waiting_approval',
      sessionId,
      workspaceName,
      workspacePath,
      summary: '等待批准执行命令',
      detail: '需要批准继续写入文件',
      timestamp: now + 15_000
    },
    {
      type: 'task.completed',
      sessionId,
      workspaceName,
      workspacePath,
      summary: '任务已完成',
      detail: '可以查看结果',
      timestamp: now + 19_000
    }
  ];
}

export function startMockCodexStream(listener: (event: SessionEvent) => void) {
  const events = createMockEventSequence('cccx');
  const timers = events.map((event, index) =>
    setTimeout(() => {
      listener(event);
    }, index * 2_000)
  );

  return () => {
    for (const timer of timers) {
      clearTimeout(timer);
    }
  };
}
