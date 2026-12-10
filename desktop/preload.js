const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
  setWindowMode: (mode) => ipcRenderer.send('window:set-mode', mode),
  toggleMemoWindow: (sessionId) => ipcRenderer.send('window:toggle-memo', sessionId),
  closeMemoWindow: () => ipcRenderer.send('window:close-memo'),
  resizeMemoWindow: (width, height) => ipcRenderer.send('window:resize-memo', { width, height }),
  setAlwaysOnTop: (flag) => ipcRenderer.send('window:set-always-on-top', flag),
  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.send('window:toggle-maximize'),
  closeWindow: () => ipcRenderer.send('window:close'),
  onMaximizedChanged: (cb) => {
    const handler = (_event, isMax) => cb(Boolean(isMax));
    ipcRenderer.on('window:maximized-changed', handler);
    return () => ipcRenderer.removeListener('window:maximized-changed', handler);
  },
  onHotkey: (cb) => {
    const handler = (_event, action) => cb(String(action));
    ipcRenderer.on('app:hotkey', handler);
    return () => ipcRenderer.removeListener('app:hotkey', handler);
  },
  getHotkeys: () => ipcRenderer.invoke('hotkeys:get'),
  setHotkeys: (map) => ipcRenderer.invoke('hotkeys:set', map),
  resetHotkeys: () => ipcRenderer.invoke('hotkeys:reset'),
  onHotkeysUpdated: (cb) => {
    const handler = (_event, map) => cb(map);
    ipcRenderer.on('hotkeys:updated', handler);
    return () => ipcRenderer.removeListener('hotkeys:updated', handler);
  },
});
