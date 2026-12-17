import React from 'react';
import {
  Download,
  FileText,
  FolderOpen,
  Pause,
  Play,
  RotateCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { DownloadItem } from '../../shared/types';

interface DownloadsProps {
  downloads: DownloadItem[];
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export const Downloads: React.FC<DownloadsProps> = ({ downloads }) => {
  return (
    <div className="internal-page">
      <div className="internal-container">
        <div className="page-header">
          <div>
            <h1 className="page-title glass-text">Downloads</h1>
            <p className="page-subtitle">Manage active and completed downloads with pause, resume, and retry</p>
          </div>
          <button
            type="button"
            className="cg-btn"
            onClick={() => window.chromeGlass.downloadsClearCompleted()}
          >
            <Trash2 size={13} />
            Clear Completed
          </button>
        </div>

        <div className="section-block glass-panel">
          {downloads.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 28, color: 'var(--cg-text-muted)', fontSize: 13 }}>
              No downloads yet.
            </div>
          ) : (
            downloads.map((dl) => {
              const pct =
                dl.totalBytes > 0 ? Math.min(100, Math.round((dl.receivedBytes / dl.totalBytes) * 100)) : 0;
              return (
                <div key={dl.id} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <div className="list-row-main" style={{ cursor: 'default' }}>
                      {dl.state === 'progressing' ? (
                        <Download size={15} style={{ color: 'var(--cg-accent)', flexShrink: 0 }} />
                      ) : (
                        <FileText size={15} style={{ color: 'var(--cg-text-secondary)', flexShrink: 0 }} />
                      )}
                      <div className="list-row-text">
                        <span className="list-row-title">{dl.filename}</span>
                        <span className="list-row-url">
                          {formatBytes(dl.receivedBytes)}
                          {dl.totalBytes > 0 ? ` / ${formatBytes(dl.totalBytes)} (${pct}%)` : ''}
                          {dl.speedBytesPerSec && dl.state === 'progressing'
                            ? ` • ${formatBytes(dl.speedBytesPerSec)}/s`
                            : ''}{' '}
                          • {dl.state}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      {dl.state === 'progressing' && (
                        <button
                          type="button"
                          className="cg-btn"
                          onClick={() => window.chromeGlass.downloadsPause(dl.id)}
                        >
                          <Pause size={12} />
                          Pause
                        </button>
                      )}
                      {dl.state === 'paused' && (
                        <button
                          type="button"
                          className="cg-btn primary"
                          onClick={() => window.chromeGlass.downloadsResume(dl.id)}
                        >
                          <Play size={12} />
                          Resume
                        </button>
                      )}
                      {(dl.state === 'progressing' || dl.state === 'paused') && (
                        <button
                          type="button"
                          className="cg-btn danger"
                          onClick={() => window.chromeGlass.downloadsCancel(dl.id)}
                        >
                          <XCircle size={13} />
                          Cancel
                        </button>
                      )}
                      {(dl.state === 'cancelled' || dl.state === 'interrupted') && (
                        <button
                          type="button"
                          className="cg-btn primary"
                          onClick={() => window.chromeGlass.downloadsRetry(dl.id)}
                        >
                          <RotateCw size={12} />
                          Retry
                        </button>
                      )}
                      {dl.state === 'completed' && (
                        <>
                          <button
                            type="button"
                            className="cg-btn"
                            onClick={() => window.chromeGlass.downloadsOpenFile(dl.id)}
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            className="cg-btn"
                            onClick={() => window.chromeGlass.downloadsShowInFolder(dl.id)}
                          >
                            <FolderOpen size={13} />
                            Folder
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        title="Remove from list"
                        onClick={() => window.chromeGlass.downloadsRemove(dl.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {(dl.state === 'progressing' || dl.state === 'paused') && dl.totalBytes > 0 && (
                    <div className="dl-progress-track">
                      <div className="dl-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
