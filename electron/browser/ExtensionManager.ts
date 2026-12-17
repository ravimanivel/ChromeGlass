import fs from 'fs';
import path from 'path';
import { BrowserWindow, dialog, Session } from 'electron';
import { InstalledExtension } from '../../shared/types';
import { DataStore, StoredExtensionRef } from '../store/DataStore';

interface ManifestJson {
  name?: string;
  version?: string;
  description?: string;
  manifest_version?: number;
  permissions?: string[];
  host_permissions?: string[];
  action?: { default_popup?: string };
  browser_action?: { default_popup?: string };
  icons?: Record<string, string>;
}

export class ExtensionManager {
  private store: DataStore;
  private getSession: () => Session;
  private getWindow: () => BrowserWindow | null;
  private onUpdated: (extensions: InstalledExtension[]) => void;
  private loadedMap = new Map<string, InstalledExtension>(); // keyed by path

  constructor(
    store: DataStore,
    getSession: () => Session,
    getWindow: () => BrowserWindow | null,
    onUpdated: (extensions: InstalledExtension[]) => void
  ) {
    this.store = store;
    this.getSession = getSession;
    this.getWindow = getWindow;
    this.onUpdated = onUpdated;
  }

  private readManifest(extPath: string): ManifestJson | null {
    try {
      const manifestFile = path.join(extPath, 'manifest.json');
      if (!fs.existsSync(manifestFile)) return null;
      return JSON.parse(fs.readFileSync(manifestFile, 'utf-8')) as ManifestJson;
    } catch {
      return null;
    }
  }

  private readIconDataUrl(extPath: string, manifest: ManifestJson): string | null {
    try {
      const icons = manifest.icons;
      if (!icons) return null;
      const key = icons['48'] || icons['32'] || icons['128'] || icons['16'] || Object.values(icons)[0];
      if (!key) return null;
      const iconPath = path.join(extPath, key);
      if (!fs.existsSync(iconPath)) return null;
      const ext = path.extname(iconPath).toLowerCase();
      const mime = ext === '.svg' ? 'image/svg+xml' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
      return `data:${mime};base64,${fs.readFileSync(iconPath).toString('base64')}`;
    } catch {
      return null;
    }
  }

  public async loadPersistedExtensions(): Promise<void> {
    this.loadedMap.clear();
    const refs = this.store.getExtensionRefs();
    for (const ref of refs) {
      await this.registerExtension(ref.path, ref.enabled, false);
    }
    this.emit();
  }

  private async registerExtension(
    extPath: string,
    enabled: boolean,
    persist: boolean
  ): Promise<{ ok: boolean; extension?: InstalledExtension; error?: string }> {
    const manifest = this.readManifest(extPath);
    if (!manifest) {
      return { ok: false, error: 'Selected folder does not contain a valid manifest.json' };
    }

    const ses = this.getSession();
    let id = `ext-${Buffer.from(extPath).toString('hex').slice(0, 16)}`;
    let loadedName = manifest.name || path.basename(extPath);
    let loadedVersion = manifest.version || '1.0.0';

    if (enabled) {
      try {
        const loaded = await ses.loadExtension(extPath, { allowFileAccess: false });
        id = loaded.id;
        loadedName = loaded.name || loadedName;
        loadedVersion = loaded.version || loadedVersion;
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to load Chromium extension',
        };
      }
    }

    const popupRel = manifest.action?.default_popup || manifest.browser_action?.default_popup || null;
    const entry: InstalledExtension = {
      id,
      name: loadedName,
      version: loadedVersion,
      description: manifest.description || '',
      path: extPath,
      enabled,
      manifestVersion: manifest.manifest_version ?? 3,
      permissions: [...(manifest.permissions || []), ...(manifest.host_permissions || [])],
      popupUrl: enabled && popupRel ? `chrome-extension://${id}/${popupRel.replace(/^\//, '')}` : null,
      iconDataUrl: this.readIconDataUrl(extPath, manifest),
    };

    this.loadedMap.set(extPath, entry);

    if (persist) {
      this.persistRefs();
      this.emit();
    }

    return { ok: true, extension: entry };
  }

  public async loadUnpackedFromDialog(): Promise<{
    ok: boolean;
    extension?: InstalledExtension;
    error?: string;
  }> {
    const win = this.getWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Select Unpacked Chromium Extension Folder (containing manifest.json)',
      properties: ['openDirectory'],
    });

    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false };
    }

    return this.registerExtension(res.filePaths[0], true, true);
  }

  public async toggle(id: string, enabled: boolean): Promise<InstalledExtension[]> {
    const target = Array.from(this.loadedMap.values()).find((e) => e.id === id);
    if (!target) return this.list();

    const ses = this.getSession();
    if (!enabled) {
      try {
        ses.removeExtension(target.id);
      } catch {
        // Ignore if already unloaded
      }
      target.enabled = false;
      target.popupUrl = null;
      this.loadedMap.set(target.path, target);
    } else {
      await this.registerExtension(target.path, true, false);
    }

    this.persistRefs();
    this.emit();
    return this.list();
  }

  public async remove(id: string): Promise<InstalledExtension[]> {
    const target = Array.from(this.loadedMap.values()).find((e) => e.id === id);
    if (!target) return this.list();

    try {
      this.getSession().removeExtension(target.id);
    } catch {
      // Ignore if not currently loaded
    }

    this.loadedMap.delete(target.path);
    this.persistRefs();
    this.emit();
    return this.list();
  }

  public list(): InstalledExtension[] {
    return Array.from(this.loadedMap.values()).map((e) => ({ ...e }));
  }

  private persistRefs(): void {
    const refs: StoredExtensionRef[] = Array.from(this.loadedMap.values()).map((e) => ({
      path: e.path,
      enabled: e.enabled,
    }));
    this.store.setExtensionRefs(refs);
  }

  private emit(): void {
    this.onUpdated(this.list());
  }
}
