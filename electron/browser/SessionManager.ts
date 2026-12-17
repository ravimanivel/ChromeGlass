import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import { ClosedWindowRecord, RecentlyClosedTab, TabGroup } from '../../shared/types';

export interface PersistedTabRecord {
  url: string;
  title: string;
  favicon?: string | null;
  pinned?: boolean;
  muted?: boolean;
  groupId?: string | null;
}

export interface SessionSnapshot {
  tabs: PersistedTabRecord[];
  groups: TabGroup[];
  activeTabIndex: number;
  savedAt: number;
}

interface SessionFileData {
  version: number;
  cleanExit: boolean;
  current: SessionSnapshot;
  previous: SessionSnapshot | null;
  recentlyClosed: RecentlyClosedTab[];
  closedWindows: ClosedWindowRecord[];
}

function createEmptySnapshot(): SessionSnapshot {
  return {
    tabs: [],
    groups: [],
    activeTabIndex: 0,
    savedAt: Date.now(),
  };
}

function createEmptyData(): SessionFileData {
  return {
    version: 1,
    cleanExit: true,
    current: createEmptySnapshot(),
    previous: null,
    recentlyClosed: [],
    closedWindows: [],
  };
}

export class SessionManager {
  private filePath: string;
  private backupPath: string;
  private isGuest: boolean;
  private data: SessionFileData;
  private saveTimer: NodeJS.Timeout | null = null;
  private crashedLastRun = false;

  constructor(profileId = 'default', isGuest = false) {
    this.isGuest = isGuest;
    this.filePath = this.resolvePath(profileId);
    this.backupPath = `${this.filePath}.bak`;
    this.data = isGuest ? createEmptyData() : this.load();
    this.crashedLastRun = !isGuest && this.data.cleanExit === false && this.data.current.tabs.length > 0;

    // Mark session as active (dirty) until cleanShutdown() is called
    if (!isGuest) {
      this.data.cleanExit = false;
      this.writeAtomic();
    }
  }

  private resolvePath(profileId: string): string {
    const base = app.getPath('userData');
    if (profileId === 'default') {
      return path.join(base, 'chrome-glass-session.json');
    }
    return path.join(base, 'profiles', profileId, 'chrome-glass-session.json');
  }

  private tryReadFile(targetPath: string): SessionFileData | null {
    try {
      if (!fs.existsSync(targetPath)) return null;
      const raw = fs.readFileSync(targetPath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<SessionFileData>;
      return {
        version: 1,
        cleanExit: typeof parsed.cleanExit === 'boolean' ? parsed.cleanExit : true,
        current:
          parsed.current && Array.isArray(parsed.current.tabs)
            ? {
                tabs: parsed.current.tabs,
                groups: Array.isArray(parsed.current.groups) ? parsed.current.groups : [],
                activeTabIndex:
                  typeof parsed.current.activeTabIndex === 'number' ? parsed.current.activeTabIndex : 0,
                savedAt: typeof parsed.current.savedAt === 'number' ? parsed.current.savedAt : Date.now(),
              }
            : createEmptySnapshot(),
        previous:
          parsed.previous && Array.isArray(parsed.previous.tabs) ? parsed.previous : null,
        recentlyClosed: Array.isArray(parsed.recentlyClosed) ? parsed.recentlyClosed : [],
        closedWindows: Array.isArray(parsed.closedWindows) ? parsed.closedWindows : [],
      };
    } catch {
      return null;
    }
  }

  private load(): SessionFileData {
    return this.tryReadFile(this.filePath) ?? this.tryReadFile(this.backupPath) ?? createEmptyData();
  }

  private writeAtomic(): void {
    if (this.isGuest) return;
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmpPath = `${this.filePath}.tmp`;
      const serialized = JSON.stringify(this.data, null, 2);
      fs.writeFileSync(tmpPath, serialized, 'utf-8');
      if (fs.existsSync(this.filePath)) {
        try {
          fs.copyFileSync(this.filePath, this.backupPath);
        } catch {
          // Ignore backup copy error
        }
      }
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.error('[SessionManager] Atomic write failed:', err);
    }
  }

  public switchProfile(profileId: string, isGuest = false): void {
    this.flushNow();
    if (!this.isGuest) {
      this.data.cleanExit = true;
      this.writeAtomic();
    }
    this.isGuest = isGuest;
    this.filePath = this.resolvePath(profileId);
    this.backupPath = `${this.filePath}.bak`;
    this.data = isGuest ? createEmptyData() : this.load();
    this.crashedLastRun = false;
    if (!isGuest) {
      this.data.cleanExit = false;
      this.writeAtomic();
    }
  }

  public didCrashLastRun(): boolean {
    return this.crashedLastRun;
  }

  public getRecoverableSession(): SessionSnapshot | null {
    if (this.data.current.tabs.length > 0) {
      return structuredClone(this.data.current);
    }
    if (this.data.previous && this.data.previous.tabs.length > 0) {
      return structuredClone(this.data.previous);
    }
    return null;
  }

  public getPreviousSession(): SessionSnapshot | null {
    if (this.data.previous && this.data.previous.tabs.length > 0) {
      return structuredClone(this.data.previous);
    }
    if (this.data.current.tabs.length > 0) {
      return structuredClone(this.data.current);
    }
    return null;
  }

  public scheduleSaveCurrentSession(
    tabs: PersistedTabRecord[],
    groups: TabGroup[],
    activeTabIndex: number
  ): void {
    if (this.isGuest) return;
    this.data.current = {
      tabs: tabs.map((t) => ({ ...t })),
      groups: groups.map((g) => ({ ...g })),
      activeTabIndex: Math.max(0, Math.min(activeTabIndex, Math.max(0, tabs.length - 1))),
      savedAt: Date.now(),
    };
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.writeAtomic();
    }, 350);
  }

  public flushNow(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
      this.writeAtomic();
    }
  }

  public markCleanShutdown(
    tabs: PersistedTabRecord[],
    groups: TabGroup[],
    activeTabIndex: number
  ): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.isGuest) return;

    const snapshot: SessionSnapshot = {
      tabs: tabs.map((t) => ({ ...t })),
      groups: groups.map((g) => ({ ...g })),
      activeTabIndex: Math.max(0, Math.min(activeTabIndex, Math.max(0, tabs.length - 1))),
      savedAt: Date.now(),
    };

    if (snapshot.tabs.length > 0) {
      this.data.current = snapshot;
      this.data.previous = snapshot;

      // Record closed window snapshot for Chrome-style History -> Recent tabs -> "N tabs > Restore window"
      const meaningfulTabs = snapshot.tabs.filter(
        (t) => t.url && t.url !== 'chrome-glass://newtab' && t.url !== 'about:blank'
      );
      if (meaningfulTabs.length > 0) {
        const sig = meaningfulTabs.map((t) => t.url).join('|');
        const latestSig = this.data.closedWindows[0]?.tabs.map((t) => t.url).join('|');
        if (sig !== latestSig) {
          this.data.closedWindows.unshift({
            id: `win-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            closedAt: Date.now(),
            tabs: meaningfulTabs.map((t) => ({
              url: t.url,
              title: t.title || t.url,
              favicon: t.favicon ?? null,
              pinned: t.pinned,
              groupId: t.groupId ?? null,
            })),
            groups: snapshot.groups.map((g) => ({ ...g })),
            activeTabIndex: snapshot.activeTabIndex,
          });
          if (this.data.closedWindows.length > 10) {
            this.data.closedWindows.length = 10;
          }
        }
      }
    }
    this.data.cleanExit = true;
    this.writeAtomic();
  }

  public getClosedWindows(): ClosedWindowRecord[] {
    return this.data.closedWindows.map((w) => structuredClone(w));
  }

  public getClosedWindowSnapshot(windowId: string): SessionSnapshot | null {
    const found = this.data.closedWindows.find((w) => w.id === windowId);
    if (!found) return null;
    return {
      tabs: found.tabs.map((t) => ({
        url: t.url,
        title: t.title,
        favicon: t.favicon ?? null,
        pinned: Boolean(t.pinned),
        muted: false,
        groupId: t.groupId ?? null,
      })),
      groups: found.groups.map((g) => ({ ...g })),
      activeTabIndex: found.activeTabIndex,
      savedAt: found.closedAt,
    };
  }

  public pushRecentlyClosed(entry: Omit<RecentlyClosedTab, 'id' | 'closedAt'>): void {
    if (this.isGuest) return;
    if (!entry.url || entry.url === 'chrome-glass://newtab' || entry.url === 'about:blank') return;

    const item: RecentlyClosedTab = {
      ...entry,
      id: `rc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      closedAt: Date.now(),
    };

    this.data.recentlyClosed.unshift(item);
    if (this.data.recentlyClosed.length > 30) {
      this.data.recentlyClosed.length = 30;
    }
    this.writeAtomic();
  }

  public getRecentlyClosed(): RecentlyClosedTab[] {
    return this.data.recentlyClosed.map((item) => ({ ...item }));
  }

  public popRecentlyClosed(id?: string): RecentlyClosedTab | null {
    if (this.data.recentlyClosed.length === 0) return null;
    if (!id) {
      const first = this.data.recentlyClosed.shift() ?? null;
      if (first) this.writeAtomic();
      return first;
    }
    const idx = this.data.recentlyClosed.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const [removed] = this.data.recentlyClosed.splice(idx, 1);
    this.writeAtomic();
    return removed ?? null;
  }
}
