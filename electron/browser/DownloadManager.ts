import path from 'path';
import { app, DownloadItem as ElectronDownloadItem, Notification, Session, shell } from 'electron';
import { DownloadItem } from '../../shared/types';
import { DataStore } from '../store/DataStore';

export class DownloadManager {
  private store: DataStore;
  private activeDownloads = new Map<string, ElectronDownloadItem>();
  private attachedSessions = new WeakSet<Session>();
  private onUpdate: (downloads: DownloadItem[]) => void;

  constructor(store: DataStore, onUpdate: (downloads: DownloadItem[]) => void) {
    this.store = store;
    this.onUpdate = onUpdate;
  }

  public attachToSession(ses: Session): void {
    if (this.attachedSessions.has(ses)) return;
    this.attachedSessions.add(ses);

    ses.on('will-download', (_event, item) => {
      const id = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const settings = this.store.getSettings();
      const downloadsDir = settings.downloadPath || app.getPath('downloads');
      const filename = item.getFilename();
      const savePath = path.join(downloadsDir, filename);
      if (!settings.askWhereToSave) {
        item.setSavePath(savePath);
      }

      this.activeDownloads.set(id, item);

      let lastBytes = 0;
      let lastTime = Date.now();

      const record: DownloadItem = {
        id,
        filename,
        url: item.getURL(),
        savePath,
        totalBytes: item.getTotalBytes(),
        receivedBytes: item.getReceivedBytes(),
        speedBytesPerSec: 0,
        state: 'progressing',
        startedAt: Date.now(),
        mimeType: item.getMimeType(),
      };

      this.store.upsertDownload(record);
      this.emitUpdate();

      item.on('updated', (_e, state) => {
        const now = Date.now();
        const received = item.getReceivedBytes();
        const elapsedSec = Math.max(0.25, (now - lastTime) / 1000);
        if (now - lastTime >= 350) {
          record.speedBytesPerSec = Math.max(0, Math.round((received - lastBytes) / elapsedSec));
          lastBytes = received;
          lastTime = now;
        }
        record.receivedBytes = received;
        record.totalBytes = item.getTotalBytes();
        record.savePath = item.getSavePath() || record.savePath;
        record.state = state === 'interrupted' ? 'interrupted' : item.isPaused() ? 'paused' : 'progressing';
        if (record.state === 'paused') record.speedBytesPerSec = 0;
        this.store.upsertDownload(record);
        this.emitUpdate();
      });

      item.once('done', (_e, state) => {
        this.activeDownloads.delete(id);
        record.receivedBytes = item.getReceivedBytes();
        record.totalBytes = item.getTotalBytes();
        record.speedBytesPerSec = 0;
        record.savePath = item.getSavePath() || record.savePath;
        record.completedAt = Date.now();
        record.state =
          state === 'completed' ? 'completed' : state === 'cancelled' ? 'cancelled' : 'interrupted';
        this.store.upsertDownload(record);
        this.emitUpdate();

        if (state === 'completed' && Notification.isSupported()) {
          try {
            new Notification({
              title: 'Download Complete',
              body: record.filename,
              silent: false,
            }).show();
          } catch {
            // Ignore notification errors
          }
        }
      });
    });
  }

  public list(): DownloadItem[] {
    return this.store.getDownloads();
  }

  public async openFile(id: string): Promise<void> {
    const item = this.store.getDownloads().find((d) => d.id === id);
    if (item && item.savePath) {
      await shell.openPath(item.savePath);
    }
  }

  public showInFolder(id: string): void {
    const item = this.store.getDownloads().find((d) => d.id === id);
    if (item && item.savePath) {
      shell.showItemInFolder(item.savePath);
    }
  }

  public pause(id: string): void {
    const active = this.activeDownloads.get(id);
    if (active && !active.isPaused()) {
      active.pause();
    }
  }

  public resume(id: string): void {
    const active = this.activeDownloads.get(id);
    if (active && active.canResume()) {
      active.resume();
    }
  }

  public cancel(id: string): void {
    const active = this.activeDownloads.get(id);
    if (active) {
      active.cancel();
    }
  }

  public remove(id: string): void {
    this.cancel(id);
    this.store.removeDownload(id);
    this.emitUpdate();
  }

  public getDownloadUrl(id: string): string | null {
    const found = this.store.getDownloads().find((d) => d.id === id);
    return found?.url ?? null;
  }

  public clearCompleted(): void {
    this.store.clearCompletedDownloads();
    this.emitUpdate();
  }

  private emitUpdate(): void {
    this.onUpdate(this.store.getDownloads());
  }
}
