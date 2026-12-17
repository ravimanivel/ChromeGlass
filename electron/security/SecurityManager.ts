import { BrowserWindow, dialog, IpcMainInvokeEvent, Session, session, shell, WebContents } from 'electron';
import { DataStore } from '../store/DataStore';

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['mailto:', 'tel:', 'ms-settings:']);
const SAFE_WEB_PROTOCOLS = new Set(['http:', 'https:', 'about:', 'data:', 'blob:']);

const AUTO_ALLOWED_PERMISSIONS = new Set([
  'clipboard-sanitized-write',
  'fullscreen',
  'pointerLock',
]);

const PROMPT_PERMISSIONS = new Set([
  'media',
  'geolocation',
  'notifications',
  'midi',
  'midiSysex',
  'clipboard-read',
  'openExternal',
  'screen-wake-lock',
  'display-capture',
]);

export class SecurityManager {
  private store: DataStore;
  private configuredSessions = new WeakSet<Session>();
  private mainWindowGetter: () => BrowserWindow | null;

  constructor(store: DataStore, mainWindowGetter: () => BrowserWindow | null) {
    this.store = store;
    this.mainWindowGetter = mainWindowGetter;
  }

  public getProfileWebSession(partition: string): Session {
    const ses = session.fromPartition(partition);
    this.configureWebSession(ses);
    return ses;
  }

  public getDefaultWebSession(): Session {
    return this.getProfileWebSession('persist:chrome-glass-web');
  }

  public createIncognitoSession(tabId: string): Session {
    const ses = session.fromPartition(`chrome-glass-incognito-${tabId}`, { cache: false });
    this.configureWebSession(ses);
    return ses;
  }

  public configureWebSession(ses: Session): void {
    if (this.configuredSessions.has(ses)) return;
    this.configuredSessions.add(ses);

    // Strip Electron/ChromeGlass identifiers from user-agent so sites like Google serve full modern experiences
    const cleanUA = ses
      .getUserAgent()
      .replace(/\s*Electron\/[^\s]+/gi, '')
      .replace(/\s*chrome-glass\/[^\s]+/gi, '');
    ses.setUserAgent(cleanUA);

    // Optional Do Not Track header
    ses.webRequest.onBeforeSendHeaders((details, callback) => {
      const headers = { ...details.requestHeaders };
      if (this.store.getSettings().doNotTrack) {
        headers['DNT'] = '1';
      }
      callback({ requestHeaders: headers });
    });

    // Permission request handler with user persistence
    ses.setPermissionRequestHandler(async (webContents, permission, callback, details) => {
      try {
        if (AUTO_ALLOWED_PERMISSIONS.has(permission)) {
          callback(true);
          return;
        }

        const requestingUrl = details.requestingUrl || webContents.getURL();
        let origin = 'unknown';
        try {
          origin = new URL(requestingUrl).origin;
        } catch {
          callback(false);
          return;
        }

        const saved = this.store.getPermissionStatus(origin, permission);
        if (saved === 'allow') {
          callback(true);
          return;
        }
        if (saved === 'deny') {
          callback(false);
          return;
        }

        if (!PROMPT_PERMISSIONS.has(permission)) {
          callback(false);
          return;
        }

        const win = this.mainWindowGetter();
        const result = await dialog.showMessageBox(win ?? undefined!, {
          type: 'question',
          buttons: ['Allow', 'Block'],
          defaultId: 1,
          cancelId: 1,
          title: 'Website Permission Request',
          message: `${origin} wants to use: ${permission}`,
          detail: 'You can change this anytime in Chrome Glass Settings → Site Permissions.',
          noLink: true,
        });

        const allowed = result.response === 0;
        this.store.setPermission(origin, permission, allowed ? 'allow' : 'deny');
        callback(allowed);
      } catch (err) {
        console.error('[SecurityManager] Permission handler error:', err);
        callback(false);
      }
    });

    ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
      if (AUTO_ALLOWED_PERMISSIONS.has(permission)) return true;
      if (!requestingOrigin) return false;
      const saved = this.store.getPermissionStatus(requestingOrigin, permission);
      if (saved === 'allow') return true;
      if (saved === 'deny') return false;
      return false;
    });
  }

  public hardenAppRenderer(contents: WebContents): void {
    // Prevent the Chrome Glass UI shell itself from navigating to arbitrary remote sites
    contents.on('will-navigate', (event, url) => {
      const devUrl = process.env.VITE_DEV_SERVER_URL;
      const isAllowedDev = devUrl && url.startsWith(devUrl);
      const isLocalFile = url.startsWith('file://');
      if (!isAllowedDev && !isLocalFile) {
        event.preventDefault();
      }
    });

    contents.setWindowOpenHandler(() => {
      return { action: 'deny' };
    });
  }

  public validateWebNavigation(url: string): { allowed: boolean; external?: boolean } {
    try {
      const parsed = new URL(url);
      if (SAFE_WEB_PROTOCOLS.has(parsed.protocol)) {
        return { allowed: true };
      }
      if (ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
        return { allowed: false, external: true };
      }
      return { allowed: false };
    } catch {
      return { allowed: false };
    }
  }

  public async handleExternalLink(url: string): Promise<void> {
    try {
      const parsed = new URL(url);
      if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) return;
      const win = this.mainWindowGetter();
      const result = await dialog.showMessageBox(win ?? undefined!, {
        type: 'question',
        buttons: ['Open External App', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        title: 'Open External Application',
        message: `Open "${url}" with your default Windows application?`,
        noLink: true,
      });
      if (result.response === 0) {
        await shell.openExternal(url);
      }
    } catch (err) {
      console.error('[SecurityManager] External link error:', err);
    }
  }

  public assertTrustedIpcSender(event: IpcMainInvokeEvent, mainWindow: BrowserWindow | null): void {
    if (!mainWindow || mainWindow.isDestroyed()) {
      throw new Error('Unauthorized IPC: main window unavailable');
    }
    if (event.sender.id !== mainWindow.webContents.id) {
      throw new Error('Unauthorized IPC: sender is not the trusted Chrome Glass shell');
    }
  }
}
