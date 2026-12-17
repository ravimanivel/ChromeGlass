import { contextBridge, ipcRenderer } from 'electron';
import {
  BrowserProfile,
  BrowserSettings,
  ChromeGlassAPI,
  ClearBrowsingDataOptions,
  ClearDataTimeRange,
  DownloadItem,
  FindInPageResult,
  InstalledExtension,
  PasswordPromptPayload,
  PasswordSaveInput,
  SearchEngineId,
  TabGroup,
  TabGroupColor,
  TabInfo,
  TransparencyMode,
  TransparencySettings,
  UpdateStatus,
  WindowStateInfo,
} from '../shared/types';

function subscribe<T>(channel: string, cb: (data: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, data: T) => cb(data);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const api: ChromeGlassAPI = {
  // Window controls
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximizeToggle: () => ipcRenderer.invoke('window:maximize-toggle'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  windowToggleFullScreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  windowGetState: () => ipcRenderer.invoke('window:get-state'),
  windowStartResize: (edge: string) => ipcRenderer.invoke('window:start-resize', edge),
  windowResizeByDelta: (edge: string, dx: number, dy: number) =>
    ipcRenderer.invoke('window:resize-by-delta', edge, dx, dy),

  // Tabs
  tabCreate: (url?: string, options?: { incognito?: boolean; active?: boolean }) =>
    ipcRenderer.invoke('tab:create', url, options),
  tabClose: (tabId: string) => ipcRenderer.invoke('tab:close', tabId),
  tabSwitch: (tabId: string) => ipcRenderer.invoke('tab:switch', tabId),
  tabDuplicate: (tabId: string) => ipcRenderer.invoke('tab:duplicate', tabId),
  tabReorder: (fromIndex: number, toIndex: number) => ipcRenderer.invoke('tab:reorder', fromIndex, toIndex),
  tabList: () => ipcRenderer.invoke('tab:list'),
  tabRestoreClosed: (closedId?: string) => ipcRenderer.invoke('tab:restore-closed', closedId),
  tabRecentlyClosedList: () => ipcRenderer.invoke('tab:recently-closed-list'),
  tabClosedWindowsList: () => ipcRenderer.invoke('tab:closed-windows-list'),
  tabRestoreClosedWindow: (windowId: string) =>
    ipcRenderer.invoke('tab:restore-closed-window', windowId),
  tabRestorePreviousSession: () => ipcRenderer.invoke('tab:restore-previous-session'),
  tabOpenMany: (urls: string[]) => ipcRenderer.invoke('tab:open-many', urls),
  tabTogglePin: (tabId: string) => ipcRenderer.invoke('tab:toggle-pin', tabId),
  tabToggleMute: (tabId: string) => ipcRenderer.invoke('tab:toggle-mute', tabId),
  tabGroupCreate: (tabId: string, title?: string, color?: TabGroupColor) =>
    ipcRenderer.invoke('tab:group-create', tabId, title, color),
  tabGroupUpdate: (groupId: string, partial: Partial<Omit<TabGroup, 'id'>>) =>
    ipcRenderer.invoke('tab:group-update', groupId, partial),
  tabGroupAssign: (tabId: string, groupId: string | null) =>
    ipcRenderer.invoke('tab:group-assign', tabId, groupId),
  tabOpenDevTools: (tabId?: string) => ipcRenderer.invoke('tab:open-devtools', tabId),

  // Navigation
  navGo: (input: string, tabId?: string) => ipcRenderer.invoke('nav:go', input, tabId),
  navBack: (tabId?: string) => ipcRenderer.invoke('nav:back', tabId),
  navForward: (tabId?: string) => ipcRenderer.invoke('nav:forward', tabId),
  navReload: (tabId?: string, ignoreCache?: boolean) => ipcRenderer.invoke('nav:reload', tabId, ignoreCache),
  navStop: (tabId?: string) => ipcRenderer.invoke('nav:stop', tabId),
  navHome: (tabId?: string) => ipcRenderer.invoke('nav:home', tabId),
  navSetZoom: (factor: number, tabId?: string) => ipcRenderer.invoke('nav:set-zoom', factor, tabId),
  navFindInPage: (text: string, options?: { forward?: boolean; findNext?: boolean }) =>
    ipcRenderer.invoke('nav:find-in-page', text, options),
  navStopFindInPage: () => ipcRenderer.invoke('nav:stop-find-in-page'),

  // Omnibox Autocomplete
  omniboxSuggest: (query: string, engine?: SearchEngineId, isIncognito?: boolean) =>
    ipcRenderer.invoke('omnibox:suggest', query, engine, isIncognito),

  // View layout
  viewSetContentBounds: (bounds: { x: number; y: number; width: number; height: number }) =>
    ipcRenderer.invoke('view:set-content-bounds', bounds),
  viewSetOverlayVisible: (visible: boolean) => ipcRenderer.invoke('view:set-overlay-visible', visible),
  viewCaptureBackdrop: () => ipcRenderer.invoke('view:capture-backdrop'),

  // Settings & Transparency
  settingsGet: () => ipcRenderer.invoke('settings:get'),
  settingsUpdate: (partial: Partial<BrowserSettings>) => ipcRenderer.invoke('settings:update', partial),
  transparencyUpdate: (partial: Partial<TransparencySettings>) =>
    ipcRenderer.invoke('transparency:update', partial),
  transparencySwitchMode: (mode: TransparencyMode) => ipcRenderer.invoke('transparency:switch-mode', mode),
  transparencyGetDiagnostics: () => ipcRenderer.invoke('transparency:diagnostics'),

  // History
  historyList: (query?: string) => ipcRenderer.invoke('history:list', query),
  historyDelete: (id: string) => ipcRenderer.invoke('history:delete', id),
  historyClear: (timeRange?: ClearDataTimeRange) => ipcRenderer.invoke('history:clear', timeRange),

  // Privacy & Data
  privacyClearData: (options: ClearBrowsingDataOptions) =>
    ipcRenderer.invoke('privacy:clear-data', options),
  systemChooseDownloadFolder: () => ipcRenderer.invoke('system:choose-download-folder'),
  systemOpenDefaultBrowserSettings: () =>
    ipcRenderer.invoke('system:open-default-browser-settings'),
  systemResetSettings: () => ipcRenderer.invoke('system:reset-settings'),
  systemExportBackup: () => ipcRenderer.invoke('system:export-backup'),
  systemImportBackup: (jsonText: string) => ipcRenderer.invoke('system:import-backup', jsonText),
  importDetectBrowsers: () => ipcRenderer.invoke('import:detect-browsers'),
  importFromBrowser: (sourceId: string) => ipcRenderer.invoke('import:from-browser', sourceId),

  // Updates
  updaterGetStatus: () => ipcRenderer.invoke('updater:get-status'),
  updaterCheck: () => ipcRenderer.invoke('updater:check'),
  updaterDownload: () => ipcRenderer.invoke('updater:download'),
  updaterInstall: () => ipcRenderer.invoke('updater:install'),

  // Bookmarks
  bookmarksList: () => ipcRenderer.invoke('bookmarks:list'),
  bookmarksAdd: (item: { url: string; title: string; favicon?: string | null; folder?: string }) =>
    ipcRenderer.invoke('bookmarks:add', item),
  bookmarksUpdate: (id: string, partial: { title?: string; url?: string; folder?: string }) =>
    ipcRenderer.invoke('bookmarks:update', id, partial),
  bookmarksRemove: (id: string) => ipcRenderer.invoke('bookmarks:remove', id),
  bookmarksToggle: (url: string, title: string, favicon?: string | null) =>
    ipcRenderer.invoke('bookmarks:toggle', url, title, favicon),
  bookmarksExportHtml: () => ipcRenderer.invoke('bookmarks:export-html'),
  bookmarksImportHtml: (htmlText: string) => ipcRenderer.invoke('bookmarks:import-html', htmlText),

  // Downloads
  downloadsList: () => ipcRenderer.invoke('downloads:list'),
  downloadsOpenFile: (id: string) => ipcRenderer.invoke('downloads:open-file', id),
  downloadsShowInFolder: (id: string) => ipcRenderer.invoke('downloads:show-in-folder', id),
  downloadsPause: (id: string) => ipcRenderer.invoke('downloads:pause', id),
  downloadsResume: (id: string) => ipcRenderer.invoke('downloads:resume', id),
  downloadsRetry: (id: string) => ipcRenderer.invoke('downloads:retry', id),
  downloadsCancel: (id: string) => ipcRenderer.invoke('downloads:cancel', id),
  downloadsRemove: (id: string) => ipcRenderer.invoke('downloads:remove', id),
  downloadsClearCompleted: () => ipcRenderer.invoke('downloads:clear-completed'),

  // Profiles
  profilesList: () => ipcRenderer.invoke('profiles:list'),
  profilesCreate: (name: string, avatar: string, color: string) =>
    ipcRenderer.invoke('profiles:create', name, avatar, color),
  profilesSwitch: (profileId: string) => ipcRenderer.invoke('profiles:switch', profileId),
  profilesDelete: (profileId: string) => ipcRenderer.invoke('profiles:delete', profileId),
  profilesLaunchGuest: () => ipcRenderer.invoke('profiles:launch-guest'),

  // Extensions
  extensionsList: () => ipcRenderer.invoke('extensions:list'),
  extensionsLoadUnpacked: () => ipcRenderer.invoke('extensions:load-unpacked'),
  extensionsToggle: (id: string, enabled: boolean) =>
    ipcRenderer.invoke('extensions:toggle', id, enabled),
  extensionsRemove: (id: string) => ipcRenderer.invoke('extensions:remove', id),

  // Permissions
  permissionsList: () => ipcRenderer.invoke('permissions:list'),
  permissionsSet: (origin: string, permission: string, status: 'allow' | 'deny') =>
    ipcRenderer.invoke('permissions:set', origin, permission, status),
  permissionsReset: (origin: string, permission: string) =>
    ipcRenderer.invoke('permissions:reset', origin, permission),

  // Passwords
  passwordsList: (query?: string) => ipcRenderer.invoke('passwords:list', query),
  passwordsForUrl: (url: string) => ipcRenderer.invoke('passwords:for-url', url),
  passwordsReveal: (id: string) => ipcRenderer.invoke('passwords:reveal', id),
  passwordsSave: (input: PasswordSaveInput) => ipcRenderer.invoke('passwords:save', input),
  passwordsDelete: (id: string) => ipcRenderer.invoke('passwords:delete', id),
  passwordsClearAll: () => ipcRenderer.invoke('passwords:clear-all'),
  passwordsAutofill: (id: string) => ipcRenderer.invoke('passwords:autofill', id),
  passwordsGenerate: (length?: number) => ipcRenderer.invoke('passwords:generate', length),
  passwordsExportCsv: () => ipcRenderer.invoke('passwords:export-csv'),
  passwordsImportCsv: (csvText: string) => ipcRenderer.invoke('passwords:import-csv', csvText),

  // Events
  onTabsUpdated: (cb: (data: { tabs: TabInfo[]; activeTabId: string | null; groups: TabGroup[] }) => void) =>
    subscribe('tabs:updated', cb),
  onWindowStateChanged: (cb: (state: WindowStateInfo) => void) => subscribe('window:state-changed', cb),
  onDownloadsUpdated: (cb: (downloads: DownloadItem[]) => void) => subscribe('downloads:updated', cb),
  onSettingsUpdated: (cb: (settings: BrowserSettings) => void) => subscribe('settings:updated', cb),
  onFindInPageResult: (cb: (result: FindInPageResult) => void) => subscribe('find:result', cb),
  onShortcutAction: (cb: (action: string) => void) => subscribe('shortcut:action', cb),
  onPasswordPrompt: (cb: (payload: PasswordPromptPayload) => void) =>
    subscribe('passwords:prompt', cb),
  onPasswordsUpdated: (cb: () => void) => subscribe('passwords:updated', () => cb()),
  onProfileChanged: (cb: (data: { profiles: BrowserProfile[]; activeProfileId: string }) => void) =>
    subscribe('profile:changed', cb),
  onExtensionsUpdated: (cb: (extensions: InstalledExtension[]) => void) =>
    subscribe('extensions:updated', cb),
  onUpdaterStatus: (cb: (status: UpdateStatus) => void) => subscribe('updater:status', cb),
};

contextBridge.exposeInMainWorld('chromeGlass', api);
