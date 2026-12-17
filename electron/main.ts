import { app } from 'electron';
import { BrowserManager } from './browser/BrowserManager';
import { readHardwareAccelerationPreference } from './store/DataStore';

// Windows 11 Taskbar & Notification Identity
if (process.platform === 'win32') {
  app.setAppUserModelId('com.chromeglass.browser');
}

// Windows 11 High-DPI & Sharp Font Rendering
if (process.platform === 'win32') {
  app.commandLine.appendSwitch('high-dpi-support', '1');
}

// Read hardware acceleration preference before app is ready
const hardwareAccelerationEnabled = readHardwareAccelerationPreference();
if (!hardwareAccelerationEnabled) {
  app.disableHardwareAcceleration();
} else {
  app.commandLine.appendSwitch('enable-gpu-rasterization');
  app.commandLine.appendSwitch('enable-features', 'OverlayScrollbar');
}

let browserManager: BrowserManager | null = null;

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    browserManager?.focusMainWindow();
  });

  app.whenReady().then(async () => {
    browserManager = new BrowserManager(hardwareAccelerationEnabled);
    await browserManager.initialize();
  });

  app.on('before-quit', () => {
    browserManager?.shutdown();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
