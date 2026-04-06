import { contextBridge, ipcRenderer } from 'electron';

console.log('[preload] loaded');

const api = {
  getSnapshot() {
    console.log('[preload] getSnapshot invoked');
    return ipcRenderer.invoke('companion:get-snapshot');
  },
  subscribeSession(listener: (event: unknown) => void) {
    const wrapped = (_event: unknown, payload: unknown) => {
      listener(payload);
    };

    ipcRenderer.on('companion:session', wrapped);
    return () => {
      ipcRenderer.removeListener('companion:session', wrapped);
    };
  },
  subscribeSnapshot(listener: (snapshot: unknown) => void) {
    const wrapped = (_event: unknown, payload: unknown) => {
      listener(payload);
    };

    ipcRenderer.on('companion:snapshot', wrapped);
    return () => {
      ipcRenderer.removeListener('companion:snapshot', wrapped);
    };
  },
  subscribeSelection(listener: (sessionId: string) => void) {
    const wrapped = (_event: unknown, payload: { sessionId?: unknown }) => {
      if (typeof payload?.sessionId === 'string') {
        listener(payload.sessionId);
      }
    };

    ipcRenderer.on('companion:select-session', wrapped);
    return () => {
      ipcRenderer.removeListener('companion:select-session', wrapped);
    };
  },
  sendCommand(command: string, payload?: Record<string, unknown>) {
    ipcRenderer.send('companion:command', { command, payload });
  }
};

contextBridge.exposeInMainWorld('codexCompanion', api);
console.log('[preload] codexCompanion exposed');
