const { app, BrowserWindow, globalShortcut, ipcMain, screen, nativeImage } = require('electron');
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const BACKEND_DIR = path.join(ROOT_DIR, 'backend');
const ICON_PNG_PATH = path.join(__dirname, 'assets', 'icon.png');
const BACKEND_HOST = '127.0.0.1';
const BACKEND_PORT = 8000;
const APP_URL = process.env.ECHOMIND_UI_URL || `http://${BACKEND_HOST}:${BACKEND_PORT}`;

function getLogPath() {
  try {
    if (app.isPackaged) {
      const dir = app.getPath('userData');
      fs.mkdirSync(dir, { recursive: true });
      return path.join(dir, 'startup.log');
    }
  } catch {
    // fallback below
  }
  return path.join(__dirname, 'startup.log');
}

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    fs.appendFileSync(getLogPath(), line, 'utf8');
  } catch {
    // ignore
  }
}

try {
  fs.writeFileSync(getLogPath(), '', 'utf8');
} catch {
  // ignore
}

process.on('uncaughtException', (err) => {
  log(`UNCAUGHT_EXCEPTION: ${err.stack || err.message}`);
});
process.on('unhandledRejection', (err) => {
  log(`UNHANDLED_REJECTION: ${err && err.stack ? err.stack : String(err)}`);
});

let mainWindow = null;
let memoWindow = null;
let backendProc = null;

const DEFAULT_HOTKEYS = {
  toggle_hud: 'Alt+Shift+H',
  answer_latest: 'Alt+Shift+A',
  toggle_record: 'Alt+Shift+R',
  toggle_memo: 'Alt+Shift+M',
  toggle_focus: 'Alt+Shift+F',
  toggle_lang: 'Alt+Shift+L',
  scroll_up: 'Alt+Shift+Up',
  scroll_down: 'Alt+Shift+Down',
};
let currentHotkeys = { ...DEFAULT_HOTKEYS };

function hotkeysFilePath() {
  return path.join(app.getPath('userData'), 'hotkeys.json');
}

function loadSavedHotkeys() {
  try {
    const p = hotkeysFilePath();
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        currentHotkeys = { ...DEFAULT_HOTKEYS, ...parsed };
      }
    }
  } catch (err) {
    log(`Failed to load hotkeys: ${err.message}`);
  }
}

function saveHotkeys(map) {
  try {
    const p = hotkeysFilePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(map, null, 2), 'utf8');
  } catch (err) {
    log(`Failed to save hotkeys: ${err.message}`);
  }
}

function applyGlobalHotkeys(map) {
  globalShortcut.unregisterAll();
  const next = { ...DEFAULT_HOTKEYS };
  for (const key of Object.keys(DEFAULT_HOTKEYS)) {
    const val = map && typeof map[key] === 'string' ? map[key].trim() : DEFAULT_HOTKEYS[key];
    next[key] = val;
  }

  const failed = [];
  for (const [action, accelerator] of Object.entries(next)) {
    if (!accelerator) continue;
    try {
      const ok = globalShortcut.register(accelerator, () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (action === 'toggle_hud') {
          if (mainWindow.isVisible()) {
            mainWindow.hide();
            if (memoWindow && !memoWindow.isDestroyed()) memoWindow.hide();
          } else {
            mainWindow.showInactive();
            if (memoWindow && !memoWindow.isDestroyed()) memoWindow.showInactive();
          }
        } else {
          mainWindow.webContents.send('app:hotkey', action);
        }
      });
      if (!ok) {
        failed.push({ action, accelerator });
      }
    } catch (err) {
      log(`Hotkey register error (${action} -> ${accelerator}): ${err.message}`);
      failed.push({ action, accelerator });
    }
  }

  currentHotkeys = next;
  saveHotkeys(currentHotkeys);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('hotkeys:updated', currentHotkeys);
  }
  return { ok: failed.length === 0, hotkeys: currentHotkeys, failed };
}

function checkBackendHealth() {
  return new Promise((resolve) => {
    const req = http.get(
      { host: BACKEND_HOST, port: BACKEND_PORT, path: '/api/health', timeout: 1000 },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      },
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensureBackendRunning() {
  if (await checkBackendHealth()) {
    log('Backend already running on 127.0.0.1:8000');
    return true;
  }

  const packagedBackendExe = path.join(process.resourcesPath || '', 'backend', 'echomind-backend.exe');
  if (app.isPackaged && fs.existsSync(packagedBackendExe)) {
    const userDataDir = app.getPath('userData');
    fs.mkdirSync(userDataDir, { recursive: true });
    const frontendDist = path.join(process.resourcesPath, 'frontend-dist');
    const bundledModels = path.join(process.resourcesPath, 'models');
    log(`Spawning packaged backend: ${packagedBackendExe} (dataDir=${userDataDir})`);

    backendProc = spawn(packagedBackendExe, [], {
      cwd: path.dirname(packagedBackendExe),
      windowsHide: true,
      stdio: 'ignore',
      env: {
        ...process.env,
        ECHOMIND_DATA_DIR: userDataDir,
        ECHOMIND_FRONTEND_DIST: frontendDist,
        ECHOMIND_BUNDLED_MODELS_DIR: bundledModels,
        ECHOMIND_HOST: BACKEND_HOST,
        ECHOMIND_PORT: String(BACKEND_PORT),
      },
    });
  } else {
    const venvPython = path.join(BACKEND_DIR, '.venv', 'Scripts', 'python.exe');
    const pythonBin = fs.existsSync(venvPython) ? venvPython : 'python';
    log(`Spawning dev backend with: ${pythonBin}`);

    backendProc = spawn(
      pythonBin,
      ['-m', 'uvicorn', 'app.main:app', '--host', BACKEND_HOST, '--port', String(BACKEND_PORT)],
      {
        cwd: BACKEND_DIR,
        windowsHide: true,
        stdio: 'ignore',
      },
    );
  }

  backendProc.on('error', (err) => {
    log(`Backend spawn error: ${err.message}`);
  });
  backendProc.on('exit', (code) => {
    log(`Backend exited with code ${code}`);
    backendProc = null;
  });

  // Allow up to 30s on cold first start (Windows Defender scan of packaged exe)
  for (let i = 0; i < 120; i += 1) {
    if (await checkBackendHealth()) {
      log(`Backend became ready after ${(i + 1) * 250}ms`);
      return true;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  log('Backend health check timed out after 30s');
  return false;
}

function stopManagedBackend() {
  if (!backendProc) return;
  try {
    if (process.platform === 'win32' && backendProc.pid) {
      spawn('taskkill', ['/pid', String(backendProc.pid), '/f', '/t'], {
        windowsHide: true,
        stdio: 'ignore',
      });
    } else {
      backendProc.kill();
    }
  } catch {
    // ignore
  }
  backendProc = null;
}

function loadAppIcon() {
  try {
    if (fs.existsSync(ICON_PNG_PATH)) {
      const img = nativeImage.createFromPath(ICON_PNG_PATH);
      if (!img.isEmpty()) return img;
    }
  } catch (err) {
    log(`Icon load warning: ${err.message}`);
  }
  return undefined;
}

function createWindow() {
  log(`Creating mainWindow -> ${APP_URL}`);
  mainWindow = new BrowserWindow({
    width: 1260,
    height: 820,
    minWidth: 360,
    minHeight: 280,
    show: true,
    transparent: true,
    frame: false,
    hasShadow: false,
    alwaysOnTop: false,
    backgroundColor: '#00000000',
    icon: loadAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    log('mainWindow ready-to-show');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.moveTop();
      mainWindow.focus();
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    log(`mainWindow did-finish-load: ${mainWindow.webContents.getURL()}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.moveTop();
      mainWindow.focus();
      log(`mainWindow visible=${mainWindow.isVisible()} bounds=${JSON.stringify(mainWindow.getBounds())}`);
    }
  });

  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    log(`mainWindow did-fail-load (${code}) ${desc} -> ${url}`);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadURL(APP_URL);
      }
    }, 1000);
  });

  mainWindow.loadURL(APP_URL);

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false);
  });

  mainWindow.on('closed', () => {
    log('mainWindow closed');
    mainWindow = null;
    if (memoWindow && !memoWindow.isDestroyed()) {
      memoWindow.close();
      memoWindow = null;
    }
  });
}

function toggleMemoWindow(sessionId) {
  if (memoWindow && !memoWindow.isDestroyed()) {
    memoWindow.close();
    memoWindow = null;
    return;
  }

  const mainBounds = mainWindow
    ? mainWindow.getBounds()
    : { x: 120, y: 120, width: 440, height: 650 };
  const memoW = 300;
  const memoH = 360;
  const x = Math.max(16, mainBounds.x - memoW - 14);
  const y = mainBounds.y;

  memoWindow = new BrowserWindow({
    width: memoW,
    height: memoH,
    minWidth: 220,
    minHeight: 160,
    x,
    y,
    show: true,
    transparent: true,
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    resizable: true,
    backgroundColor: '#00000000',
    icon: loadAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  memoWindow.setAlwaysOnTop(true, 'screen-saver');
  const url = `${APP_URL}/?view=memo&sessionId=${encodeURIComponent(sessionId || '')}`;
  memoWindow.loadURL(url);
  memoWindow.on('closed', () => {
    memoWindow = null;
  });
}

app.whenReady().then(async () => {
  log('app.whenReady fired');
  loadSavedHotkeys();
  await ensureBackendRunning();
  createWindow();
  applyGlobalHotkeys(currentHotkeys);

  ipcMain.handle('hotkeys:get', () => ({
    hotkeys: currentHotkeys,
    defaults: DEFAULT_HOTKEYS,
  }));

  ipcMain.handle('hotkeys:set', (_event, nextMap) => {
    return applyGlobalHotkeys(nextMap);
  });

  ipcMain.handle('hotkeys:reset', () => {
    return applyGlobalHotkeys(DEFAULT_HOTKEYS);
  });

  ipcMain.on('window:set-mode', (event, mode) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) return;
    const { width: workW, x: workX, y: workY } = screen.getPrimaryDisplay().workArea;

    if (mode === 'interview') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      const w = 440;
      const h = 650;
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
      mainWindow.setBounds({ x: workX + workW - w - 24, y: workY + 48, width: w, height: h }, true);
      mainWindow.setBackgroundColor('#00000000');
    } else if (mode === 'classroom_mini') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      const w = 400;
      const h = 540;
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
      mainWindow.setBounds({ x: workX + workW - w - 24, y: workY + 48, width: w, height: h }, true);
      mainWindow.setBackgroundColor('#00000000');
    } else {
      mainWindow.setAlwaysOnTop(false);
      mainWindow.setSize(1260, 820, true);
      mainWindow.center();
      if (memoWindow && !memoWindow.isDestroyed()) {
        memoWindow.close();
        memoWindow = null;
      }
    }
  });

  ipcMain.on('window:toggle-memo', (_event, sessionId) => {
    toggleMemoWindow(sessionId);
  });

  ipcMain.on('window:close-memo', () => {
    if (memoWindow && !memoWindow.isDestroyed()) {
      memoWindow.close();
      memoWindow = null;
    }
  });

  ipcMain.on('window:resize-memo', (_event, payload) => {
    if (!memoWindow || memoWindow.isDestroyed()) return;
    const w = Math.max(220, Math.min(720, Math.round(Number(payload?.width) || 300)));
    const h = Math.max(160, Math.min(820, Math.round(Number(payload?.height) || 360)));
    memoWindow.setSize(w, h, false);
  });

  ipcMain.on('window:set-always-on-top', (_event, flag) => {
    if (mainWindow) mainWindow.setAlwaysOnTop(Boolean(flag), 'screen-saver');
  });

  ipcMain.on('window:minimize', () => {
    if (mainWindow) mainWindow.minimize();
  });

  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  ipcMain.on('window:close', () => {
    if (mainWindow) mainWindow.close();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  stopManagedBackend();
});

app.on('window-all-closed', () => {
  stopManagedBackend();
  if (process.platform !== 'darwin') app.quit();
});
