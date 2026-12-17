import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import {
  BookmarkItem,
  BrowserSettings,
  ClearDataTimeRange,
  DEFAULT_BROWSER_SETTINGS,
  DEFAULT_HOMEPAGE_SETTINGS,
  DEFAULT_TRANSPARENCY_SETTINGS,
  DownloadItem,
  HistoryItem,
  PermissionRecord,
} from '../../shared/types';

export interface StoredExtensionRef {
  path: string;
  enabled: boolean;
}

export interface SavedSessionTab {
  url: string;
  title: string;
}

export interface StoredPasswordRecord {
  id: string;
  origin: string;
  url: string;
  siteName: string;
  username: string;
  passwordCipher: string;
  passwordLength: number;
  note?: string;
  favicon?: string | null;
  createdAt: number;
  updatedAt: number;
}

interface PersistedData {
  settings: BrowserSettings;
  history: HistoryItem[];
  bookmarks: BookmarkItem[];
  downloads: DownloadItem[];
  permissions: PermissionRecord[];
  passwords: StoredPasswordRecord[];
  extensions: StoredExtensionRef[];
  lastSessionTabs: SavedSessionTab[];
  lastActiveTabIndex: number;
}

const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  {
    id: 'bm-google',
    url: 'https://www.google.com',
    title: 'Google',
    favicon: 'https://www.google.com/favicon.ico',
    folder: 'Bookmarks Bar',
    createdAt: Date.now(),
  },
  {
    id: 'bm-github',
    url: 'https://github.com',
    title: 'GitHub',
    favicon: 'https://github.com/favicon.ico',
    folder: 'Bookmarks Bar',
    createdAt: Date.now(),
  },
  {
    id: 'bm-wikipedia',
    url: 'https://www.wikipedia.org',
    title: 'Wikipedia',
    favicon: 'https://www.wikipedia.org/static/favicon/wikipedia.ico',
    folder: 'Bookmarks Bar',
    createdAt: Date.now(),
  },
  {
    id: 'bm-mdn',
    url: 'https://developer.mozilla.org',
    title: 'MDN Web Docs',
    favicon: 'https://developer.mozilla.org/favicon-48x48.png',
    folder: 'Bookmarks Bar',
    createdAt: Date.now(),
  },
];

export class DataStore {
  private filePath: string;
  private isGuest = false;
  private data: PersistedData;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(profileId = 'default', isGuest = false) {
    this.isGuest = isGuest;
    this.filePath = this.resolveStorePath(profileId);
    this.data = isGuest ? this.createDefaultData() : this.load();
  }

  private resolveStorePath(profileId: string): string {
    const userDataPath = app.getPath('userData');
    if (profileId === 'default') {
      return path.join(userDataPath, 'chrome-glass-store.json');
    }
    return path.join(userDataPath, 'profiles', profileId, 'chrome-glass-store.json');
  }

  private createDefaultData(): PersistedData {
    return {
      settings: structuredClone(DEFAULT_BROWSER_SETTINGS),
      history: [],
      bookmarks: [...DEFAULT_BOOKMARKS],
      downloads: [],
      permissions: [],
      passwords: [],
      extensions: [],
      lastSessionTabs: [],
      lastActiveTabIndex: 0,
    };
  }

  public switchProfile(profileId: string, isGuest = false): void {
    if (!this.isGuest) {
      this.saveNow();
    }
    this.isGuest = isGuest;
    this.filePath = this.resolveStorePath(profileId);
    this.data = isGuest ? this.createDefaultData() : this.load();
  }

  private load(): PersistedData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedData>;
        const rawTransparency = parsed.settings?.transparency as
          | (Omit<Partial<BrowserSettings['transparency']>, 'preset'> & { preset?: string })
          | undefined;
        const legacyPreset = String(rawTransparency?.preset || '');
        const isLegacyTransparency =
          Boolean(rawTransparency) &&
          (rawTransparency?.readabilityMode === undefined ||
            legacyPreset === 'dark-glass' ||
            legacyPreset === 'light-glass' ||
            legacyPreset === 'crystal-clear');

        return {
          settings: {
            ...DEFAULT_BROWSER_SETTINGS,
            ...(parsed.settings || {}),
            transparency: isLegacyTransparency
              ? {
                  ...DEFAULT_TRANSPARENCY_SETTINGS,
                  mode: rawTransparency?.mode ?? DEFAULT_TRANSPARENCY_SETTINGS.mode,
                  toolbarOpacity: rawTransparency?.toolbarOpacity ?? DEFAULT_TRANSPARENCY_SETTINGS.toolbarOpacity,
                  glassBlur: rawTransparency?.glassBlur ?? DEFAULT_TRANSPARENCY_SETTINGS.glassBlur,
                }
              : {
                  ...DEFAULT_TRANSPARENCY_SETTINGS,
                  ...(parsed.settings?.transparency || {}),
                },
            homepage: {
              ...DEFAULT_HOMEPAGE_SETTINGS,
              ...(parsed.settings?.homepage || {}),
              customShortcuts: Array.isArray(parsed.settings?.homepage?.customShortcuts)
                ? parsed.settings.homepage.customShortcuts
                : DEFAULT_HOMEPAGE_SETTINGS.customShortcuts,
            },
          },
          history: Array.isArray(parsed.history) ? parsed.history : [],
          bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : DEFAULT_BOOKMARKS,
          downloads: Array.isArray(parsed.downloads) ? parsed.downloads : [],
          permissions: Array.isArray(parsed.permissions) ? parsed.permissions : [],
          passwords: Array.isArray(parsed.passwords) ? parsed.passwords : [],
          extensions: Array.isArray(parsed.extensions) ? parsed.extensions : [],
          lastSessionTabs: Array.isArray(parsed.lastSessionTabs) ? parsed.lastSessionTabs : [],
          lastActiveTabIndex: typeof parsed.lastActiveTabIndex === 'number' ? parsed.lastActiveTabIndex : 0,
        };
      }
    } catch (err) {
      console.error('[DataStore] Failed to load store, using defaults:', err);
    }

    return this.createDefaultData();
  }

  private scheduleSave(): void {
    if (this.isGuest) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      this.saveNow();
    }, 250);
  }

  public saveNow(): void {
    if (this.isGuest) return;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('[DataStore] Failed to save store:', err);
    }
  }

  public getSettings(): BrowserSettings {
    return structuredClone(this.data.settings);
  }

  public updateSettings(partial: Partial<BrowserSettings>): BrowserSettings {
    this.data.settings = {
      ...this.data.settings,
      ...partial,
      transparency: {
        ...this.data.settings.transparency,
        ...(partial.transparency || {}),
      },
      homepage: {
        ...this.data.settings.homepage,
        ...(partial.homepage || {}),
      },
    };
    this.scheduleSave();
    return this.getSettings();
  }

  public getHistory(query?: string): HistoryItem[] {
    if (!query || !query.trim()) {
      return [...this.data.history];
    }
    const q = query.trim().toLowerCase();
    return this.data.history.filter(
      (item) => item.title.toLowerCase().includes(q) || item.url.toLowerCase().includes(q)
    );
  }

  public addHistory(url: string, title: string, favicon: string | null): void {
    if (!url || url.startsWith('chrome-glass://') || url === 'about:blank') return;
    const now = Date.now();
    // Avoid duplicating the exact same URL within 10 seconds
    const latest = this.data.history[0];
    if (latest && latest.url === url && now - latest.visitedAt < 10_000) {
      latest.title = title || latest.title;
      latest.favicon = favicon || latest.favicon;
      latest.visitedAt = now;
    } else {
      this.data.history.unshift({
        id: `hist-${now}-${Math.random().toString(36).slice(2, 8)}`,
        url,
        title: title || url,
        favicon,
        visitedAt: now,
      });
      if (this.data.history.length > 2000) {
        this.data.history.length = 2000;
      }
    }
    this.scheduleSave();
  }

  public deleteHistory(id: string): void {
    this.data.history = this.data.history.filter((h) => h.id !== id);
    this.scheduleSave();
  }

  public clearHistory(timeRange: ClearDataTimeRange = 'all'): void {
    if (timeRange === 'all') {
      this.data.history = [];
    } else {
      const now = Date.now();
      const cutoff =
        timeRange === 'hour'
          ? now - 3_600_000
          : timeRange === 'day'
            ? now - 86_400_000
            : now - 7 * 86_400_000;
      this.data.history = this.data.history.filter((h) => h.visitedAt < cutoff);
    }
    this.scheduleSave();
  }

  public getBookmarks(): BookmarkItem[] {
    return [...this.data.bookmarks];
  }

  public addBookmark(item: { url: string; title: string; favicon?: string | null; folder?: string }): BookmarkItem {
    const existing = this.data.bookmarks.find((b) => b.url === item.url);
    if (existing) {
      existing.title = item.title || existing.title;
      if (item.favicon !== undefined) existing.favicon = item.favicon;
      this.scheduleSave();
      return { ...existing };
    }
    const created: BookmarkItem = {
      id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      url: item.url,
      title: item.title || item.url,
      favicon: item.favicon ?? null,
      folder: item.folder || 'Bookmarks Bar',
      createdAt: Date.now(),
    };
    this.data.bookmarks.unshift(created);
    this.scheduleSave();
    return { ...created };
  }

  public updateBookmark(
    id: string,
    partial: { title?: string; url?: string; folder?: string }
  ): BookmarkItem | null {
    const found = this.data.bookmarks.find((b) => b.id === id);
    if (!found) return null;
    if (partial.title !== undefined) found.title = partial.title.trim() || found.title;
    if (partial.url !== undefined && partial.url.trim()) found.url = partial.url.trim();
    if (partial.folder !== undefined) found.folder = partial.folder.trim() || 'Bookmarks Bar';
    this.scheduleSave();
    return { ...found };
  }

  public exportBookmarksHtml(): string {
    const byFolder = new Map<string, BookmarkItem[]>();
    for (const bm of this.data.bookmarks) {
      const folder = bm.folder || 'Bookmarks Bar';
      const arr = byFolder.get(folder) ?? [];
      arr.push(bm);
      byFolder.set(folder, arr);
    }
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const lines = [
      '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
      '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
      '<TITLE>Bookmarks</TITLE>',
      '<H1>Bookmarks</H1>',
      '<DL><p>',
    ];
    for (const [folder, items] of byFolder.entries()) {
      lines.push(`  <DT><H3>${esc(folder)}</H3>`);
      lines.push('  <DL><p>');
      for (const bm of items) {
        lines.push(
          `    <DT><A HREF="${esc(bm.url)}" ADD_DATE="${Math.floor(bm.createdAt / 1000)}">${esc(bm.title)}</A>`
        );
      }
      lines.push('  </DL><p>');
    }
    lines.push('</DL><p>');
    return lines.join('\n');
  }

  public importBookmarksHtml(htmlText: string): { imported: number } {
    let imported = 0;
    let currentFolder = 'Imported Bookmarks';
    const lines = htmlText.split(/\r?\n/);
    for (const line of lines) {
      const folderMatch = line.match(/<H3[^>]*>([^<]+)<\/H3>/i);
      if (folderMatch) {
        currentFolder = folderMatch[1].trim() || 'Imported Bookmarks';
        continue;
      }
      const linkMatch = line.match(/<A[^>]*HREF="([^"]+)"[^>]*>([^<]*)<\/A>/i);
      if (linkMatch) {
        const url = linkMatch[1].trim();
        const title = linkMatch[2].trim() || url;
        if (/^https?:\/\//i.test(url)) {
          this.addBookmark({ url, title, folder: currentFolder });
          imported++;
        }
      }
    }
    return { imported };
  }

  public removeBookmark(id: string): void {
    this.data.bookmarks = this.data.bookmarks.filter((b) => b.id !== id);
    this.scheduleSave();
  }

  public toggleBookmark(
    url: string,
    title: string,
    favicon?: string | null
  ): { bookmarked: boolean; item?: BookmarkItem } {
    const existing = this.data.bookmarks.find((b) => b.url === url);
    if (existing) {
      this.removeBookmark(existing.id);
      return { bookmarked: false };
    }
    const added = this.addBookmark({ url, title, favicon });
    return { bookmarked: true, item: added };
  }

  public getDownloads(): DownloadItem[] {
    return [...this.data.downloads];
  }

  public upsertDownload(item: DownloadItem): void {
    const idx = this.data.downloads.findIndex((d) => d.id === item.id);
    if (idx >= 0) {
      this.data.downloads[idx] = { ...item };
    } else {
      this.data.downloads.unshift({ ...item });
      if (this.data.downloads.length > 200) {
        this.data.downloads.length = 200;
      }
    }
    this.scheduleSave();
  }

  public removeDownload(id: string): void {
    this.data.downloads = this.data.downloads.filter((d) => d.id !== id);
    this.scheduleSave();
  }

  public clearCompletedDownloads(): void {
    this.data.downloads = this.data.downloads.filter((d) => d.state === 'progressing' || d.state === 'paused');
    this.scheduleSave();
  }

  public getPermissions(): PermissionRecord[] {
    return [...this.data.permissions];
  }

  public setPermission(origin: string, permission: string, status: 'allow' | 'deny'): void {
    const idx = this.data.permissions.findIndex((p) => p.origin === origin && p.permission === permission);
    const record: PermissionRecord = {
      origin,
      permission,
      status,
      updatedAt: Date.now(),
    };
    if (idx >= 0) {
      this.data.permissions[idx] = record;
    } else {
      this.data.permissions.unshift(record);
    }
    this.scheduleSave();
  }

  public resetPermission(origin: string, permission: string): void {
    this.data.permissions = this.data.permissions.filter(
      (p) => !(p.origin === origin && p.permission === permission)
    );
    this.scheduleSave();
  }

  public getPermissionStatus(origin: string, permission: string): 'allow' | 'deny' | null {
    const found = this.data.permissions.find((p) => p.origin === origin && p.permission === permission);
    return found ? found.status : null;
  }

  public saveSessionTabs(tabs: SavedSessionTab[], activeIndex: number): void {
    this.data.lastSessionTabs = tabs;
    this.data.lastActiveTabIndex = activeIndex;
    this.saveNow();
  }

  public getLastSession(): { tabs: SavedSessionTab[]; activeIndex: number } {
    return {
      tabs: [...this.data.lastSessionTabs],
      activeIndex: this.data.lastActiveTabIndex,
    };
  }

  public getRawPasswords(): StoredPasswordRecord[] {
    return this.data.passwords.map((p) => ({ ...p }));
  }

  public upsertRawPassword(record: StoredPasswordRecord): StoredPasswordRecord {
    const idx = this.data.passwords.findIndex((p) => p.id === record.id);
    if (idx >= 0) {
      this.data.passwords[idx] = { ...record };
    } else {
      this.data.passwords.unshift({ ...record });
    }
    this.scheduleSave();
    return { ...record };
  }

  public deleteRawPassword(id: string): void {
    this.data.passwords = this.data.passwords.filter((p) => p.id !== id);
    this.scheduleSave();
  }

  public clearRawPasswords(): void {
    this.data.passwords = [];
    this.scheduleSave();
  }

  public getExtensionRefs(): StoredExtensionRef[] {
    return this.data.extensions.map((e) => ({ ...e }));
  }

  public setExtensionRefs(refs: StoredExtensionRef[]): void {
    this.data.extensions = refs.map((e) => ({ ...e }));
    this.scheduleSave();
  }

  public resetSettings(): BrowserSettings {
    this.data.settings = structuredClone(DEFAULT_BROWSER_SETTINGS);
    this.scheduleSave();
    return this.getSettings();
  }

  public exportBackupJson(): string {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: this.data.settings,
        bookmarks: this.data.bookmarks,
      },
      null,
      2
    );
  }

  public importBackupJson(jsonText: string): { ok: boolean; error?: string } {
    try {
      const parsed = JSON.parse(jsonText) as {
        settings?: Partial<BrowserSettings>;
        bookmarks?: BookmarkItem[];
      };
      if (parsed.settings) {
        this.updateSettings(parsed.settings);
      }
      if (Array.isArray(parsed.bookmarks)) {
        for (const bm of parsed.bookmarks) {
          if (bm && typeof bm.url === 'string' && bm.url.trim()) {
            this.addBookmark({
              url: bm.url,
              title: bm.title || bm.url,
              favicon: bm.favicon ?? null,
              folder: bm.folder || 'Bookmarks Bar',
            });
          }
        }
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON backup' };
    }
  }
}

export function readHardwareAccelerationPreference(): boolean {
  try {
    const storePath = path.join(app.getPath('userData'), 'chrome-glass-store.json');
    if (fs.existsSync(storePath)) {
      const raw = fs.readFileSync(storePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      if (typeof parsed.settings?.hardwareAcceleration === 'boolean') {
        return parsed.settings.hardwareAcceleration;
      }
    }
  } catch {
    // default to true
  }
  return true;
}
