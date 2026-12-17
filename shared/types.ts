export type TransparencyMode = 'true-alpha' | 'dwm-acrylic' | 'dwm-mica' | 'fallback-glass';
export type WebpageGlassMode = 'smart' | 'aggressive' | 'native-only';
export type GlassPreset = 'normal' | 'glass' | 'full-transparency' | 'reading' | 'custom';
export type ThemeMode = 'dark' | 'light' | 'system';
export type TabLayout = 'horizontal' | 'vertical';
export type SearchEngineId = 'google' | 'duckduckgo' | 'bing' | 'brave';
export type StartupPageMode = 'newtab' | 'restore' | 'custom';
export type SecurityState = 'secure' | 'insecure' | 'internal' | 'local';
export type HomepageBackgroundMode = 'transparent' | 'gradient' | 'solid' | 'image';
export type HomepageAlignment = 'center' | 'top';

export interface HomepageShortcut {
  id: string;
  title: string;
  url: string;
  icon?: string;
}

export interface HomepageSettings {
  showGreeting: boolean;
  customGreeting: string;
  showClock: boolean;
  clockFormat: '12h' | '24h';
  showSeconds: boolean;
  showDate: boolean;
  showSearchBar: boolean;
  searchPlaceholder: string;
  showShortcuts: boolean;
  shortcutSource: 'bookmarks' | 'custom';
  customShortcuts: HomepageShortcut[];
  backgroundMode: HomepageBackgroundMode;
  backgroundGradient: string;
  backgroundColor: string;
  backgroundImageUrl: string;
  backgroundOpacity: number; // 0 to 1
  backgroundBlur: number; // 0 to 30 px
  bodyTransparency: number; // 0 (solid) to 100 (fully transparent)
  bodyBlur: number; // 0 to 40 px
  alignment: HomepageAlignment;
}

export interface TransparencySettings {
  mode: TransparencyMode;
  windowOpacity: number; // 0.4 to 1.0 (Layer 1: OS window alpha)
  toolbarOpacity: number; // 0.05 to 0.95 (Layer 2: browser chrome)
  glassBlur: number; // 0 to 40 px (Layer 2: toolbar glass blur)
  webpageTransparency: boolean; // Layer 3: opt-in transparent webpage mode (default false for sharp Chrome-grade readability)
  webpageOpacity: number; // 0.15 to 0.96 (Layer 3: translucent webpage background opacity)
  webpageGlassBlur: number; // 0 to 24 px (Layer 3: optional subtle webpage surface blur)
  webpageGlassMode: WebpageGlassMode;
  textContrastEnhancement: boolean; // Preserves crisp contrast over translucent surfaces
  readabilityMode: boolean; // Prioritizes sharp ClearType text, opaque tables/forms/cards
  preset: GlassPreset;
}

export interface RecentlyClosedTab {
  id: string;
  url: string;
  title: string;
  favicon?: string | null;
  pinned?: boolean;
  groupTitle?: string;
  groupColor?: TabGroupColor;
  closedAt: number;
}

export interface ClosedWindowTab {
  url: string;
  title: string;
  favicon?: string | null;
  pinned?: boolean;
  groupId?: string | null;
}

export interface ClosedWindowRecord {
  id: string;
  closedAt: number;
  tabs: ClosedWindowTab[];
  groups: TabGroup[];
  activeTabIndex: number;
}

export interface BrowserSettings {
  theme: ThemeMode;
  accentColor: string;
  tabLayout: TabLayout;
  verticalTabsCollapsed: boolean;
  verticalTabsAutoExpand: boolean;
  showBookmarksBar: boolean;
  fontSize: 'small' | 'medium' | 'large';
  defaultZoom: number;
  language: string;
  downloadPath: string;
  askWhereToSave: boolean;
  blockPopups: boolean;
  blockThirdPartyCookies: boolean;
  doNotTrack: boolean;
  launchAtStartup: boolean;
  autoCheckUpdates: boolean;
  startupPage: StartupPageMode;
  startupUrl: string;
  startupUrls: string[];
  homeUrl: string;
  searchEngine: SearchEngineId;
  hardwareAcceleration: boolean;
  offerToSavePasswords: boolean;
  autoFillPasswords: boolean;
  transparency: TransparencySettings;
  homepage: HomepageSettings;
}

export type TabGroupColor =
  | 'blue'
  | 'purple'
  | 'green'
  | 'pink'
  | 'amber'
  | 'cyan'
  | 'red'
  | 'slate';

export interface TabGroup {
  id: string;
  title: string;
  color: TabGroupColor;
  collapsed: boolean;
}

export interface TabInfo {
  id: string;
  title: string;
  url: string;
  favicon: string | null;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  isIncognito: boolean;
  isInternal: boolean;
  securityState: SecurityState;
  zoomFactor: number;
  muted: boolean;
  pinned?: boolean;
  groupId?: string | null;
}

export interface BrowserProfile {
  id: string;
  name: string;
  avatar: string;
  color: string;
  isGuest?: boolean;
  createdAt: number;
}

export interface InstalledExtension {
  id: string;
  name: string;
  version: string;
  description: string;
  path: string;
  enabled: boolean;
  manifestVersion: number;
  permissions: string[];
  popupUrl?: string | null;
  iconDataUrl?: string | null;
}

export type ClearDataTimeRange = 'hour' | 'day' | 'week' | 'all';

export interface ClearBrowsingDataOptions {
  timeRange: ClearDataTimeRange;
  history: boolean;
  cookies: boolean;
  cache: boolean;
  downloads: boolean;
}

export interface DetectedBrowserSource {
  id: string;
  browserName: string;
  profileName: string;
  bookmarksPath: string;
  bookmarkCount: number;
}

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up-to-date'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdateStatus {
  phase: UpdatePhase;
  currentVersion: string;
  latestVersion?: string;
  releaseName?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  downloadUrl?: string;
  assetName?: string;
  downloadProgress?: number; // 0 to 100
  downloadedPath?: string;
  error?: string;
  checkedAt?: number;
}

export interface HistoryItem {
  id: string;
  url: string;
  title: string;
  favicon: string | null;
  visitedAt: number;
}

export interface BookmarkItem {
  id: string;
  url: string;
  title: string;
  favicon: string | null;
  folder: string;
  createdAt: number;
}

export type DownloadState = 'progressing' | 'completed' | 'cancelled' | 'interrupted' | 'paused';

export interface DownloadItem {
  id: string;
  filename: string;
  url: string;
  savePath: string;
  totalBytes: number;
  receivedBytes: number;
  speedBytesPerSec?: number;
  state: DownloadState;
  startedAt: number;
  completedAt?: number;
  mimeType: string;
}

export interface PermissionRecord {
  origin: string;
  permission: string;
  status: 'allow' | 'deny';
  updatedAt: number;
}

export interface PasswordEntry {
  id: string;
  origin: string;
  url: string;
  siteName: string;
  username: string;
  note?: string;
  favicon?: string | null;
  passwordLength: number;
  strength: 'weak' | 'fair' | 'strong';
  reused?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PasswordSaveInput {
  id?: string;
  url: string;
  siteName?: string;
  username: string;
  password: string;
  note?: string;
  favicon?: string | null;
}

export interface PasswordPromptPayload {
  origin: string;
  url: string;
  siteName: string;
  username: string;
  password: string;
  favicon?: string | null;
  isUpdate: boolean;
  existingId?: string;
}

export type OmniboxSuggestionKind = 'url' | 'tab' | 'bookmark' | 'history' | 'search';

export interface OmniboxSuggestion {
  id: string;
  kind: OmniboxSuggestionKind;
  title: string;
  subtitle?: string;
  url?: string;
  query?: string;
  tabId?: string;
  favicon?: string | null;
}

export interface FindInPageResult {
  activeMatchOrdinal: number;
  matches: number;
  finalUpdate: boolean;
}

export interface WindowStateInfo {
  isMaximized: boolean;
  isFullScreen: boolean;
  isFocused: boolean;
  transparencyDiagnostics: TransparencyDiagnostics;
}

export interface TransparencyDiagnostics {
  platform: string;
  osRelease: string;
  isWindows11: boolean;
  electronVersion: string;
  chromiumVersion: string;
  activeMode: TransparencyMode;
  hardwareAccelerationEnabled: boolean;
  windowTransparentFlag: boolean;
  backgroundMaterialActive: string;
  webContentsViewAlphaSupported: boolean;
}

export const DEFAULT_TRANSPARENCY_SETTINGS: TransparencySettings = {
  mode: 'true-alpha',
  windowOpacity: 1.0,
  toolbarOpacity: 0.42,
  glassBlur: 18,
  webpageTransparency: false,
  webpageOpacity: 0.82,
  webpageGlassBlur: 0,
  webpageGlassMode: 'smart',
  textContrastEnhancement: true,
  readabilityMode: true,
  preset: 'normal',
};

export const DEFAULT_HOMEPAGE_SETTINGS: HomepageSettings = {
  showGreeting: true,
  customGreeting: '',
  showClock: true,
  clockFormat: '12h',
  showSeconds: false,
  showDate: true,
  showSearchBar: true,
  searchPlaceholder: '',
  showShortcuts: true,
  shortcutSource: 'bookmarks',
  customShortcuts: [
    { id: 'sc-google', title: 'Google', url: 'https://www.google.com', icon: 'G' },
    { id: 'sc-youtube', title: 'YouTube', url: 'https://www.youtube.com', icon: '▶' },
    { id: 'sc-github', title: 'GitHub', url: 'https://github.com', icon: '⌘' },
    { id: 'sc-wikipedia', title: 'Wikipedia', url: 'https://www.wikipedia.org', icon: 'W' },
  ],
  backgroundMode: 'transparent',
  backgroundGradient: 'linear-gradient(135deg, rgba(59,130,246,0.35), rgba(139,92,246,0.35))',
  backgroundColor: '#0f172a',
  backgroundImageUrl: '',
  backgroundOpacity: 0.45,
  backgroundBlur: 8,
  bodyTransparency: 82,
  bodyBlur: 0,
  alignment: 'center',
};

export const DEFAULT_BROWSER_SETTINGS: BrowserSettings = {
  theme: 'dark',
  accentColor: '#60a5fa',
  tabLayout: 'horizontal',
  verticalTabsCollapsed: true,
  verticalTabsAutoExpand: true,
  showBookmarksBar: true,
  fontSize: 'medium',
  defaultZoom: 1.0,
  language: 'en-US',
  downloadPath: '',
  askWhereToSave: false,
  blockPopups: true,
  blockThirdPartyCookies: false,
  doNotTrack: true,
  launchAtStartup: false,
  autoCheckUpdates: true,
  startupPage: 'restore',
  startupUrl: 'chrome-glass://newtab',
  startupUrls: ['https://www.google.com'],
  homeUrl: 'chrome-glass://newtab',
  searchEngine: 'google',
  hardwareAcceleration: true,
  offerToSavePasswords: true,
  autoFillPasswords: false,
  transparency: DEFAULT_TRANSPARENCY_SETTINGS,
  homepage: DEFAULT_HOMEPAGE_SETTINGS,
};

export const INTERNAL_URLS = {
  NEWTAB: 'chrome-glass://newtab',
  HISTORY: 'chrome-glass://history',
  BOOKMARKS: 'chrome-glass://bookmarks',
  DOWNLOADS: 'chrome-glass://downloads',
  PASSWORDS: 'chrome-glass://passwords',
  EXTENSIONS: 'chrome-glass://extensions',
  SETTINGS: 'chrome-glass://settings',
} as const;

export const SEARCH_ENGINES: Record<SearchEngineId, { name: string; searchUrl: string; homeUrl: string }> = {
  google: {
    name: 'Google',
    searchUrl: 'https://www.google.com/search?q=%s',
    homeUrl: 'https://www.google.com',
  },
  duckduckgo: {
    name: 'DuckDuckGo',
    searchUrl: 'https://duckduckgo.com/?q=%s',
    homeUrl: 'https://duckduckgo.com',
  },
  bing: {
    name: 'Bing',
    searchUrl: 'https://www.bing.com/search?q=%s',
    homeUrl: 'https://www.bing.com',
  },
  brave: {
    name: 'Brave Search',
    searchUrl: 'https://search.brave.com/search?q=%s',
    homeUrl: 'https://search.brave.com',
  },
};

export interface ChromeGlassAPI {
  // Window controls
  windowMinimize: () => Promise<void>;
  windowMaximizeToggle: () => Promise<boolean>;
  windowClose: () => Promise<void>;
  windowToggleFullScreen: () => Promise<boolean>;
  windowGetState: () => Promise<WindowStateInfo>;
  windowResizeByDelta: (edge: string, dx: number, dy: number) => Promise<void>;
  windowStartResize: (edge: string) => Promise<void>;

  // Tabs
  tabCreate: (url?: string, options?: { incognito?: boolean; active?: boolean }) => Promise<TabInfo>;
  tabClose: (tabId: string) => Promise<void>;
  tabSwitch: (tabId: string) => Promise<void>;
  tabDuplicate: (tabId: string) => Promise<TabInfo | null>;
  tabReorder: (fromIndex: number, toIndex: number) => Promise<void>;
  tabList: () => Promise<{ tabs: TabInfo[]; activeTabId: string | null; groups: TabGroup[] }>;
  tabRestoreClosed: (closedId?: string) => Promise<TabInfo | null>;
  tabRecentlyClosedList: () => Promise<RecentlyClosedTab[]>;
  tabClosedWindowsList: () => Promise<ClosedWindowRecord[]>;
  tabRestoreClosedWindow: (windowId: string) => Promise<number>;
  tabRestorePreviousSession: () => Promise<number>;
  tabOpenMany: (urls: string[]) => Promise<void>;
  tabTogglePin: (tabId: string) => Promise<void>;
  tabToggleMute: (tabId: string) => Promise<void>;
  tabGroupCreate: (tabId: string, title?: string, color?: TabGroupColor) => Promise<TabGroup>;
  tabGroupUpdate: (groupId: string, partial: Partial<Omit<TabGroup, 'id'>>) => Promise<void>;
  tabGroupAssign: (tabId: string, groupId: string | null) => Promise<void>;
  tabOpenDevTools: (tabId?: string) => Promise<void>;

  // Navigation
  navGo: (input: string, tabId?: string) => Promise<void>;
  navBack: (tabId?: string) => Promise<void>;
  navForward: (tabId?: string) => Promise<void>;
  navReload: (tabId?: string, ignoreCache?: boolean) => Promise<void>;
  navStop: (tabId?: string) => Promise<void>;
  navHome: (tabId?: string) => Promise<void>;
  navSetZoom: (factor: number, tabId?: string) => Promise<number>;
  navFindInPage: (text: string, options?: { forward?: boolean; findNext?: boolean }) => Promise<void>;
  navStopFindInPage: () => Promise<void>;

  // Omnibox Autocomplete
  omniboxSuggest: (
    query: string,
    engine?: SearchEngineId,
    isIncognito?: boolean
  ) => Promise<OmniboxSuggestion[]>;

  // View layout
  viewSetContentBounds: (bounds: { x: number; y: number; width: number; height: number }) => Promise<void>;
  viewSetOverlayVisible: (visible: boolean) => Promise<void>;
  viewCaptureBackdrop: () => Promise<string | null>;

  // Settings & Transparency
  settingsGet: () => Promise<BrowserSettings>;
  settingsUpdate: (partial: Partial<BrowserSettings>) => Promise<BrowserSettings>;
  transparencyUpdate: (partial: Partial<TransparencySettings>) => Promise<BrowserSettings>;
  transparencySwitchMode: (mode: TransparencyMode) => Promise<BrowserSettings>;
  transparencyGetDiagnostics: () => Promise<TransparencyDiagnostics>;

  // History
  historyList: (query?: string) => Promise<HistoryItem[]>;
  historyDelete: (id: string) => Promise<void>;
  historyClear: (timeRange?: ClearDataTimeRange) => Promise<void>;

  // Privacy & Data
  privacyClearData: (options: ClearBrowsingDataOptions) => Promise<void>;
  systemChooseDownloadFolder: () => Promise<string | null>;
  systemOpenDefaultBrowserSettings: () => Promise<void>;
  systemResetSettings: () => Promise<BrowserSettings>;
  // System & Backup
  systemExportBackup: () => Promise<string>;
  systemImportBackup: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  importDetectBrowsers: () => Promise<DetectedBrowserSource[]>;
  importFromBrowser: (sourceId: string) => Promise<{ imported: number; browserName: string }>;

  // Updates
  updaterGetStatus: () => Promise<UpdateStatus>;
  updaterCheck: () => Promise<UpdateStatus>;
  updaterDownload: () => Promise<UpdateStatus>;
  updaterInstall: () => Promise<boolean>;

  // Bookmarks
  bookmarksList: () => Promise<BookmarkItem[]>;
  bookmarksAdd: (item: { url: string; title: string; favicon?: string | null; folder?: string }) => Promise<BookmarkItem>;
  bookmarksUpdate: (id: string, partial: { title?: string; url?: string; folder?: string }) => Promise<BookmarkItem | null>;
  bookmarksRemove: (id: string) => Promise<void>;
  bookmarksToggle: (url: string, title: string, favicon?: string | null) => Promise<{ bookmarked: boolean; item?: BookmarkItem }>;
  bookmarksExportHtml: () => Promise<string>;
  bookmarksImportHtml: (htmlText: string) => Promise<{ imported: number }>;

  // Downloads
  downloadsList: () => Promise<DownloadItem[]>;
  downloadsOpenFile: (id: string) => Promise<void>;
  downloadsShowInFolder: (id: string) => Promise<void>;
  downloadsPause: (id: string) => Promise<void>;
  downloadsResume: (id: string) => Promise<void>;
  downloadsRetry: (id: string) => Promise<void>;
  downloadsCancel: (id: string) => Promise<void>;
  downloadsRemove: (id: string) => Promise<void>;
  downloadsClearCompleted: () => Promise<void>;

  // Profiles
  profilesList: () => Promise<{ profiles: BrowserProfile[]; activeProfileId: string }>;
  profilesCreate: (name: string, avatar: string, color: string) => Promise<BrowserProfile>;
  profilesSwitch: (profileId: string) => Promise<void>;
  profilesDelete: (profileId: string) => Promise<void>;
  profilesLaunchGuest: () => Promise<void>;

  // Extensions
  extensionsList: () => Promise<InstalledExtension[]>;
  extensionsLoadUnpacked: () => Promise<{ ok: boolean; extension?: InstalledExtension; error?: string }>;
  extensionsToggle: (id: string, enabled: boolean) => Promise<InstalledExtension[]>;
  extensionsRemove: (id: string) => Promise<InstalledExtension[]>;

  // Permissions
  permissionsList: () => Promise<PermissionRecord[]>;
  permissionsSet: (origin: string, permission: string, status: 'allow' | 'deny') => Promise<void>;
  permissionsReset: (origin: string, permission: string) => Promise<void>;

  // Passwords
  passwordsList: (query?: string) => Promise<PasswordEntry[]>;
  passwordsForUrl: (url: string) => Promise<PasswordEntry[]>;
  passwordsReveal: (id: string) => Promise<string | null>;
  passwordsSave: (input: PasswordSaveInput) => Promise<PasswordEntry>;
  passwordsDelete: (id: string) => Promise<void>;
  passwordsClearAll: () => Promise<void>;
  passwordsAutofill: (id: string) => Promise<boolean>;
  passwordsGenerate: (length?: number) => Promise<string>;
  passwordsExportCsv: () => Promise<string>;
  passwordsImportCsv: (csvText: string) => Promise<{ imported: number; skipped: number }>;

  // Events
  onTabsUpdated: (cb: (data: { tabs: TabInfo[]; activeTabId: string | null; groups: TabGroup[] }) => void) => () => void;
  onWindowStateChanged: (cb: (state: WindowStateInfo) => void) => () => void;
  onDownloadsUpdated: (cb: (downloads: DownloadItem[]) => void) => () => void;
  onSettingsUpdated: (cb: (settings: BrowserSettings) => void) => () => void;
  onFindInPageResult: (cb: (result: FindInPageResult) => void) => () => void;
  onShortcutAction: (cb: (action: string) => void) => () => void;
  onPasswordPrompt: (cb: (payload: PasswordPromptPayload) => void) => () => void;
  onPasswordsUpdated: (cb: () => void) => () => void;
  onProfileChanged: (cb: (data: { profiles: BrowserProfile[]; activeProfileId: string }) => void) => () => void;
  onExtensionsUpdated: (cb: (extensions: InstalledExtension[]) => void) => () => void;
  onUpdaterStatus: (cb: (status: UpdateStatus) => void) => () => void;
}
