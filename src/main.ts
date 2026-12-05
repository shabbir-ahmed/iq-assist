import { app, BrowserWindow, ipcMain, powerMonitor, session, shell } from 'electron';
import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdirSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { CaptureController } from './controller';
import type { SourceList } from './shared';

const exec = promisify(execFile);
if (process.env.IQA_RUNTIME_DIR) {
  if (!path.isAbsolute(process.env.IQA_RUNTIME_DIR)) throw new Error('Runtime directory must be absolute.');
  mkdirSync(process.env.IQA_RUNTIME_DIR, { recursive: true });
  app.setPath('userData', process.env.IQA_RUNTIME_DIR);
}
const helper = app.isPackaged
  ? path.join(process.resourcesPath, 'InterviewAudioHelper.app', 'Contents', 'MacOS', 'InterviewAudioHelper')
  : path.join(app.getAppPath(), 'build', 'native', 'InterviewAudioHelper.app', 'Contents', 'MacOS', 'InterviewAudioHelper');
const controller = new CaptureController(() => spawn(helper, ['--capture'], { stdio: ['pipe', 'pipe', 'pipe'] }));
let window: BrowserWindow | undefined;
let quitting = false;
let tone: ChildProcessWithoutNullStreams | undefined;
const qualificationPath = process.env.IQA_QUALIFICATION_LOG;
let qualificationLogging = Boolean(qualificationPath);
// Qualification logs are opt-in, metadata-only, and never contain source names or audio.
if (qualificationPath && !path.isAbsolute(qualificationPath)) throw new Error('Qualification log must be an absolute path.');
controller.on('state', state => {
  window?.webContents.send('capture:changed', state);
  if (qualificationPath && qualificationLogging) {
    const { phase, generation, peak, rms, callbacks, samples, stopDurationMs, forcedStop, cleanupErrors, reason } = state;
    try {
      appendFileSync(qualificationPath, JSON.stringify({ monotonicMs: performance.now(), phase, generation,
        peak, rms, callbacks, samples, stopDurationMs, forcedStop, cleanupErrors, reason }) + '\n', { mode: 0o600 });
    } catch { qualificationLogging = false; console.error('Qualification logging failed; audio controls remain available.'); }
  }
});

async function listSources(): Promise<SourceList> {
  const { stdout } = await exec(helper, ['--list'], { timeout: 5000, maxBuffer: 2 * 1024 * 1024 });
  const result = JSON.parse(stdout.trim());
  if (result.type !== 'sources' || !Array.isArray(result.sources) || !result.output) throw new Error('Could not read audio sources.');
  return { sources: result.sources, output: result.output };
}
function stopTone(): void { tone?.kill('SIGTERM'); tone = undefined; }
function registerIPC(): void {
  const handle = (channel: string, fn: (...args: any[]) => unknown) => {
    ipcMain.handle(channel, (event, ...args) => {
      if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) {
        throw new Error('Unauthorized window.');
      }
      return fn(...args);
    });
  };
  handle('capture:sources', listSources);
  handle('capture:state', () => controller.snapshot());
  handle('capture:start', selection => controller.start(selection));
  handle('capture:stop', () => controller.stop());
  handle('capture:privacy', () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security'));
  handle('capture:stop-tone', stopTone);
  handle('capture:tone', async () => {
    if (tone) return { pid: tone.pid };
    const child = spawn(helper, ['--tone'], { stdio: ['pipe', 'pipe', 'pipe'] });
    tone = child;
    child.stdout.resume(); child.stderr.resume();
    child.on('error', () => { if (tone === child) tone = undefined; });
    child.on('close', () => { if (tone === child) tone = undefined; });
    return { pid: child.pid };
  });
}

function createWindow(): void {
  window = new BrowserWindow({ width: 1040, height: 820, minWidth: 760, minHeight: 650,
    title: 'Interview Question Assistant — Audio Capture', backgroundColor: '#f4f5f7',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true,
      nodeIntegration: false, sandbox: true, webSecurity: true, devTools: !app.isPackaged }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.on('close', event => {
    if (!quitting) { event.preventDefault(); app.quit(); }
  });
  void window.loadFile(path.join(__dirname, 'ui', 'index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { window?.show(); window?.focus(); });
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    registerIPC(); createWindow();
    powerMonitor.on('suspend', () => { void controller.stop(); stopTone(); });
    powerMonitor.on('lock-screen', () => { void controller.stop(); stopTone(); });
  });
  app.on('before-quit', event => {
    if (quitting) return;
    event.preventDefault();
    quitting = true; stopTone();
    void controller.stop().finally(() => app.quit());
  });
  app.on('window-all-closed', () => app.quit());
}
