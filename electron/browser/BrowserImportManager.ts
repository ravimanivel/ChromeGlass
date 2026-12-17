import fs from 'fs';
import os from 'os';
import path from 'path';
import { DetectedBrowserSource } from '../../shared/types';
import { DataStore } from '../store/DataStore';

interface ChromiumBookmarkNode {
  type?: string;
  name?: string;
  url?: string;
  children?: ChromiumBookmarkNode[];
}

interface ChromiumBookmarksFile {
  roots?: {
    bookmark_bar?: ChromiumBookmarkNode;
    other?: ChromiumBookmarkNode;
    synced?: ChromiumBookmarkNode;
  };
}

interface ExtractedBookmark {
  title: string;
  url: string;
  folder: string;
}

const BROWSER_ROOTS: Array<{ name: string; relPath: string; env: 'LOCALAPPDATA' | 'APPDATA' }> = [
  { name: 'Google Chrome', relPath: path.join('Google', 'Chrome', 'User Data'), env: 'LOCALAPPDATA' },
  { name: 'Microsoft Edge', relPath: path.join('Microsoft', 'Edge', 'User Data'), env: 'LOCALAPPDATA' },
  {
    name: 'Brave Browser',
    relPath: path.join('BraveSoftware', 'Brave-Browser', 'User Data'),
    env: 'LOCALAPPDATA',
  },
  { name: 'Vivaldi', relPath: path.join('Vivaldi', 'User Data'), env: 'LOCALAPPDATA' },
  { name: 'Opera', relPath: path.join('Opera Software', 'Opera Stable'), env: 'APPDATA' },
  { name: 'Opera GX', relPath: path.join('Opera Software', 'Opera GX Stable'), env: 'APPDATA' },
];

function extractBookmarksFromNode(
  node: ChromiumBookmarkNode | undefined,
  folderPath: string,
  out: ExtractedBookmark[]
): void {
  if (!node) return;
  if (node.type === 'url' && node.url && /^https?:\/\//i.test(node.url)) {
    out.push({
      title: (node.name || node.url).trim(),
      url: node.url.trim(),
      folder: folderPath || 'Bookmarks Bar',
    });
    return;
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      if (child.type === 'folder') {
        const nextFolder = folderPath
          ? `${folderPath} / ${(child.name || 'Folder').trim()}`
          : (child.name || 'Folder').trim();
        extractBookmarksFromNode(child, nextFolder, out);
      } else {
        extractBookmarksFromNode(child, folderPath, out);
      }
    }
  }
}

function readChromiumBookmarks(bookmarksPath: string): ExtractedBookmark[] {
  try {
    if (!fs.existsSync(bookmarksPath)) return [];
    const raw = fs.readFileSync(bookmarksPath, 'utf-8');
    const parsed = JSON.parse(raw) as ChromiumBookmarksFile;
    const out: ExtractedBookmark[] = [];
    if (parsed.roots?.bookmark_bar) {
      extractBookmarksFromNode(parsed.roots.bookmark_bar, 'Bookmarks Bar', out);
    }
    if (parsed.roots?.other) {
      extractBookmarksFromNode(parsed.roots.other, 'Other Bookmarks', out);
    }
    if (parsed.roots?.synced) {
      extractBookmarksFromNode(parsed.roots.synced, 'Synced Bookmarks', out);
    }
    return out;
  } catch {
    return [];
  }
}

function readProfileDisplayName(profileDir: string, fallbackName: string): string {
  try {
    const prefsPath = path.join(profileDir, 'Preferences');
    if (fs.existsSync(prefsPath)) {
      const parsed = JSON.parse(fs.readFileSync(prefsPath, 'utf-8')) as {
        profile?: { name?: string };
      };
      if (parsed.profile?.name && parsed.profile.name.trim()) {
        return parsed.profile.name.trim();
      }
    }
  } catch {
    // Ignore unreadable Preferences
  }
  return fallbackName;
}

export class BrowserImportManager {
  private store: DataStore;
  private detectedCache = new Map<string, DetectedBrowserSource>();

  constructor(store: DataStore) {
    this.store = store;
  }

  public detectInstalledBrowsers(): DetectedBrowserSource[] {
    this.detectedCache.clear();
    const sources: DetectedBrowserSource[] = [];

    const localAppData =
      process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const appData =
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');

    for (const browser of BROWSER_ROOTS) {
      const baseDir = path.join(
        browser.env === 'LOCALAPPDATA' ? localAppData : appData,
        browser.relPath
      );
      if (!fs.existsSync(baseDir)) continue;

      // Opera stores Bookmarks directly inside the Stable folder; Chrome/Edge/Brave use Default + Profile N
      const directBookmarks = path.join(baseDir, 'Bookmarks');
      if (fs.existsSync(directBookmarks)) {
        const list = readChromiumBookmarks(directBookmarks);
        if (list.length > 0) {
          const id = `${browser.name.toLowerCase().replace(/\s+/g, '-')}-default`;
          const src: DetectedBrowserSource = {
            id,
            browserName: browser.name,
            profileName: 'Default',
            bookmarksPath: directBookmarks,
            bookmarkCount: list.length,
          };
          this.detectedCache.set(id, src);
          sources.push(src);
        }
        continue;
      }

      try {
        const subdirs = fs
          .readdirSync(baseDir, { withFileTypes: true })
          .filter(
            (d) =>
              d.isDirectory() &&
              (d.name === 'Default' || /^Profile \d+$/i.test(d.name))
          );

        for (const sub of subdirs) {
          const profileDir = path.join(baseDir, sub.name);
          const bmPath = path.join(profileDir, 'Bookmarks');
          if (!fs.existsSync(bmPath)) continue;
          const list = readChromiumBookmarks(bmPath);
          if (list.length === 0) continue;

          const profileName = readProfileDisplayName(profileDir, sub.name);
          const id = `${browser.name.toLowerCase().replace(/\s+/g, '-')}-${sub.name
            .toLowerCase()
            .replace(/\s+/g, '-')}`;
          const src: DetectedBrowserSource = {
            id,
            browserName: browser.name,
            profileName,
            bookmarksPath: bmPath,
            bookmarkCount: list.length,
          };
          this.detectedCache.set(id, src);
          sources.push(src);
        }
      } catch {
        // Skip unreadable browser directories
      }
    }

    return sources;
  }

  public importFromSource(sourceId: string): { imported: number; browserName: string } {
    if (this.detectedCache.size === 0) {
      this.detectInstalledBrowsers();
    }
    const source = this.detectedCache.get(sourceId);
    if (!source) {
      return { imported: 0, browserName: 'Unknown' };
    }

    const extracted = readChromiumBookmarks(source.bookmarksPath);
    let imported = 0;
    for (const bm of extracted) {
      let favicon: string | null = null;
      try {
        const origin = new URL(bm.url).origin;
        favicon = `${origin}/favicon.ico`;
      } catch {
        favicon = null;
      }
      this.store.addBookmark({
        url: bm.url,
        title: bm.title,
        favicon,
        folder: bm.folder,
      });
      imported++;
    }

    return { imported, browserName: `${source.browserName} (${source.profileName})` };
  }
}
