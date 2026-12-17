import fs from 'fs';
import path from 'path';
import { app, net, shell } from 'electron';
import { UpdateStatus } from '../../shared/types';

const GITHUB_OWNER = 'ravimanivel';
const GITHUB_REPO = 'ChromeGlass';

interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
}

function parseSemver(raw: string): [number, number, number] {
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0];
  const parts = cleaned.split('.').map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isNewerVersion(latest: string, current: string): boolean {
  const [lMaj, lMin, lPat] = parseSemver(latest);
  const [cMaj, cMin, cPat] = parseSemver(current);
  if (lMaj !== cMaj) return lMaj > cMaj;
  if (lMin !== cMin) return lMin > cMin;
  return lPat > cPat;
}

export class UpdateManager {
  private status: UpdateStatus;
  private onStatusChange: (status: UpdateStatus) => void;
  private isDownloading = false;

  constructor(onStatusChange: (status: UpdateStatus) => void) {
    this.onStatusChange = onStatusChange;
    this.status = {
      phase: 'idle',
      currentVersion: app.getVersion(),
    };
  }

  public getStatus(): UpdateStatus {
    return { ...this.status };
  }

  private setStatus(next: UpdateStatus): UpdateStatus {
    this.status = next;
    this.onStatusChange({ ...this.status });
    return this.getStatus();
  }

  public async checkForUpdates(): Promise<UpdateStatus> {
    const currentVersion = app.getVersion();
    this.setStatus({
      ...this.status,
      phase: 'checking',
      currentVersion,
      error: undefined,
    });

    try {
      const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
      const res = await net.fetch(apiUrl, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `ChromeGlass/${currentVersion}`,
        },
      });

      if (res.status === 404) {
        return this.setStatus({
          phase: 'up-to-date',
          currentVersion,
          latestVersion: currentVersion,
          checkedAt: Date.now(),
        });
      }

      if (!res.ok) {
        throw new Error(`GitHub API returned HTTP ${res.status}`);
      }

      const release = (await res.json()) as GitHubReleaseResponse;
      const latestTag = (release.tag_name || currentVersion).replace(/^v/i, '');
      const assets = Array.isArray(release.assets) ? release.assets : [];

      // Prefer Setup installer .exe, fallback to any .exe asset
      const setupAsset =
        assets.find((a) => /setup.*\.exe$/i.test(a.name)) ||
        assets.find((a) => /\.exe$/i.test(a.name));

      if (isNewerVersion(latestTag, currentVersion)) {
        return this.setStatus({
          phase: 'available',
          currentVersion,
          latestVersion: latestTag,
          releaseName: release.name || `v${latestTag}`,
          releaseNotes: (release.body || '').slice(0, 1500),
          releaseUrl:
            release.html_url || `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
          downloadUrl: setupAsset?.browser_download_url,
          assetName: setupAsset?.name,
          checkedAt: Date.now(),
        });
      }

      return this.setStatus({
        phase: 'up-to-date',
        currentVersion,
        latestVersion: latestTag,
        releaseName: release.name || `v${latestTag}`,
        releaseUrl: release.html_url,
        checkedAt: Date.now(),
      });
    } catch (err) {
      return this.setStatus({
        phase: 'error',
        currentVersion,
        error: err instanceof Error ? err.message : 'Unable to check for updates',
        checkedAt: Date.now(),
      });
    }
  }

  public async downloadUpdate(): Promise<UpdateStatus> {
    if (this.isDownloading) return this.getStatus();

    const { downloadUrl, assetName, releaseUrl } = this.status;
    if (!downloadUrl) {
      if (releaseUrl) {
        await shell.openExternal(releaseUrl);
      }
      return this.getStatus();
    }

    this.isDownloading = true;
    this.setStatus({
      ...this.status,
      phase: 'downloading',
      downloadProgress: 0,
      error: undefined,
    });

    try {
      const res = await net.fetch(downloadUrl, {
        headers: { 'User-Agent': `ChromeGlass/${this.status.currentVersion}` },
      });
      if (!res.ok || !res.body) {
        throw new Error(`Download failed (HTTP ${res.status})`);
      }

      const totalBytes = Number(res.headers.get('content-length') || 0);
      const safeName = (assetName || `ChromeGlass-Setup-${this.status.latestVersion || 'latest'}.exe`).replace(
        /[<>:"/\\|?*]/g,
        '_'
      );
      const outDir = path.join(app.getPath('temp'), 'chrome-glass-updates');
      if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, safeName);

      const fileStream = fs.createWriteStream(outPath);
      const reader = res.body.getReader();
      let received = 0;
      let lastPct = -1;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          fileStream.write(Buffer.from(value));
          received += value.byteLength;
          if (totalBytes > 0) {
            const pct = Math.min(99, Math.round((received / totalBytes) * 100));
            if (pct !== lastPct) {
              lastPct = pct;
              this.setStatus({
                ...this.status,
                phase: 'downloading',
                downloadProgress: pct,
              });
            }
          }
        }
      }

      await new Promise<void>((resolve, reject) => {
        fileStream.on('finish', () => resolve());
        fileStream.on('error', reject);
        fileStream.end();
      });

      return this.setStatus({
        ...this.status,
        phase: 'downloaded',
        downloadProgress: 100,
        downloadedPath: outPath,
      });
    } catch (err) {
      return this.setStatus({
        ...this.status,
        phase: 'error',
        error: err instanceof Error ? err.message : 'Failed to download update',
      });
    } finally {
      this.isDownloading = false;
    }
  }

  public async installDownloadedUpdate(): Promise<boolean> {
    const target = this.status.downloadedPath;
    if (!target || !fs.existsSync(target)) return false;
    const errMsg = await shell.openPath(target);
    if (errMsg) {
      this.setStatus({
        ...this.status,
        phase: 'error',
        error: `Could not launch installer: ${errMsg}`,
      });
      return false;
    }
    // Quit Chrome Glass so the NSIS installer can cleanly replace files
    setTimeout(() => {
      app.quit();
    }, 350);
    return true;
  }
}
