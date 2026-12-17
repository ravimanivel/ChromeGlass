import React, { useState } from 'react';
import { ExternalLink, FolderOpen, Puzzle, Shield, Trash2 } from 'lucide-react';
import { InstalledExtension } from '../../shared/types';

interface ExtensionsPageProps {
  extensions: InstalledExtension[];
  onRefreshExtensions: (list: InstalledExtension[]) => void;
  onNavigate: (url: string) => void;
}

export const ExtensionsPage: React.FC<ExtensionsPageProps> = ({
  extensions,
  onRefreshExtensions,
  onNavigate,
}) => {
  const [error, setError] = useState<string | null>(null);

  const handleLoadUnpacked = async () => {
    setError(null);
    const res = await window.chromeGlass.extensionsLoadUnpacked();
    if (!res.ok && res.error) {
      setError(res.error);
      return;
    }
    const list = await window.chromeGlass.extensionsList();
    onRefreshExtensions(list);
  };

  return (
    <div className="internal-page">
      <div className="internal-container">
        <div className="page-header">
          <div>
            <h1 className="page-title glass-text" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Puzzle size={22} style={{ color: 'var(--cg-accent)' }} />
              Extensions
            </h1>
            <p className="page-subtitle">
              Load and manage Manifest V3 Chromium extensions for the active profile
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="cg-btn"
              onClick={() => onNavigate('https://chromewebstore.google.com')}
            >
              <ExternalLink size={13} />
              Chrome Web Store
            </button>
            <button type="button" className="cg-btn primary" onClick={handleLoadUnpacked}>
              <FolderOpen size={13} />
              Load Unpacked Extension
            </button>
          </div>
        </div>

        {error && (
          <div className="section-block glass-panel" style={{ borderColor: 'rgba(248,113,113,0.5)', color: '#fca5a5', fontSize: 13 }}>
            {error}
          </div>
        )}

        <div className="section-block glass-panel">
          <div style={{ fontSize: 12.5, color: 'var(--cg-text-secondary)', lineHeight: 1.5 }}>
            <strong>Electron Chromium Extension Engine:</strong> Chrome Glass uses Electron 35&apos;s native{' '}
            <code>session.extensions.loadExtension</code> API. You can load any unpacked Manifest V3 (or V2)
            extension directory containing a <code>manifest.json</code>. Direct one-click CRX installation from
            Chrome Web Store is restricted by Google to official Chrome builds; to use a store extension, extract
            its folder or point to an unpacked extension directory.
          </div>
        </div>

        <div className="section-block glass-panel">
          {extensions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 28, color: 'var(--cg-text-muted)', fontSize: 13 }}>
              No extensions loaded for this profile yet. Click <strong>Load Unpacked Extension</strong> to add one.
            </div>
          ) : (
            extensions.map((ext) => (
              <div key={ext.id} className="list-row" style={{ alignItems: 'flex-start', padding: '12px 14px' }}>
                <div className="list-row-main" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                  <div className="shortcut-icon" style={{ flexShrink: 0 }}>
                    {ext.iconDataUrl ? (
                      <img src={ext.iconDataUrl} alt="" width={20} height={20} style={{ borderRadius: 4 }} />
                    ) : (
                      <Puzzle size={16} style={{ color: 'var(--cg-accent)' }} />
                    )}
                  </div>
                  <div className="list-row-text">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="list-row-title">{ext.name}</span>
                      <span className="badge">v{ext.version}</span>
                      <span className="badge">MV{ext.manifestVersion}</span>
                    </div>
                    {ext.description && <span className="list-row-url">{ext.description}</span>}
                    <span className="list-row-url" style={{ opacity: 0.75 }}>
                      Path: {ext.path}
                    </span>
                    {ext.permissions.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                        <Shield size={11} style={{ color: 'var(--cg-text-muted)' }} />
                        {ext.permissions.slice(0, 6).map((perm) => (
                          <span key={perm} className="badge" style={{ fontSize: 10 }}>
                            {perm}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  {ext.popupUrl && ext.enabled && (
                    <button
                      type="button"
                      className="cg-btn"
                      onClick={() => onNavigate(ext.popupUrl!)}
                    >
                      Open Popup
                    </button>
                  )}
                  <button
                    type="button"
                    className={`toggle-switch ${ext.enabled ? 'on' : ''}`}
                    title={ext.enabled ? 'Disable extension' : 'Enable extension'}
                    onClick={async () => {
                      const list = await window.chromeGlass.extensionsToggle(ext.id, !ext.enabled);
                      onRefreshExtensions(list);
                    }}
                  >
                    <span className="toggle-knob" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Remove extension"
                    onClick={async () => {
                      const list = await window.chromeGlass.extensionsRemove(ext.id);
                      onRefreshExtensions(list);
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
