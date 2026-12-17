import { BrowserWindow, dialog, HandlerDetails, Session, shell, WebContents } from 'electron';
import { SecurityManager } from '../security/SecurityManager';

const AUTH_HOST_PATTERNS = [
  'accounts.google.com',
  'accounts.youtube.com',
  'oauth2.googleapis.com',
  'login.microsoftonline.com',
  'login.live.com',
  'appleid.apple.com',
  'github.com',
  'auth0.com',
  'okta.com',
  'facebook.com',
];

const AUTH_PATH_KEYWORDS = [
  '/gsi/',
  '/oauth',
  '/signin',
  '/login',
  '/auth',
  '/authorize',
  '/servicelogin',
  '/accountchooser',
];

function parseNumericFeature(features: string, key: string): number | undefined {
  const m = features.match(new RegExp(`(?:^|,|\\s)${key}\\s*=\\s*(\\d+)`, 'i'));
  if (!m) return undefined;
  const val = Number(m[1]);
  return Number.isFinite(val) && val > 0 ? val : undefined;
}

export function isAuthOrPopupRequest(details: HandlerDetails): boolean {
  const { url, disposition, features } = details;

  // JavaScript window.open with explicit popup dimensions or 'popup' feature
  if (features && /(width|height|popup|toolbar=no|menubar=no|resizable)/i.test(features)) {
    return true;
  }

  // Electron explicitly classifies JS popups as 'new-window'
  if (disposition === 'new-window') {
    return true;
  }

  // Many OAuth SDKs (including Google Identity Services) open about:blank first, then redirect
  if (!url || url === 'about:blank') {
    return true;
  }

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const pathLower = parsed.pathname.toLowerCase();

    if (host === 'accounts.google.com' || host.endsWith('.accounts.google.com')) {
      return true;
    }

    if (
      AUTH_HOST_PATTERNS.some((h) => host === h || host.endsWith(`.${h}`)) &&
      AUTH_PATH_KEYWORDS.some((kw) => pathLower.includes(kw))
    ) {
      return true;
    }
  } catch {
    // Ignore parse errors
  }

  return false;
}

export function isGoogleAuthUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'accounts.google.com' ||
      host.endsWith('.accounts.google.com') ||
      host === 'oauth2.googleapis.com'
    );
  } catch {
    return false;
  }
}

export class PopupManager {
  private security: SecurityManager;
  private getMainWindow: () => BrowserWindow | null;
  private openPopups = new Set<BrowserWindow>();

  constructor(security: SecurityManager, getMainWindow: () => BrowserWindow | null) {
    this.security = security;
    this.getMainWindow = getMainWindow;
  }

  public attachToWebContents(
    wc: WebContents,
    ses: Session,
    onOpenAsTab: (url: string) => void
  ): void {
    wc.setWindowOpenHandler((details) => {
      const { url, features } = details;

      // Validate protocol (allow about:blank for JS popups that assign location afterward)
      if (url && url !== 'about:blank') {
        const check = this.security.validateWebNavigation(url);
        if (!check.allowed) {
          if (check.external) {
            this.security.handleExternalLink(url);
          }
          return { action: 'deny' };
        }
      }

      // Open OAuth, Google Sign-In (accounts.google.com/gsi/select), and JS popups as genuine
      // opaque Chromium popup windows that preserve window.opener and share the profile session!
      if (isAuthOrPopupRequest(details)) {
        const mainWin = this.getMainWindow();
        const reqWidth = parseNumericFeature(features || '', 'width');
        const reqHeight = parseNumericFeature(features || '', 'height');
        const width = Math.max(420, Math.min(1100, reqWidth ?? 520));
        const height = Math.max(520, Math.min(900, reqHeight ?? 680));

        let x: number | undefined;
        let y: number | undefined;
        if (mainWin && !mainWin.isDestroyed()) {
          const b = mainWin.getBounds();
          x = Math.round(b.x + (b.width - width) / 2);
          y = Math.round(b.y + (b.height - height) / 2);
        }

        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width,
            height,
            x,
            y,
            frame: true,
            transparent: false,
            backgroundColor: '#ffffff',
            autoHideMenuBar: true,
            resizable: true,
            minimizable: true,
            maximizable: true,
            show: true,
            webPreferences: {
              session: ses,
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
              safeDialogs: true,
            },
          },
        };
      }

      // Standard target="_blank" / middle-click links open in a new tab inside Chrome Glass
      if (url && url !== 'about:blank') {
        onOpenAsTab(url);
      }
      return { action: 'deny' };
    });

    wc.on('did-create-window', (popupWin) => {
      this.openPopups.add(popupWin);

      // Ensure popup is cleanly opaque, readable, and never inherits transparency CSS
      popupWin.setBackgroundColor('#ffffff');

      const popupWc = popupWin.webContents;

      popupWc.on('will-navigate', (event, navUrl) => {
        if (navUrl === 'about:blank') return;
        const check = this.security.validateWebNavigation(navUrl);
        if (!check.allowed) {
          event.preventDefault();
          if (check.external) {
            this.security.handleExternalLink(navUrl);
          }
        }
      });

      // Handle nested popups inside OAuth flows (e.g., 2FA / SSO redirect windows)
      this.attachToWebContents(popupWc, ses, onOpenAsTab);

      // Detect if Google blocks an embedded OAuth flow with disallowed_useragent and offer system browser
      popupWc.on('did-finish-load', async () => {
        if (popupWc.isDestroyed()) return;
        const currentUrl = popupWc.getURL();
        if (!isGoogleAuthUrl(currentUrl)) return;
        try {
          const isDisallowed = await popupWc.executeJavaScript(
            `document.body && /disallowed_useragent|This browser or app may not be secure/i.test(document.body.innerText || '')`,
            true
          );
          if (isDisallowed && !popupWin.isDestroyed()) {
            const res = await dialog.showMessageBox(popupWin, {
              type: 'info',
              buttons: ['Open in Default Browser', 'Stay Here'],
              defaultId: 0,
              cancelId: 1,
              title: 'Google Sign-In Notice',
              message: 'Google restricted embedded sign-in for this request.',
              detail:
                'You can complete authentication in your default system browser instead.',
              noLink: true,
            });
            if (res.response === 0) {
              await shell.openExternal(currentUrl);
            }
          }
        } catch {
          // Ignore inspection errors on closed/navigating popups
        }
      });

      popupWin.on('closed', () => {
        this.openPopups.delete(popupWin);
      });
    });
  }

  public closeAll(): void {
    for (const win of this.openPopups) {
      if (!win.isDestroyed()) {
        win.close();
      }
    }
    this.openPopups.clear();
  }
}
