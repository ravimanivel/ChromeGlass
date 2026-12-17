import path from 'path';
import { app, BrowserWindow, dialog, ipcMain, screen, Session, shell } from 'electron';
import {
  BrowserSettings,
  ClearBrowsingDataOptions,
  ClearDataTimeRange,
  INTERNAL_URLS,
  PasswordSaveInput,
  SearchEngineId,
  TabGroup,
  TabGroupColor,
  TransparencyMode,
  TransparencySettings,
  WindowStateInfo,
} from '../../shared/types';
import { DataStore } from '../store/DataStore';
import { SecurityManager } from '../security/SecurityManager';
import { AutocompleteManager } from './AutocompleteManager';
import { BrowserImportManager } from './BrowserImportManager';
import { DownloadManager } from './DownloadManager';
import { ExtensionManager } from './ExtensionManager';
import { NavigationManager } from './NavigationManager';
import { PasswordManager } from './PasswordManager';
import { PopupManager } from './PopupManager';
import { GUEST_PROFILE_ID, ProfileManager } from './ProfileManager';
import { SessionManager } from './SessionManager';
import { TabManager } from './TabManager';
import { TransparencyEngine } from './TransparencyEngine';
import { UpdateManager } from './UpdateManager';

export class BrowserManager {
  private mainWindow: BrowserWindow | null = null;
  private profiles: ProfileManager;
  private store: DataStore;
  private sessions: SessionManager;
  private security: SecurityManager;
  private popups: PopupManager;
  private transparency: TransparencyEngine;
  private navigation: NavigationManager;
  private downloads: DownloadManager;
  private passwords: PasswordManager;
  private extensions: ExtensionManager;
  private autocomplete: AutocompleteManager;
  private browserImporter: BrowserImportManager;
  private updater: UpdateManager;
  private tabs: TabManager;
  private activeWebSession: Session | null = null;
  private ipcRegistered = false;
  private isRecreatingWindow = false;
  private resizeStartBounds: Electron.Rectangle | null = null;
  private virtualMaximized = false;
  private preMaximizeBounds: Electron.Rectangle | null = null;

  constructor(hardwareAccelerationEnabled: boolean) {
    this.profiles = new ProfileManager();
    this.store = new DataStore(this.profiles.getActiveProfileId(), this.profiles.isGuest());
    this.sessions = new SessionManager(this.profiles.getActiveProfileId(), this.profiles.isGuest());
    this.transparency = new TransparencyEngine();
    this.transparency.setHardwareAccelerationState(hardwareAccelerationEnabled);
    this.navigation = new NavigationManager();
    this.security = new SecurityManager(this.store, () => this.mainWindow);
    this.popups = new PopupManager(this.security, () => this.mainWindow);
    this.downloads = new DownloadManager(this.store, (list) => {
      this.sendToRenderer('downloads:updated', list);
    });
    this.passwords = new PasswordManager(this.store, () => {
      this.sendToRenderer('passwords:updated', null);
    });
    this.extensions = new ExtensionManager(
      this.store,
      () => this.getActiveWebSession(),
      () => this.mainWindow,
      (list) => this.sendToRenderer('extensions:updated', list)
    );

    this.tabs = new TabManager({
      store: this.store,
      security: this.security,
      downloads: this.downloads,
      navigation: this.navigation,
      transparency: this.transparency,
      passwords: this.passwords,
      popups: this.popups,
      sessions: this.sessions,
      getWebSession: () => this.getActiveWebSession(),
      onTabsChanged: (tabs, activeTabId, groups) => {
        this.sendToRenderer('tabs:updated', { tabs, activeTabId, groups });
      },
      onFindResult: (result) => {
        this.sendToRenderer('find:result', result);
      },
      onShortcut: (action) => {
        this.handleShortcutAction(action);
      },
      onPasswordPrompt: (payload) => {
        this.sendToRenderer('passwords:prompt', payload);
      },
    });

    this.autocomplete = new AutocompleteManager(this.store, () => this.tabs.getState().tabs);
    this.browserImporter = new BrowserImportManager(this.store);
    this.updater = new UpdateManager((status) => {
      this.sendToRenderer('updater:status', status);
    });
  }

  private getActiveWebSession(): Session {
    if (!this.activeWebSession) {
      this.activeWebSession = this.security.getProfileWebSession(this.profiles.getSessionPartition());
      this.downloads.attachToSession(this.activeWebSession);
    }
    return this.activeWebSession;
  }

  public async initialize(): Promise<void> {
    this.registerIpcHandlers();
    await this.createMainWindow();
    await this.extensions.loadPersistedExtensions();
    this.openInitialTabs();

    // Silent background check for minor updates 6 seconds after startup
    setTimeout(() => {
      if (this.store.getSettings().autoCheckUpdates) {
        this.updater.checkForUpdates().catch(() => {});
      }
    }, 6_000);
  }

  private async switchActiveProfile(profileId: string): Promise<void> {
    if (profileId === this.profiles.getActiveProfileId()) return;
    if (!this.profiles.isGuest()) {
      const fullSnap = this.tabs.getFullPersistableSession();
      this.sessions.markCleanShutdown(fullSnap.tabs, fullSnap.groups, fullSnap.activeIndex);
    }

    if (!this.profiles.switchProfile(profileId)) return;

    this.popups.closeAll();
    this.tabs.destroyAll();
    this.activeWebSession = null;
    this.store.switchProfile(this.profiles.getActiveProfileId(), this.profiles.isGuest());
    this.sessions.switchProfile(this.profiles.getActiveProfileId(), this.profiles.isGuest());
    this.getActiveWebSession();
    await this.extensions.loadPersistedExtensions();
    this.openInitialTabs();

    const nextSettings = this.store.getSettings();
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.transparency.applyWindowOpacity(this.mainWindow, nextSettings.transparency);
    }
    this.sendToRenderer('profile:changed', this.profiles.getState());
    this.sendToRenderer('settings:updated', nextSettings);
    this.sendToRenderer('downloads:updated', this.downloads.list());
    this.sendToRenderer('passwords:updated', null);
    this.sendToRenderer('extensions:updated', this.extensions.list());
  }

  public focusMainWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
    if (this.mainWindow.isMinimized()) this.mainWindow.restore();
    this.mainWindow.focus();
  }

  public shutdown(): void {
    if (this.isRecreatingWindow) return;
    const fullSnap = this.tabs.getFullPersistableSession();
    this.sessions.markCleanShutdown(fullSnap.tabs, fullSnap.groups, fullSnap.activeIndex);
    this.store.saveSessionTabs(
      fullSnap.tabs.map((t) => ({ url: t.url, title: t.title })),
      fullSnap.activeIndex
    );
    this.popups.closeAll();
    this.tabs.destroyAll();
    this.store.saveNow();
  }

  private async createMainWindow(
    previousBounds?: { x: number; y: number; width: number; height: number }
  ): Promise<void> {
    const settings = this.store.getSettings();
    const preloadPath = path.join(__dirname, '..', 'preload.js');
    const winOptions = this.transparency.getWindowOptions(settings, preloadPath, previousBounds);

    const win = new BrowserWindow(winOptions);
    this.mainWindow = win;

    // Ensure main window session also tracks downloads (e.g. CSV/HTML/JSON exports)
    this.downloads.attachToSession(win.webContents.session);

    this.security.hardenAppRenderer(win.webContents);
    this.transparency.attachWindowLifecycleGuards(win, () => this.store.getSettings());
    this.tabs.attachWindow(win);

    win.on('maximize', () => this.emitWindowState());
    win.on('unmaximize', () => this.emitWindowState());
    win.on('enter-full-screen', () => this.emitWindowState());
    win.on('leave-full-screen', () => this.emitWindowState());
    win.on('focus', () => this.emitWindowState());
    win.on('blur', () => this.emitWindowState());

    win.on('closed', () => {
      if (!this.isRecreatingWindow) {
        this.mainWindow = null;
      }
    });

    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) {
        this.transparency.applyWindowOpacity(win, this.store.getSettings().transparency);
        win.show();
        this.emitWindowState();
      }
    });

    const devServerUrl = process.env.VITE_DEV_SERVER_URL;
    if (devServerUrl) {
      await win.loadURL(devServerUrl);
    } else {
      const indexHtmlPath = path.join(__dirname, '..', '..', '..', 'dist', 'index.html');
      await win.loadFile(indexHtmlPath);
    }
  }

  private openInitialTabs(): void {
    const settings = this.store.getSettings();

    // Crash recovery OR "Continue where you left off" restores full tabs, order, active tab, pinned tabs & groups
    if (settings.startupPage === 'restore' || this.sessions.didCrashLastRun()) {
      const recoverable = this.sessions.getRecoverableSession();
      if (recoverable && recoverable.tabs.length > 0) {
        this.tabs.restoreSessionSnapshot(recoverable);
        return;
      }
      // Fallback to legacy store lastSessionTabs on first upgrade
      const last = this.store.getLastSession();
      if (last.tabs.length > 0) {
        last.tabs.forEach((saved, idx) => {
          this.tabs.createTab(saved.url, { active: idx === last.activeIndex });
        });
        return;
      }
    }

    if (settings.startupPage === 'custom') {
      const urls =
        Array.isArray(settings.startupUrls) && settings.startupUrls.length > 0
          ? settings.startupUrls.filter((u) => u && u.trim())
          : settings.startupUrl
            ? [settings.startupUrl]
            : [];
      if (urls.length > 0) {
        urls.forEach((u, idx) => this.tabs.createTab(u, { active: idx === 0 }));
        return;
      }
    }

    this.tabs.createTab(INTERNAL_URLS.NEWTAB, { active: true });
  }

  private async switchTransparencyMode(mode: TransparencyMode): Promise<BrowserSettings> {
    const updated = this.store.updateSettings({
      transparency: {
        ...this.store.getSettings().transparency,
        mode,
      },
    });

    if (this.transparency.getActiveMode() === mode) {
      this.sendToRenderer('settings:updated', updated);
      this.emitWindowState();
      return updated;
    }

    const oldWin = this.mainWindow;
    const prevBounds = oldWin && !oldWin.isDestroyed() ? oldWin.getBounds() : undefined;
    const wasMaximized = oldWin && !oldWin.isDestroyed() ? oldWin.isMaximized() : false;

    this.isRecreatingWindow = true;
    try {
      this.tabs.detachWindow();
      await this.createMainWindow(prevBounds);
      if (wasMaximized && this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.maximize();
      }
      await this.tabs.refreshAllWebpageTransparency(updated);
      if (oldWin && !oldWin.isDestroyed()) {
        oldWin.destroy();
      }
    } finally {
      this.isRecreatingWindow = false;
    }

    this.sendToRenderer('settings:updated', updated);
    this.emitWindowState();
    return updated;
  }

  private handleShortcutAction(action: string): void {
    if (action === 'toggle-fullscreen') {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.setFullScreen(!this.mainWindow.isFullScreen());
      }
      return;
    }

    if (action === 'toggle-webpage-transparency') {
      const current = this.store.getSettings();
      const updated = this.store.updateSettings({
        transparency: {
          ...current.transparency,
          webpageTransparency: !current.transparency.webpageTransparency,
        },
      });
      this.tabs.refreshAllWebpageTransparency(updated);
      this.sendToRenderer('settings:updated', updated);
      return;
    }

    this.sendToRenderer('shortcut:action', action);
  }

  private getWindowState(): WindowStateInfo {
    const win = this.mainWindow;
    const alive = !!win && !win.isDestroyed();
    return {
      isMaximized: alive ? win.isMaximized() || this.virtualMaximized : false,
      isFullScreen: alive ? win.isFullScreen() : false,
      isFocused: alive ? win.isFocused() : false,
      transparencyDiagnostics: this.transparency.getDiagnostics(win),
    };
  }

  public setWindowBoundsSafe(bounds: Electron.Rectangle): void {
    const win = this.mainWindow;
    if (!win || win.isDestroyed()) return;
    const prevResizable = win.isResizable();
    if (!prevResizable) win.setResizable(true);
    win.setMinimumSize(720, 480);
    win.setBounds(bounds, false);
  }

  public toggleMaximizeSafe(): boolean {
    const win = this.mainWindow;
    if (!win || win.isDestroyed()) return false;

    const isTrueAlphaWin = process.platform === 'win32' && this.transparency.getActiveMode() === 'true-alpha';

    if (isTrueAlphaWin) {
      if (this.virtualMaximized) {
        this.virtualMaximized = false;
        if (this.preMaximizeBounds) {
          this.setWindowBoundsSafe(this.preMaximizeBounds);
          this.preMaximizeBounds = null;
        }
      } else {
        this.preMaximizeBounds = win.getBounds();
        const display = screen.getDisplayMatching(this.preMaximizeBounds);
        this.virtualMaximized = true;
        this.setWindowBoundsSafe(display.workArea);
      }
      this.emitWindowState();
      return this.virtualMaximized;
    }

    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
    return win.isMaximized();
  }

  private emitWindowState(): void {
    this.sendToRenderer('window:state-changed', this.getWindowState());
  }

  private sendToRenderer(channel: string, payload: unknown): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, payload);
    }
  }

  private registerIpcHandlers(): void {
    if (this.ipcRegistered) return;
    this.ipcRegistered = true;

    const handle = <TArgs extends unknown[], TResult>(
      channel: string,
      fn: (...args: TArgs) => TResult | Promise<TResult>
    ) => {
      ipcMain.handle(channel, (event, ...args) => {
        this.security.assertTrustedIpcSender(event, this.mainWindow);
        return fn(...(args as TArgs));
      });
    };

    // Window controls
    handle('window:minimize', () => {
      this.mainWindow?.minimize();
    });

    handle('window:maximize-toggle', () => {
      return this.toggleMaximizeSafe();
    });

    handle('window:close', () => {
      this.mainWindow?.close();
    });

    handle('window:toggle-fullscreen', () => {
      if (!this.mainWindow || this.mainWindow.isDestroyed()) return false;
      const next = !this.mainWindow.isFullScreen();
      this.mainWindow.setFullScreen(next);
      return next;
    });

    handle('window:get-state', () => this.getWindowState());

    handle('window:start-resize', () => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.resizeStartBounds = this.mainWindow.getBounds();
      }
    });

    handle('window:resize-by-delta', (edge: string, dx: number, dy: number) => {
      if (
        !this.mainWindow ||
        this.mainWindow.isDestroyed() ||
        this.mainWindow.isMaximized() ||
        this.virtualMaximized
      ) {
        return;
      }
      const base = this.resizeStartBounds || this.mainWindow.getBounds();
      const minW = 720;
      const minH = 480;
      let { x, y, width, height } = base;

      if (edge.includes('e')) {
        width = Math.max(minW, base.width + dx);
      }
      if (edge.includes('s')) {
        height = Math.max(minH, base.height + dy);
      }
      if (edge.includes('w')) {
        const nextW = Math.max(minW, base.width - dx);
        x = base.x + (base.width - nextW);
        width = nextW;
      }
      if (edge.includes('n')) {
        const nextH = Math.max(minH, base.height - dy);
        y = base.y + (base.height - nextH);
        height = nextH;
      }

      this.setWindowBoundsSafe({
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
      });
    });

    // Tabs
    handle('tab:create', (url?: string, options?: { incognito?: boolean; active?: boolean }) =>
      this.tabs.createTab(url, options)
    );
    handle('tab:close', (tabId: string) => this.tabs.closeTab(tabId));
    handle('tab:switch', (tabId: string) => this.tabs.switchTab(tabId));
    handle('tab:duplicate', (tabId: string) => this.tabs.duplicateTab(tabId));
    handle('tab:reorder', (fromIndex: number, toIndex: number) => this.tabs.reorderTabs(fromIndex, toIndex));
    handle('tab:list', () => this.tabs.getState());
    handle('tab:restore-closed', (closedId?: string) => this.tabs.restoreClosedTab(closedId));
    handle('tab:recently-closed-list', () => this.sessions.getRecentlyClosed());
    handle('tab:closed-windows-list', () => this.sessions.getClosedWindows());
    handle('tab:restore-closed-window', (windowId: string) => {
      const snap = this.sessions.getClosedWindowSnapshot(windowId);
      if (!snap || snap.tabs.length === 0) return 0;
      snap.tabs.forEach((t, idx) => {
        this.tabs.createTab(t.url, { active: idx === snap.tabs.length - 1 });
      });
      return snap.tabs.length;
    });
    handle('tab:restore-previous-session', () => {
      const prev = this.sessions.getPreviousSession();
      return prev ? this.tabs.restoreSessionSnapshot(prev) : 0;
    });
    handle('tab:open-many', (urls: string[]) => this.tabs.openManyTabs(urls));
    handle('tab:toggle-pin', (tabId: string) => this.tabs.togglePinTab(tabId));
    handle('tab:toggle-mute', (tabId: string) => this.tabs.toggleMuteTab(tabId));
    handle('tab:group-create', (tabId: string, title?: string, color?: TabGroupColor) =>
      this.tabs.createTabGroup(tabId, title, color)
    );
    handle('tab:group-update', (groupId: string, partial: Partial<Omit<TabGroup, 'id'>>) =>
      this.tabs.updateTabGroup(groupId, partial)
    );
    handle('tab:group-assign', (tabId: string, groupId: string | null) =>
      this.tabs.assignTabGroup(tabId, groupId)
    );
    handle('tab:open-devtools', (tabId?: string) => this.tabs.openDevTools(tabId));

    // Navigation
    handle('nav:go', (input: string, tabId?: string) => this.tabs.navigate(input, tabId));
    handle('nav:back', (tabId?: string) => this.tabs.goBack(tabId));
    handle('nav:forward', (tabId?: string) => this.tabs.goForward(tabId));
    handle('nav:reload', (tabId?: string, ignoreCache?: boolean) => this.tabs.reload(tabId, ignoreCache));
    handle('nav:stop', (tabId?: string) => this.tabs.stop(tabId));
    handle('nav:home', (tabId?: string) => this.tabs.goHome(tabId));
    handle('nav:set-zoom', (factor: number, tabId?: string) => this.tabs.setZoom(factor, tabId));
    handle('nav:find-in-page', (text: string, options?: { forward?: boolean; findNext?: boolean }) =>
      this.tabs.findInPage(text, options)
    );
    handle('nav:stop-find-in-page', () => this.tabs.stopFindInPage());

    // Omnibox Autocomplete
    handle(
      'omnibox:suggest',
      (query: string, engine?: SearchEngineId, isIncognito?: boolean) =>
        this.autocomplete.getSuggestions(query, engine, Boolean(isIncognito))
    );

    // View layout
    handle('view:set-content-bounds', (bounds: { x: number; y: number; width: number; height: number }) =>
      this.tabs.setContentBounds(bounds)
    );
    handle('view:set-overlay-visible', (visible: boolean) => this.tabs.setOverlayVisible(visible));
    handle('view:capture-backdrop', () => this.tabs.captureActiveBackdrop());

    // Settings & Transparency
    handle('settings:get', () => this.store.getSettings());
    handle('settings:update', async (partial: Partial<BrowserSettings>) => {
      const updated = this.store.updateSettings(partial);
      if (partial.launchAtStartup !== undefined && process.platform === 'win32') {
        try {
          app.setLoginItemSettings({ openAtLogin: Boolean(updated.launchAtStartup) });
        } catch {
          // Ignore in dev mode if unsupported
        }
      }
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.transparency.applyWindowOpacity(this.mainWindow, updated.transparency);
      }
      await this.tabs.refreshAllWebpageTransparency(updated);
      this.sendToRenderer('settings:updated', updated);
      return updated;
    });

    handle('transparency:update', async (partial: Partial<TransparencySettings>) => {
      const current = this.store.getSettings();
      if (partial.mode && partial.mode !== current.transparency.mode) {
        const merged = this.store.updateSettings({
          transparency: { ...current.transparency, ...partial },
        });
        return this.switchTransparencyMode(merged.transparency.mode);
      }
      const updated = this.store.updateSettings({
        transparency: { ...current.transparency, ...partial },
      });
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.transparency.applyWindowOpacity(this.mainWindow, updated.transparency);
      }
      await this.tabs.refreshAllWebpageTransparency(updated);
      this.sendToRenderer('settings:updated', updated);
      return updated;
    });

    handle('transparency:switch-mode', (mode: TransparencyMode) => this.switchTransparencyMode(mode));
    handle('transparency:diagnostics', () => this.transparency.getDiagnostics(this.mainWindow));

    // History
    handle('history:list', (query?: string) => this.store.getHistory(query));
    handle('history:delete', (id: string) => this.store.deleteHistory(id));
    handle('history:clear', (timeRange?: ClearDataTimeRange) => this.store.clearHistory(timeRange));

    // Privacy & System
    handle('privacy:clear-data', async (options: ClearBrowsingDataOptions) => {
      if (options.history) {
        this.store.clearHistory(options.timeRange);
      }
      if (options.downloads) {
        this.downloads.clearCompleted();
      }
      const ses = this.getActiveWebSession();
      if (options.cookies) {
        await ses.clearStorageData({ storages: ['cookies', 'localstorage', 'indexdb'] });
      }
      if (options.cache) {
        await ses.clearCache();
      }
    });

    handle('system:choose-download-folder', async () => {
      const res = await dialog.showOpenDialog(this.mainWindow ?? undefined!, {
        title: 'Choose Default Download Folder',
        properties: ['openDirectory'],
      });
      if (res.canceled || res.filePaths.length === 0) return null;
      const folder = res.filePaths[0];
      const updated = this.store.updateSettings({ downloadPath: folder });
      this.sendToRenderer('settings:updated', updated);
      return folder;
    });

    handle('system:open-default-browser-settings', async () => {
      if (process.platform === 'win32') {
        await shell.openExternal('ms-settings:defaultapps');
      }
    });

    handle('system:reset-settings', async () => {
      const updated = this.store.resetSettings();
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.transparency.applyWindowOpacity(this.mainWindow, updated.transparency);
      }
      await this.tabs.refreshAllWebpageTransparency(updated);
      this.sendToRenderer('settings:updated', updated);
      return updated;
    });

    handle('system:export-backup', () => this.store.exportBackupJson());
    handle('system:import-backup', (jsonText: string) => {
      const res = this.store.importBackupJson(jsonText);
      if (res.ok) {
        this.sendToRenderer('settings:updated', this.store.getSettings());
      }
      return res;
    });

    handle('import:detect-browsers', () => this.browserImporter.detectInstalledBrowsers());
    handle('import:from-browser', (sourceId: string) =>
      this.browserImporter.importFromSource(sourceId)
    );

    // In-App Updater (GitHub Releases)
    handle('updater:get-status', () => this.updater.getStatus());
    handle('updater:check', () => this.updater.checkForUpdates());
    handle('updater:download', () => this.updater.downloadUpdate());
    handle('updater:install', () => this.updater.installDownloadedUpdate());

    // Bookmarks
    handle('bookmarks:list', () => this.store.getBookmarks());
    handle(
      'bookmarks:add',
      (item: { url: string; title: string; favicon?: string | null; folder?: string }) =>
        this.store.addBookmark(item)
    );
    handle(
      'bookmarks:update',
      (id: string, partial: { title?: string; url?: string; folder?: string }) =>
        this.store.updateBookmark(id, partial)
    );
    handle('bookmarks:remove', (id: string) => this.store.removeBookmark(id));
    handle('bookmarks:toggle', (url: string, title: string, favicon?: string | null) =>
      this.store.toggleBookmark(url, title, favicon)
    );
    handle('bookmarks:export-html', () => this.store.exportBookmarksHtml());
    handle('bookmarks:import-html', (htmlText: string) => this.store.importBookmarksHtml(htmlText));

    // Downloads
    handle('downloads:list', () => this.downloads.list());
    handle('downloads:open-file', (id: string) => this.downloads.openFile(id));
    handle('downloads:show-in-folder', (id: string) => this.downloads.showInFolder(id));
    handle('downloads:pause', (id: string) => this.downloads.pause(id));
    handle('downloads:resume', (id: string) => this.downloads.resume(id));
    handle('downloads:retry', (id: string) => {
      const url = this.downloads.getDownloadUrl(id);
      if (url) this.tabs.retryDownloadUrl(url);
    });
    handle('downloads:cancel', (id: string) => this.downloads.cancel(id));
    handle('downloads:remove', (id: string) => this.downloads.remove(id));
    handle('downloads:clear-completed', () => this.downloads.clearCompleted());

    // Profiles
    handle('profiles:list', () => this.profiles.getState());
    handle('profiles:create', async (name: string, avatar: string, color: string) => {
      const created = this.profiles.createProfile(name, avatar, color);
      this.sendToRenderer('profile:changed', this.profiles.getState());
      return created;
    });
    handle('profiles:switch', (profileId: string) => this.switchActiveProfile(profileId));
    handle('profiles:delete', async (profileId: string) => {
      const wasActive = this.profiles.getActiveProfileId() === profileId;
      this.profiles.deleteProfile(profileId);
      if (wasActive) {
        await this.switchActiveProfile('default');
      } else {
        this.sendToRenderer('profile:changed', this.profiles.getState());
      }
    });
    handle('profiles:launch-guest', () => this.switchActiveProfile(GUEST_PROFILE_ID));

    // Extensions
    handle('extensions:list', () => this.extensions.list());
    handle('extensions:load-unpacked', () => this.extensions.loadUnpackedFromDialog());
    handle('extensions:toggle', (id: string, enabled: boolean) => this.extensions.toggle(id, enabled));
    handle('extensions:remove', (id: string) => this.extensions.remove(id));

    // Permissions
    handle('permissions:list', () => this.store.getPermissions());
    handle('permissions:set', (origin: string, permission: string, status: 'allow' | 'deny') =>
      this.store.setPermission(origin, permission, status)
    );
    handle('permissions:reset', (origin: string, permission: string) =>
      this.store.resetPermission(origin, permission)
    );

    // Passwords
    handle('passwords:list', (query?: string) => this.passwords.list(query));
    handle('passwords:for-url', (url: string) => this.passwords.listForUrl(url));
    handle('passwords:reveal', (id: string) => this.passwords.reveal(id));
    handle('passwords:save', (input: PasswordSaveInput) => this.passwords.save(input));
    handle('passwords:delete', (id: string) => this.passwords.delete(id));
    handle('passwords:clear-all', () => this.passwords.clearAll());
    handle('passwords:autofill', (id: string) => this.tabs.autofillPasswordInActiveTab(id));
    handle('passwords:generate', (length?: number) => this.passwords.generatePassword(length));
    handle('passwords:export-csv', () => this.passwords.exportCsv());
    handle('passwords:import-csv', (csvText: string) => this.passwords.importCsv(csvText));
  }
}
