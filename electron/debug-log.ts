import { appendFileSync } from 'node:fs';
import path from 'node:path';

const LOG_PATH = path.join(process.cwd(), '.tmp-companion-debug.log');

export function resetDebugLog() {
  try {
    appendFileSync(LOG_PATH, `\n==== session ${new Date().toISOString()} ====\n`, 'utf8');
  } catch {
    // 忽略日志错误
  }
}

export function debugLog(scope: string, message: string, payload?: unknown) {
  try {
    const extra = payload === undefined ? '' : ` ${JSON.stringify(payload)}`;
    appendFileSync(LOG_PATH, `[${new Date().toISOString()}] [${scope}] ${message}${extra}\n`, 'utf8');
  } catch {
    // 忽略日志错误
  }
}
