import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Edit3, Folder, Plus, Search, Star, Trash2, Upload, Check, X } from 'lucide-react';
import { BookmarkItem, DetectedBrowserSource } from '../../shared/types';

interface BookmarksProps {
  bookmarks: BookmarkItem[];
  onNavigate: (url: string) => void;
  onRefreshBookmarks: () => void;
}

export const Bookmarks: React.FC<BookmarksProps> = ({
  bookmarks,
  onNavigate,
  onRefreshBookmarks,
}) => {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [folder, setFolder] = useState('Bookmarks Bar');
  const [search, setSearch] = useState('');
  const [activeFolder, setActiveFolder] = useState<string>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editFolder, setEditFolder] = useState('');
  const [detectedBrowsers, setDetectedBrowsers] = useState<DetectedBrowserSource[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    window.chromeGlass.importDetectBrowsers().then(setDetectedBrowsers).catch(() => {});
  }, []);

  const folders = useMemo(() => {
    const set = new Set<string>(['Bookmarks Bar']);
    bookmarks.forEach((b) => set.add(b.folder || 'Bookmarks Bar'));
    return Array.from(set);
  }, [bookmarks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookmarks.filter((bm) => {
      if (activeFolder !== 'ALL' && (bm.folder || 'Bookmarks Bar') !== activeFolder) return false;
      if (!q) return true;
      return (
        bm.title.toLowerCase().includes(q) ||
        bm.url.toLowerCase().includes(q) ||
        (bm.folder || '').toLowerCase().includes(q)
      );
    });
  }, [bookmarks, search, activeFolder]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    const normalized = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    await window.chromeGlass.bookmarksAdd({
      url: normalized,
      title: title.trim() || normalized,
      folder: folder.trim() || 'Bookmarks Bar',
    });
    setTitle('');
    setUrl('');
    onRefreshBookmarks();
  };

  const handleExportHtml = async () => {
    const html = await window.chromeGlass.bookmarksExportHtml();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = 'chrome-glass-bookmarks.html';
    a.click();
    URL.revokeObjectURL(dlUrl);
    setStatus('Exported bookmarks to chrome-glass-bookmarks.html');
  };

  const handleImportHtml = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const res = await window.chromeGlass.bookmarksImportHtml(reader.result);
        onRefreshBookmarks();
        setStatus(`Imported ${res.imported} bookmark(s) from HTML`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="internal-page">
      <div className="internal-container">
        <div className="page-header">
          <div>
            <h1 className="page-title glass-text">Bookmark Manager</h1>
            <p className="page-subtitle">Organize folders, search, and import/export Chrome HTML bookmarks</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="cg-btn" onClick={() => importRef.current?.click()}>
              <Upload size={13} />
              Import HTML
            </button>
            <button type="button" className="cg-btn" onClick={handleExportHtml}>
              <Download size={13} />
              Export HTML
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".html,.htm,text/html"
              style={{ display: 'none' }}
              onChange={handleImportHtml}
            />
          </div>
        </div>

        {status && <div className="pwm-toast glass-panel">{status}</div>}

        {/* One-Click Auto-Import from Chrome / Edge / Brave */}
        {detectedBrowsers.length > 0 && (
          <div className="section-block glass-panel" style={{ gap: 10 }}>
            <span className="section-heading">Auto-Detected Browsers (1-Click Import)</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {detectedBrowsers.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  className="cg-btn primary"
                  onClick={async () => {
                    const res = await window.chromeGlass.importFromBrowser(src.id);
                    onRefreshBookmarks();
                    setStatus(`Imported ${res.imported} bookmarks from ${res.browserName}`);
                  }}
                >
                  <Download size={13} />
                  Import from {src.browserName} ({src.profileName} • {src.bookmarkCount})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Add Bookmark Form */}
        <form
          onSubmit={handleAdd}
          className="section-block glass-panel"
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}
        >
          <input
            type="text"
            className="cg-input"
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={{ flex: '1 1 160px' }}
          />
          <input
            type="text"
            className="cg-input"
            placeholder="https://example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            style={{ flex: '2 1 220px' }}
          />
          <input
            type="text"
            className="cg-input"
            placeholder="Folder (e.g. Work / Dev)"
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            style={{ flex: '1 1 140px' }}
          />
          <button type="submit" className="cg-btn primary" style={{ flexShrink: 0 }}>
            <Plus size={14} />
            Add
          </button>
        </form>

        {/* Folder Filter & Search */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className={`cg-btn ${activeFolder === 'ALL' ? 'primary' : ''}`}
            onClick={() => setActiveFolder('ALL')}
          >
            All ({bookmarks.length})
          </button>
          {folders.map((f) => (
            <button
              key={f}
              type="button"
              className={`cg-btn ${activeFolder === f ? 'primary' : ''}`}
              onClick={() => setActiveFolder(f)}
            >
              <Folder size={12} />
              {f}
            </button>
          ))}
          <div style={{ flex: 1, minWidth: 180, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Search size={14} style={{ color: 'var(--cg-text-muted)' }} />
            <input
              type="text"
              className="cg-input"
              placeholder="Search bookmarks…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="section-block glass-panel">
          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 28, color: 'var(--cg-text-muted)', fontSize: 13 }}>
              No bookmarks found.
            </div>
          ) : (
            filtered.map((bm) => (
              <div key={bm.id} className="list-row">
                {editingId === bm.id ? (
                  <div style={{ display: 'flex', gap: 6, flex: 1, flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      className="cg-input"
                      style={{ flex: '1 1 140px' }}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                    />
                    <input
                      type="text"
                      className="cg-input"
                      style={{ flex: '2 1 200px' }}
                      value={editUrl}
                      onChange={(e) => setEditUrl(e.target.value)}
                    />
                    <input
                      type="text"
                      className="cg-input"
                      style={{ flex: '1 1 120px' }}
                      value={editFolder}
                      onChange={(e) => setEditFolder(e.target.value)}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      title="Save"
                      onClick={async () => {
                        await window.chromeGlass.bookmarksUpdate(bm.id, {
                          title: editTitle,
                          url: editUrl,
                          folder: editFolder,
                        });
                        setEditingId(null);
                        onRefreshBookmarks();
                      }}
                    >
                      <Check size={14} />
                    </button>
                    <button type="button" className="icon-btn" onClick={() => setEditingId(null)}>
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="list-row-main" onClick={() => onNavigate(bm.url)}>
                      {bm.favicon ? (
                        <img
                          src={bm.favicon}
                          alt=""
                          width={15}
                          height={15}
                          style={{ borderRadius: 3, flexShrink: 0 }}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <Star size={14} style={{ color: 'var(--cg-accent)', flexShrink: 0 }} />
                      )}
                      <div className="list-row-text">
                        <span className="list-row-title">{bm.title}</span>
                        <span className="list-row-url">{bm.url}</span>
                      </div>
                    </div>
                    <span className="badge">{bm.folder || 'Bookmarks Bar'}</span>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Edit bookmark"
                      onClick={() => {
                        setEditingId(bm.id);
                        setEditTitle(bm.title);
                        setEditUrl(bm.url);
                        setEditFolder(bm.folder || 'Bookmarks Bar');
                      }}
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Delete bookmark"
                      onClick={async () => {
                        await window.chromeGlass.bookmarksRemove(bm.id);
                        onRefreshBookmarks();
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
