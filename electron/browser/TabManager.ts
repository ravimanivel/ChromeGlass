import { BrowserWindow, clipboard, Menu, MenuItemConstructorOptions, Session, WebContentsView } from 'electron';
import {
  BrowserSettings,
  FindInPageResult,
  INTERNAL_URLS,
  PasswordPromptPayload,
  TabGroup,
  TabGroupColor,
  TabInfo,
} from '../../shared/types';
import { DataStore, SavedSessionTab } from '../store/DataStore';
import { SecurityManager } from '../security/SecurityManager';
import { DownloadManager } from './DownloadManager';
import { NavigationManager } from './NavigationManager';
import { PasswordManager } from './PasswordManager';
import { PopupManager } from './PopupManager';
import { PersistedTabRecord, SessionManager, SessionSnapshot } from './SessionManager';
import { TransparencyEngine } from './TransparencyEngine';

interface ManagedTab {
  info: TabInfo;
  view: WebContentsView | null;
}

interface ClosedTabRecord {
  url: string;
  title: string;
  isIncognito: boolean;
}

export interface ContentBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class TabManager {
  private tabs: ManagedTab[] = [];
  private groups: TabGroup[] = [];
  private activeTabId: string | null = null;
  private closedTabs: ClosedTabRecord[] = [];
  private mainWindow: BrowserWindow | null = null;
  private contentBounds: ContentBounds = { x: 0, y: 92, width: 1320, height: 768 };
  private overlayVisible = false;

  private store: DataStore;
  private security: SecurityManager;
  private downloads: DownloadManager;
  private navigation: NavigationManager;
  private transparency: TransparencyEngine;
  private passwords: PasswordManager;
  private popups: PopupManager;
  private sessions: SessionManager;
  private getWebSession: () => Session;
  private suppressSessionPersist = false;

  private onTabsChanged: (tabs: TabInfo[], activeTabId: string | null, groups: TabGroup[]) => void;
  private onFindResult: (result: FindInPageResult) => void;
  private onShortcut: (action: string) => void;
  private onPasswordPrompt: (payload: PasswordPromptPayload) => void;

  constructor(deps: {
    store: DataStore;
    security: SecurityManager;
    downloads: DownloadManager;
    navigation: NavigationManager;
    transparency: TransparencyEngine;
    passwords: PasswordManager;
    popups: PopupManager;
    sessions: SessionManager;
    getWebSession: () => Session;
    onTabsChanged: (tabs: TabInfo[], activeTabId: string | null, groups: TabGroup[]) => void;
    onFindResult: (result: FindInPageResult) => void;
    onShortcut: (action: string) => void;
    onPasswordPrompt: (payload: PasswordPromptPayload) => void;
  }) {
    this.store = deps.store;
    this.security = deps.security;
    this.downloads = deps.downloads;
    this.navigation = deps.navigation;
    this.transparency = deps.transparency;
    this.passwords = deps.passwords;
    this.popups = deps.popups;
    this.sessions = deps.sessions;
    this.getWebSession = deps.getWebSession;
    this.onTabsChanged = deps.onTabsChanged;
    this.onFindResult = deps.onFindResult;
    this.onShortcut = deps.onShortcut;
    this.onPasswordPrompt = deps.onPasswordPrompt;
  }

  public attachWindow(win: BrowserWindow): void {
    this.mainWindow = win;
    this.syncActiveViewVisibility();
  }

  public detachWindow(): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      for (const tab of this.tabs) {
        if (tab.view) {
          try {
            this.mainWindow.contentView.removeChildView(tab.view);
          } catch {
            // Ignore if not attached
          }
        }
      }
    }
    this.mainWindow = null;
  }

  public setContentBounds(bounds: ContentBounds): void {
    const safeBounds: ContentBounds = {
      x: Math.max(0, Math.round(bounds.x)),
      y: Math.max(0, Math.round(bounds.y)),
      width: Math.max(0, Math.round(bounds.width)),
      height: Math.max(0, Math.round(bounds.height)),
    };
    this.contentBounds = safeBounds;
    this.syncActiveViewVisibility();
  }

  public setOverlayVisible(visible: boolean): void {
    this.overlayVisible = visible;
    this.syncActiveViewVisibility();
  }

  public async captureActiveBackdrop(): Promise<string | null> {
    const tab = this.getActiveTab();
    if (!tab || tab.info.isInternal || !tab.view || tab.view.webContents.isDestroyed()) {
      return null;
    }
    try {
      const image = await tab.view.webContents.capturePage();
      if (image.isEmpty()) return null;
      return image.toDataURL();
    } catch {
      return null;
    }
  }

  public getState(): { tabs: TabInfo[]; activeTabId: string | null; groups: TabGroup[] } {
    return {
      tabs: this.tabs.map((t) => ({ ...t.info })),
      activeTabId: this.activeTabId,
      groups: this.groups.map((g) => ({ ...g })),
    };
  }

  public togglePinTab(tabId: string): void {
    const idx = this.tabs.findIndex((t) => t.info.id === tabId);
    if (idx === -1) return;
    const target = this.tabs[idx];
    target.info.pinned = !target.info.pinned;
    if (target.info.pinned) {
      target.info.groupId = null;
      this.tabs.splice(idx, 1);
      const lastPinned = this.tabs.filter((t) => t.info.pinned).length;
      this.tabs.splice(lastPinned, 0, target);
    }
    this.cleanupUnusedGroups();
    this.emitTabs();
  }

  public toggleMuteTab(tabId: string): void {
    const target = this.tabs.find((t) => t.info.id === tabId);
    if (!target) return;
    target.info.muted = !target.info.muted;
    if (target.view && !target.view.webContents.isDestroyed()) {
      target.view.webContents.setAudioMuted(target.info.muted);
    }
    this.emitTabs();
  }

  public createTabGroup(tabId: string, title = 'Group', color: TabGroupColor = 'blue'): TabGroup {
    const group: TabGroup = {
      id: `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim() || 'Group',
      color,
      collapsed: false,
    };
    this.groups.push(group);
    const tab = this.tabs.find((t) => t.info.id === tabId);
    if (tab) {
      tab.info.pinned = false;
      tab.info.groupId = group.id;
    }
    this.emitTabs();
    return { ...group };
  }

  public updateTabGroup(groupId: string, partial: Partial<Omit<TabGroup, 'id'>>): void {
    const group = this.groups.find((g) => g.id === groupId);
    if (!group) return;
    if (partial.title !== undefined) group.title = partial.title.trim() || group.title;
    if (partial.color !== undefined) group.color = partial.color;
    if (partial.collapsed !== undefined) group.collapsed = partial.collapsed;
    this.emitTabs();
  }

  public assignTabGroup(tabId: string, groupId: string | null): void {
    const tab = this.tabs.find((t) => t.info.id === tabId);
    if (!tab) return;
    tab.info.groupId = groupId;
    if (groupId) tab.info.pinned = false;
    this.cleanupUnusedGroups();
    this.emitTabs();
  }

  public openDevTools(tabId?: string): void {
    const tab = tabId ? this.tabs.find((t) => t.info.id === tabId) : this.getActiveTab();
    if (tab?.view && !tab.view.webContents.isDestroyed()) {
      if (tab.view.webContents.isDevToolsOpened()) {
        tab.view.webContents.closeDevTools();
      } else {
        tab.view.webContents.openDevTools({ mode: 'detach' });
      }
    } else if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.toggleDevTools();
    }
  }

  public retryDownloadUrl(url: string): void {
    const ses = this.getWebSession();
    this.downloads.attachToSession(ses);
    const tab = this.getActiveTab();
    if (tab?.view && !tab.view.webContents.isDestroyed()) {
      tab.view.webContents.downloadURL(url);
      return;
    }
    // Fallback when active tab is an internal page (e.g. chrome-glass://downloads):
    // download directly on the active profile session so will-download fires reliably!
    ses.downloadURL(url);
  }

  private cleanupUnusedGroups(): void {
    const used = new Set(this.tabs.map((t) => t.info.groupId).filter(Boolean));
    this.groups = this.groups.filter((g) => used.has(g.id));
  }

  public async autofillPasswordInActiveTab(passwordId: string): Promise<boolean> {
    const tab = this.getActiveTab();
    if (!tab?.view || tab.view.webContents.isDestroyed()) return false;
    return this.passwords.autofillInWebContents(tab.view.webContents, passwordId);
  }

  public getActiveTab(): ManagedTab | null {
    if (!this.activeTabId) return null;
    return this.tabs.find((t) => t.info.id === this.activeTabId) ?? null;
  }

  public createTab(
    initialUrl?: string,
    options?: { incognito?: boolean; active?: boolean }
  ): TabInfo {
    const settings = this.store.getSettings();
    const resolvedUrl = initialUrl
      ? this.navigation.resolveInput(initialUrl, settings.searchEngine)
      : INTERNAL_URLS.NEWTAB;
    const isInternal = this.navigation.isInternalUrl(resolvedUrl);
    const id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const info: TabInfo = {
      id,
      title: isInternal ? this.navigation.getInternalTitle(resolvedUrl) : resolvedUrl,
      url: resolvedUrl,
      favicon: null,
      isLoading: !isInternal,
      canGoBack: false,
      canGoForward: false,
      isIncognito: Boolean(options?.incognito),
      isInternal,
      securityState: this.navigation.getSecurityState(resolvedUrl),
      zoomFactor: 1.0,
      muted: false,
    };

    const managed: ManagedTab = { info, view: null };
    this.tabs.push(managed);

    if (!isInternal) {
      this.ensureWebView(managed);
      managed.view?.webContents.loadURL(resolvedUrl).catch((err) => {
        console.error('[TabManager] loadURL error:', err);
      });
    }

    if (options?.active !== false || !this.activeTabId) {
      this.activeTabId = id;
    }

    this.syncActiveViewVisibility();
    this.emitTabs();
    return { ...info };
  }

  public closeTab(tabId: string): void {
    const idx = this.tabs.findIndex((t) => t.info.id === tabId);
    if (idx === -1) return;

    const [removed] = this.tabs.splice(idx, 1);

    if (!removed.info.isIncognito && removed.info.url !== INTERNAL_URLS.NEWTAB) {
      const grp = removed.info.groupId
        ? this.groups.find((g) => g.id === removed.info.groupId)
        : undefined;
      this.sessions.pushRecentlyClosed({
        url: removed.info.url,
        title: removed.info.title,
        favicon: removed.info.favicon,
        pinned: removed.info.pinned,
        groupTitle: grp?.title,
        groupColor: grp?.color,
      });
    }

    this.destroyView(removed);

    if (this.tabs.length === 0) {
      this.createTab(INTERNAL_URLS.NEWTAB, { active: true });
      return;
    }

    if (this.activeTabId === tabId) {
      const nextIdx = Math.min(idx, this.tabs.length - 1);
      this.activeTabId = this.tabs[nextIdx].info.id;
    }

    this.syncActiveViewVisibility();
    this.emitTabs();
  }

  public switchTab(tabId: string): void {
    const target = this.tabs.find((t) => t.info.id === tabId);
    if (!target) return;
    this.activeTabId = tabId;
    this.syncActiveViewVisibility();
    this.emitTabs();
  }

  public duplicateTab(tabId: string): TabInfo | null {
    const source = this.tabs.find((t) => t.info.id === tabId);
    if (!source) return null;
    return this.createTab(source.info.url, {
      incognito: source.info.isIncognito,
      active: true,
    });
  }

  public reorderTabs(fromIndex: number, toIndex: number): void {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= this.tabs.length ||
      toIndex >= this.tabs.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const [moved] = this.tabs.splice(fromIndex, 1);
    this.tabs.splice(toIndex, 0, moved);
    this.emitTabs();
  }

  public restoreClosedTab(closedId?: string): TabInfo | null {
    const entry = this.sessions.popRecentlyClosed(closedId);
    if (!entry) return null;
    const created = this.createTab(entry.url, { incognito: false, active: true });
    const managed = this.tabs.find((t) => t.info.id === created.id);
    if (managed) {
      if (entry.pinned) {
        this.togglePinTab(managed.info.id);
      } else if (entry.groupTitle) {
        const existingGroup = this.groups.find((g) => g.title === entry.groupTitle);
        if (existingGroup) {
          this.assignTabGroup(managed.info.id, existingGroup.id);
        } else {
          this.createTabGroup(managed.info.id, entry.groupTitle, entry.groupColor || 'blue');
        }
      }
    }
    return created;
  }

  public openManyTabs(urls: string[]): void {
    const valid = urls.map((u) => u.trim()).filter(Boolean);
    valid.forEach((url, idx) => {
      this.createTab(url, { active: idx === valid.length - 1 });
    });
  }

  public restoreSessionSnapshot(snapshot: SessionSnapshot): number {
    if (!snapshot || !Array.isArray(snapshot.tabs) || snapshot.tabs.length === 0) return 0;

    this.suppressSessionPersist = true;
    try {
      // Clear existing tabs cleanly to avoid duplicates
      for (const t of this.tabs) {
        this.destroyView(t);
      }
      this.tabs = [];
      this.groups = snapshot.groups.map((g) => ({ ...g }));
      this.activeTabId = null;

      const validGroupIds = new Set(this.groups.map((g) => g.id));
      const activeIdx = Math.max(0, Math.min(snapshot.activeTabIndex, snapshot.tabs.length - 1));

      snapshot.tabs.forEach((saved, idx) => {
        const created = this.createTab(saved.url || INTERNAL_URLS.NEWTAB, {
          active: idx === activeIdx,
        });
        const managed = this.tabs.find((t) => t.info.id === created.id);
        if (managed) {
          if (saved.title) managed.info.title = saved.title;
          if (saved.favicon !== undefined) managed.info.favicon = saved.favicon;
          if (saved.pinned) managed.info.pinned = true;
          if (saved.muted) {
            managed.info.muted = true;
            if (managed.view && !managed.view.webContents.isDestroyed()) {
              managed.view.webContents.setAudioMuted(true);
            }
          }
          if (saved.groupId && validGroupIds.has(saved.groupId) && !saved.pinned) {
            managed.info.groupId = saved.groupId;
          }
        }
      });
    } finally {
      this.suppressSessionPersist = false;
    }

    this.syncActiveViewVisibility();
    this.emitTabs();
    return this.tabs.length;
  }

  public getFullPersistableSession(): {
    tabs: PersistedTabRecord[];
    groups: TabGroup[];
    activeIndex: number;
  } {
    const normalTabs = this.tabs.filter((t) => !t.info.isIncognito);
    const activeIndex = Math.max(
      0,
      normalTabs.findIndex((t) => t.info.id === this.activeTabId)
    );
    return {
      tabs: normalTabs.map((t) => ({
        url: t.info.url,
        title: t.info.title,
        favicon: t.info.favicon,
        pinned: Boolean(t.info.pinned),
        muted: Boolean(t.info.muted),
        groupId: t.info.groupId ?? null,
      })),
      groups: this.groups.map((g) => ({ ...g })),
      activeIndex,
    };
  }

  public navigate(input: string, tabId?: string): void {
    const tab = tabId ? this.tabs.find((t) => t.info.id === tabId) : this.getActiveTab();
    if (!tab) return;

    const settings = this.store.getSettings();
    const targetUrl = this.navigation.resolveInput(input, settings.searchEngine);
    const isInternal = this.navigation.isInternalUrl(targetUrl);

    if (isInternal) {
      this.destroyView(tab);
      tab.info.url = targetUrl;
      tab.info.title = this.navigation.getInternalTitle(targetUrl);
      tab.info.favicon = null;
      tab.info.isLoading = false;
      tab.info.isInternal = true;
      tab.info.canGoBack = false;
      tab.info.canGoForward = false;
      tab.info.securityState = 'internal';
      this.syncActiveViewVisibility();
      this.emitTabs();
      return;
    }

    const validation = this.security.validateWebNavigation(targetUrl);
    if (!validation.allowed) {
      if (validation.external) {
        this.security.handleExternalLink(targetUrl);
      }
      return;
    }

    tab.info.isInternal = false;
    tab.info.url = targetUrl;
    tab.info.securityState = this.navigation.getSecurityState(targetUrl);
    tab.info.isLoading = true;

    this.ensureWebView(tab);
    this.syncActiveViewVisibility();
    this.emitTabs();

    tab.view?.webContents.loadURL(targetUrl).catch((err) => {
      console.error('[TabManager] Navigation failed:', err);
    });
  }

  public goBack(tabId?: string): void {
    const tab = tabId ? this.tabs.find((t) => t.info.id === tabId) : this.getActiveTab();
    if (tab?.view && !tab.view.webContents.isDestroyed() && tab.view.webContents.navigationHistory.canGoBack()) {
      tab.view.webContents.navigationHistory.goBack();
    }
  }

  public goForward(tabId?: string): void {
    const tab = tabId ? this.tabs.find((t) => t.info.id === tabId) : this.getActiveTab();
    if (tab?.view && !tab.view.webContents.isDestroyed() && tab.view.webContents.navigationHistory.canGoForward()) {
      tab.view.webContents.navigationHistory.goForward();
    }
  }

  public reload(tabId?: string, ignoreCache = false): void {
    const tab = tabId ? this.tabs.find((t) => t.info.id === tabId) : this.getActiveTab();
    if (tab?.view && !tab.view.webContents.isDestroyed()) {
      if (ignoreCache) {
        tab.view.webContents.reloadIgnoringCache();
      } else {
        tab.view.webContents.reload();
      }
    }
  }

  public stop(tabId?: string): void {
    const tab = tabId ? this.tabs.find((t) => t.info.id === tabId) : this.getActiveTab();
    if (tab?.view && !tab.view.webContents.isDestroyed()) {
      tab.view.webContents.stop();
      tab.info.isLoading = false;
      this.emitTabs();
    }
  }

  public goHome(tabId?: string): void {
    const settings = this.store.getSettings();
    this.navigate(settings.homeUrl || INTERNAL_URLS.NEWTAB, tabId);
  }

  public setZoom(factor: number, tabId?: string): number {
    const tab = tabId ? this.tabs.find((t) => t.info.id === tabId) : this.getActiveTab();
    if (!tab) return 1.0;
    const clamped = Math.max(0.25, Math.min(3.0, Math.round(factor * 100) / 100));
    tab.info.zoomFactor = clamped;
    if (tab.view && !tab.view.webContents.isDestroyed()) {
      tab.view.webContents.setZoomFactor(clamped);
    }
    this.emitTabs();
    return clamped;
  }

  public findInPage(text: string, options?: { forward?: boolean; findNext?: boolean }): void {
    const tab = this.getActiveTab();
    if (!tab?.view || tab.view.webContents.isDestroyed()) return;
    if (!text) {
      tab.view.webContents.stopFindInPage('clearSelection');
      return;
    }
    tab.view.webContents.findInPage(text, {
      forward: options?.forward ?? true,
      findNext: options?.findNext ?? false,
    });
  }

  public stopFindInPage(): void {
    const tab = this.getActiveTab();
    if (tab?.view && !tab.view.webContents.isDestroyed()) {
      tab.view.webContents.stopFindInPage('clearSelection');
    }
  }

  public async refreshAllWebpageTransparency(settings: BrowserSettings): Promise<void> {
    const tasks: Promise<void>[] = [];
    for (const tab of this.tabs) {
      if (tab.view && !tab.view.webContents.isDestroyed()) {
        this.transparency.configureWebContentsView(tab.view, settings);
        tasks.push(this.transparency.applyWebpageTransparency(tab.view.webContents, settings));
      }
    }
    await Promise.allSettled(tasks);
  }

  public getPersistableSession(): { tabs: SavedSessionTab[]; activeIndex: number } {
    const normalTabs = this.tabs.filter((t) => !t.info.isIncognito);
    const activeIndex = Math.max(
      0,
      normalTabs.findIndex((t) => t.info.id === this.activeTabId)
    );
    return {
      tabs: normalTabs.map((t) => ({ url: t.info.url, title: t.info.title })),
      activeIndex,
    };
  }

  public destroyAll(): void {
    for (const tab of this.tabs) {
      this.destroyView(tab);
    }
    this.tabs = [];
    this.groups = [];
    this.closedTabs = [];
    this.activeTabId = null;
  }

  private ensureWebView(tab: ManagedTab): void {
    if (tab.view) return;

    const ses = tab.info.isIncognito
      ? this.security.createIncognitoSession(tab.info.id)
      : this.getWebSession();

    this.downloads.attachToSession(ses);

    const view = new WebContentsView({
      webPreferences: {
        session: ses,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        plugins: false,
        safeDialogs: true,
        navigateOnDragDrop: false,
      },
    });

    // Layer 3: Opaque #ffffffff by default for crisp ClearType fonts, or #00000000 when webpage transparency is enabled
    this.transparency.configureWebContentsView(view, this.store.getSettings());

    const wc = view.webContents;

    // Attach Password Manager login capture & autofill listener
    this.passwords.attachLoginCapture(
      wc,
      tab.info.isIncognito,
      () => tab.info.favicon,
      (payload) => this.onPasswordPrompt(payload)
    );

    wc.on('did-start-loading', () => {
      tab.info.isLoading = true;
      this.emitTabs();
    });

    wc.on('did-stop-loading', () => {
      tab.info.isLoading = false;
      this.syncNavFlags(tab);
      this.emitTabs();
    });

    wc.on('page-title-updated', (_e, title) => {
      tab.info.title = title || tab.info.url;
      this.emitTabs();
    });

    wc.on('page-favicon-updated', (_e, favicons) => {
      if (favicons && favicons.length > 0) {
        tab.info.favicon = favicons[0];
        this.emitTabs();
      }
    });

    wc.on('did-navigate', (_e, url) => {
      tab.info.url = url;
      tab.info.securityState = this.navigation.getSecurityState(url);
      this.syncNavFlags(tab);
      if (!tab.info.isIncognito) {
        this.store.addHistory(url, tab.info.title, tab.info.favicon);
      }
      this.emitTabs();
    });

    wc.on('did-navigate-in-page', (_e, url) => {
      tab.info.url = url;
      tab.info.securityState = this.navigation.getSecurityState(url);
      this.syncNavFlags(tab);
      this.emitTabs();
    });

    wc.on('dom-ready', () => {
      this.transparency.applyWebpageTransparency(wc, this.store.getSettings());
    });

    wc.on('did-finish-load', () => {
      this.transparency.applyWebpageTransparency(wc, this.store.getSettings());
      if (!tab.info.isIncognito) {
        this.store.addHistory(tab.info.url, tab.info.title, tab.info.favicon);
      }
    });

    wc.on('will-navigate', (event, url) => {
      const check = this.security.validateWebNavigation(url);
      if (!check.allowed) {
        event.preventDefault();
        if (check.external) {
          this.security.handleExternalLink(url);
        }
      }
    });

    // Proper Chromium popup handling for Google OAuth (accounts.google.com/gsi/select) & window.open()
    this.popups.attachToWebContents(wc, ses, (url) => {
      this.createTab(url, { incognito: tab.info.isIncognito, active: true });
    });

    wc.on('found-in-page', (_e, result) => {
      this.onFindResult({
        activeMatchOrdinal: result.activeMatchOrdinal,
        matches: result.matches,
        finalUpdate: result.finalUpdate,
      });
    });

    // Context menu for webpages
    wc.on('context-menu', (_e, params) => {
      const template: MenuItemConstructorOptions[] = [];

      if (params.linkURL) {
        template.push(
          {
            label: 'Open Link in New Tab',
            click: () => this.createTab(params.linkURL, { incognito: tab.info.isIncognito, active: true }),
          },
          {
            label: 'Open Link in Incognito Tab',
            click: () => this.createTab(params.linkURL, { incognito: true, active: true }),
          },
          {
            label: 'Copy Link Address',
            click: () => clipboard.writeText(params.linkURL),
          },
          { type: 'separator' }
        );
      }

      if (params.selectionText) {
        template.push(
          { label: 'Copy', role: 'copy' },
          {
            label: `Search for "${params.selectionText.slice(0, 24)}${params.selectionText.length > 24 ? '…' : ''}"`,
            click: () => this.createTab(params.selectionText, { incognito: tab.info.isIncognito, active: true }),
          },
          { type: 'separator' }
        );
      }

      if (params.isEditable) {
        const savedForSite = this.passwords.listForUrl(tab.info.url);
        if (savedForSite.length > 0) {
          template.push({
            label: 'Autofill Saved Password',
            submenu: savedForSite.map((entry) => ({
              label: `${entry.username || entry.siteName} (${entry.siteName})`,
              click: () => {
                this.passwords.autofillInWebContents(wc, entry.id);
              },
            })),
          });
        }
        template.push(
          {
            label: 'Suggest Strong Password',
            click: () => {
              const generated = this.passwords.generatePassword(16);
              clipboard.writeText(generated);
              this.passwords.fillGeneratedPasswordInWebContents(wc, generated);
            },
          },
          { type: 'separator' },
          { label: 'Cut', role: 'cut' },
          { label: 'Copy', role: 'copy' },
          { label: 'Paste', role: 'paste' },
          { label: 'Select All', role: 'selectAll' },
          { type: 'separator' }
        );
      }

      if (params.mediaType === 'image' && params.srcURL) {
        template.push(
          {
            label: 'Open Image in New Tab',
            click: () => this.createTab(params.srcURL, { incognito: tab.info.isIncognito, active: true }),
          },
          {
            label: 'Copy Image Address',
            click: () => clipboard.writeText(params.srcURL),
          },
          {
            label: 'Save Image As…',
            click: () => wc.downloadURL(params.srcURL),
          },
          { type: 'separator' }
        );
      }

      template.push(
        { label: 'Back', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
        { label: 'Forward', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
        { label: 'Reload', click: () => wc.reload() },
        { type: 'separator' },
        {
          label: 'Toggle Webpage Glass Transparency',
          click: () => this.onShortcut('toggle-webpage-transparency'),
        },
        {
          label: 'Inspect Element',
          click: () => wc.inspectElement(params.x, params.y),
        }
      );

      const menu = Menu.buildFromTemplate(template);
      menu.popup({ window: this.mainWindow ?? undefined });
    });

    // Browser keyboard shortcuts inside webpage
    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      const ctrl = input.control || input.meta;
      const key = input.key.toLowerCase();

      if (ctrl && !input.shift && key === 't') {
        event.preventDefault();
        this.createTab(INTERNAL_URLS.NEWTAB, { active: true });
      } else if (ctrl && input.shift && key === 't') {
        event.preventDefault();
        this.restoreClosedTab();
      } else if (ctrl && input.shift && key === 'n') {
        event.preventDefault();
        this.createTab(INTERNAL_URLS.NEWTAB, { incognito: true, active: true });
      } else if (ctrl && !input.shift && key === 'w') {
        event.preventDefault();
        if (this.activeTabId) this.closeTab(this.activeTabId);
      } else if (ctrl && !input.shift && key === 'l') {
        event.preventDefault();
        this.onShortcut('focus-address-bar');
      } else if (ctrl && !input.shift && key === 'f') {
        event.preventDefault();
        this.onShortcut('open-find');
      } else if ((ctrl && key === 'r') || input.key === 'F5') {
        event.preventDefault();
        this.reload(tab.info.id, input.shift);
      } else if (input.key === 'F11') {
        event.preventDefault();
        this.onShortcut('toggle-fullscreen');
      } else if (ctrl && (key === '=' || key === '+')) {
        event.preventDefault();
        this.setZoom(tab.info.zoomFactor + 0.1, tab.info.id);
      } else if (ctrl && key === '-') {
        event.preventDefault();
        this.setZoom(tab.info.zoomFactor - 0.1, tab.info.id);
      } else if (ctrl && key === '0') {
        event.preventDefault();
        this.setZoom(1.0, tab.info.id);
      } else if (input.key === 'F12' || (ctrl && input.shift && key === 'i')) {
        event.preventDefault();
        this.openDevTools(tab.info.id);
      } else if (ctrl && !input.shift && key === 'd') {
        event.preventDefault();
        this.onShortcut('bookmark-current');
      } else if (ctrl && !input.shift && key === 'h') {
        event.preventDefault();
        this.createTab(INTERNAL_URLS.HISTORY, { active: true });
      } else if (ctrl && !input.shift && key === 'j') {
        event.preventDefault();
        this.createTab(INTERNAL_URLS.DOWNLOADS, { active: true });
      } else if (ctrl && key === 'tab') {
        event.preventDefault();
        const curIdx = this.tabs.findIndex((t) => t.info.id === this.activeTabId);
        if (curIdx >= 0 && this.tabs.length > 1) {
          const delta = input.shift ? -1 : 1;
          const nextIdx = (curIdx + delta + this.tabs.length) % this.tabs.length;
          this.switchTab(this.tabs[nextIdx].info.id);
        }
      }
    });

    tab.view = view;
  }

  private destroyView(tab: ManagedTab): void {
    if (!tab.view) return;
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      try {
        this.mainWindow.contentView.removeChildView(tab.view);
      } catch {
        // Ignore if not currently attached
      }
    }
    try {
      if (!tab.view.webContents.isDestroyed()) {
        tab.view.webContents.close();
      }
    } catch {
      // Ignore
    }
    tab.view = null;
  }

  private syncNavFlags(tab: ManagedTab): void {
    if (!tab.view || tab.view.webContents.isDestroyed()) return;
    tab.info.canGoBack = tab.view.webContents.navigationHistory.canGoBack();
    tab.info.canGoForward = tab.view.webContents.navigationHistory.canGoForward();
  }

  private syncActiveViewVisibility(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;

    const activeTab = this.getActiveTab();

    for (const tab of this.tabs) {
      if (!tab.view) continue;
      const shouldShow =
        !this.overlayVisible &&
        activeTab !== null &&
        tab.info.id === activeTab.info.id &&
        !tab.info.isInternal &&
        this.contentBounds.width > 0 &&
        this.contentBounds.height > 0;

      try {
        if (shouldShow) {
          if (!this.mainWindow.contentView.children.includes(tab.view)) {
            this.mainWindow.contentView.addChildView(tab.view);
          }
          tab.view.setBounds(this.contentBounds);
          tab.view.setVisible(true);
        } else {
          if (this.mainWindow.contentView.children.includes(tab.view)) {
            this.mainWindow.contentView.removeChildView(tab.view);
          }
        }
      } catch (err) {
        console.error('[TabManager] View visibility sync error:', err);
      }
    }
  }

  private emitTabs(): void {
    this.cleanupUnusedGroups();
    if (!this.suppressSessionPersist) {
      const snap = this.getFullPersistableSession();
      this.sessions.scheduleSaveCurrentSession(snap.tabs, snap.groups, snap.activeIndex);
    }
    this.onTabsChanged(
      this.tabs.map((t) => ({ ...t.info })),
      this.activeTabId,
      this.groups.map((g) => ({ ...g }))
    );
  }
}
