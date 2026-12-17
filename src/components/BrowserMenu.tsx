import React, { useEffect, useState } from 'react';
import {
  AppWindow,
  Bookmark,
  ChevronRight,
  Code2,
  Download,
  ExternalLink,
  EyeOff,
  Globe,
  History,
  KeyRound,
  LogOut,
  Maximize,
  Minus,
  Palette,
  PanelLeft,
  PanelTop,
  Plus,
  Puzzle,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  BrowserSettings,
  ClosedWindowRecord,
  HistoryItem,
  INTERNAL_URLS,
  RecentlyClosedTab,
  UpdateStatus,
} from '../../shared/types';

interface BrowserMenuProps {
  settings: BrowserSettings;
  updateStatus: UpdateStatus | null;
  zoomFactor: number;
  onClose: () => void;
  onNewTab: () => void;
  onNewIncognitoTab: () => void;
  onOpenInternal: (url: string) => void;
  onNavigate: (url: string) => void;
  onToggleTabLayout: () => void;
  onToggleVerticalCollapsed: () => void;
  onToggleAutoExpand: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onToggleFullScreen: () => void;
  onOpenTransparencyStudio: () => void;
  onOpenFind: () => void;
  onOpenDevTools: () => void;
  onReopenClosedTab: (closedId?: string) => void;
  onRestorePreviousSession: () => void;
  onClearHistory: () => void;
  onExit: () => void;
}

export const BrowserMenu: React.FC<BrowserMenuProps> = ({
  settings,
  updateStatus,
  zoomFactor,
  onClose,
  onNewTab,
  onNewIncognitoTab,
  onOpenInternal,
  onNavigate,
  onToggleTabLayout,
  onToggleVerticalCollapsed,
  onToggleAutoExpand,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onToggleFullScreen,
  onOpenTransparencyStudio,
  onOpenFind,
  onOpenDevTools,
  onReopenClosedTab,
  onRestorePreviousSession,
  onClearHistory,
  onExit,
}) => {
  const [activeSubmenu, setActiveSubmenu] = useState<'none' | 'history' | 'recent' | 'tabs'>('none');
  const [recentHistory, setRecentHistory] = useState<HistoryItem[]>([]);
  const [recentlyClosed, setRecentlyClosed] = useState<RecentlyClosedTab[]>([]);
  const [closedWindows, setClosedWindows] = useState<ClosedWindowRecord[]>([]);
  const [hoveredWindowId, setHoveredWindowId] = useState<string | null>(null);

  useEffect(() => {
    window.chromeGlass.historyList().then((list) => {
      setRecentHistory(list.slice(0, 6));
    });
    window.chromeGlass.tabRecentlyClosedList().then((list) => {
      setRecentlyClosed(list.slice(0, 8));
    });
    window.chromeGlass.tabClosedWindowsList().then((list) => {
      setClosedWindows(list.slice(0, 8));
    });
  }, []);

  const hoveredWindow = closedWindows.find((w) => w.id === hoveredWindowId) ?? null;

  const run = (fn: () => void) => {
    onClose();
    fn();
  };

  return (
    <div className="cg-overlay-backdrop" onClick={onClose}>
      <div className="chrome-menu-anchor" onClick={(e) => e.stopPropagation()}>
        {/* Nested Restore Window Flyout (when hovering "N tabs >" in History -> Recent tabs) */}
        {activeSubmenu === 'history' && hoveredWindow && (
          <div className="chrome-submenu chrome-nested-submenu glass-panel">
            <button
              type="button"
              className="cg-menu-item"
              onClick={() =>
                run(() => {
                  window.chromeGlass.tabRestoreClosedWindow(hoveredWindow.id);
                })
              }
            >
              <span className="cg-menu-icon">
                <ExternalLink size={13} style={{ color: 'var(--cg-accent)' }} />
              </span>
              <span className="cg-menu-label" style={{ fontWeight: 500 }}>
                Restore window
              </span>
            </button>
            <div className="cg-menu-sep" />
            {hoveredWindow.tabs.map((t, idx) => (
              <button
                key={`${hoveredWindow.id}-${idx}`}
                type="button"
                className="cg-menu-item"
                title={t.url}
                onClick={() => run(() => onNavigate(t.url))}
              >
                <span className="cg-menu-icon">
                  {t.favicon ? (
                    <img
                      src={t.favicon}
                      alt=""
                      width={13}
                      height={13}
                      style={{ borderRadius: 2 }}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <Globe size={12} />
                  )}
                </span>
                <span
                  className="cg-menu-label"
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {t.title || t.url}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Flyout Submenu (Left of Main Menu, Chrome Style) */}
        {activeSubmenu === 'history' && (
          <div className="chrome-submenu glass-panel">
            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setHoveredWindowId(null)}
              onClick={() => run(() => onOpenInternal(INTERNAL_URLS.HISTORY))}
            >
              <span className="cg-menu-icon">
                <History size={13} />
              </span>
              <span className="cg-menu-label">Open history page</span>
              <span className="cg-menu-shortcut">Ctrl+H</span>
            </button>
            <div className="cg-menu-sep" />
            <div className="chrome-menu-section-title" style={{ padding: '4px 10px' }}>
              Recent tabs
            </div>

            {recentlyClosed.slice(0, 5).map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className="cg-menu-item"
                title={item.url}
                onMouseEnter={() => setHoveredWindowId(null)}
                onClick={() => run(() => onReopenClosedTab(item.id))}
              >
                <span className="cg-menu-icon">
                  {item.favicon ? (
                    <img
                      src={item.favicon}
                      alt=""
                      width={13}
                      height={13}
                      style={{ borderRadius: 2 }}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <Globe size={12} />
                  )}
                </span>
                <span
                  className="cg-menu-label"
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {item.title || item.url}
                </span>
                {idx === 0 && <span className="cg-menu-shortcut">Ctrl+Shift+T</span>}
              </button>
            ))}

            {closedWindows.map((win) => (
              <button
                key={win.id}
                type="button"
                className={`cg-menu-item ${hoveredWindowId === win.id ? 'active' : ''}`}
                onMouseEnter={() => setHoveredWindowId(win.id)}
                onClick={() =>
                  run(() => {
                    window.chromeGlass.tabRestoreClosedWindow(win.id);
                  })
                }
              >
                <span className="cg-menu-icon">
                  <AppWindow size={13} />
                </span>
                <span className="cg-menu-label">
                  {win.tabs.length} {win.tabs.length === 1 ? 'tab' : 'tabs'}
                </span>
                <ChevronRight size={13} style={{ opacity: 0.65 }} />
              </button>
            ))}

            {recentlyClosed.length === 0 && closedWindows.length === 0 && recentHistory.length > 0 && (
              recentHistory.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="cg-menu-item"
                  title={item.url}
                  onMouseEnter={() => setHoveredWindowId(null)}
                  onClick={() => run(() => onNavigate(item.url))}
                >
                  <span className="cg-menu-icon">
                    {item.favicon ? (
                      <img
                        src={item.favicon}
                        alt=""
                        width={13}
                        height={13}
                        style={{ borderRadius: 2 }}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <History size={12} />
                    )}
                  </span>
                  <span
                    className="cg-menu-label"
                    style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {item.title || item.url}
                  </span>
                </button>
              ))
            )}

            {recentlyClosed.length === 0 && closedWindows.length === 0 && recentHistory.length === 0 && (
              <div style={{ padding: '8px 12px', fontSize: 12, color: 'var(--cg-text-muted)' }}>
                No recent tabs or windows yet
              </div>
            )}
          </div>
        )}

        {activeSubmenu === 'recent' && (
          <div className="chrome-submenu glass-panel">
            <button
              type="button"
              className="cg-menu-item"
              onClick={() => run(() => onReopenClosedTab())}
            >
              <span className="cg-menu-icon">
                <RotateCcw size={13} />
              </span>
              <span className="cg-menu-label">Reopen last closed tab</span>
              <span className="cg-menu-shortcut">Ctrl+Shift+T</span>
            </button>
            <button
              type="button"
              className="cg-menu-item"
              onClick={() => run(onRestorePreviousSession)}
            >
              <span className="cg-menu-icon">
                <History size={13} />
              </span>
              <span className="cg-menu-label">Restore previous session</span>
            </button>
            <div className="cg-menu-sep" />
            <div className="chrome-menu-section-title" style={{ padding: '4px 10px' }}>
              Recently closed tabs
            </div>
            {recentlyClosed.length === 0 ? (
              <div style={{ padding: '8px 12px', fontSize: 12, color: 'var(--cg-text-muted)' }}>
                No recently closed tabs
              </div>
            ) : (
              recentlyClosed.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="cg-menu-item"
                  title={item.url}
                  onClick={() => run(() => onReopenClosedTab(item.id))}
                >
                  <span className="cg-menu-icon">
                    {item.favicon ? (
                      <img
                        src={item.favicon}
                        alt=""
                        width={13}
                        height={13}
                        style={{ borderRadius: 2 }}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <RotateCcw size={12} />
                    )}
                  </span>
                  <span
                    className="cg-menu-label"
                    style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {item.title || item.url}
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {activeSubmenu === 'tabs' && (
          <div className="chrome-submenu glass-panel">
            <div className="chrome-menu-section-title" style={{ padding: '4px 10px' }}>
              Tab strip settings
            </div>
            <button type="button" className="cg-menu-item" onClick={() => run(onToggleTabLayout)}>
              <span className="cg-menu-icon">
                {settings.tabLayout === 'vertical' ? <PanelTop size={13} /> : <PanelLeft size={13} />}
              </span>
              <span className="cg-menu-label">
                {settings.tabLayout === 'vertical'
                  ? 'Show tabs horizontally'
                  : 'Show tabs vertically'}
              </span>
              <span className="cg-menu-shortcut">Ctrl+Shift+V</span>
            </button>
            {settings.tabLayout === 'vertical' && (
              <>
                <button
                  type="button"
                  className="cg-menu-item"
                  onClick={() => run(onToggleVerticalCollapsed)}
                >
                  <span className="cg-menu-icon" />
                  <span className="cg-menu-label">
                    {settings.verticalTabsCollapsed ? 'Expand tabs' : 'Collapse tabs'}
                  </span>
                  <span className="cg-menu-shortcut">Ctrl+Shift+L</span>
                </button>
                <button
                  type="button"
                  className="cg-menu-item"
                  onClick={() => run(onToggleAutoExpand)}
                >
                  <span className="cg-menu-icon" />
                  <span className="cg-menu-label">
                    {settings.verticalTabsAutoExpand
                      ? 'Turn off auto-expanding tabs'
                      : 'Turn on auto-expanding tabs'}
                  </span>
                </button>
              </>
            )}
          </div>
        )}

        {/* Main Chrome-Style App Menu */}
        <div className="chrome-app-menu glass-panel">
          {/* Update Available Banner inside Menu */}
          {updateStatus && (updateStatus.phase === 'available' || updateStatus.phase === 'downloaded') && (
            <button
              type="button"
              className="cg-btn primary"
              style={{ justifyContent: 'center', width: '100%' }}
              onClick={() =>
                run(() => {
                  if (updateStatus.phase === 'downloaded') {
                    window.chromeGlass.updaterInstall();
                  } else {
                    window.chromeGlass.updaterDownload();
                    onOpenInternal(INTERNAL_URLS.SETTINGS);
                  }
                })
              }
            >
              <Download size={13} />
              {updateStatus.phase === 'downloaded'
                ? `Restart to install v${updateStatus.latestVersion}`
                : `Update available: v${updateStatus.latestVersion}`}
            </button>
          )}

          {/* Top 3 Quick Action Tiles */}
          <div className="chrome-menu-tiles">
            <button type="button" className="chrome-menu-tile" onClick={() => run(onNewTab)}>
              <Plus size={16} />
              <span>New tab</span>
            </button>
            <button
              type="button"
              className="chrome-menu-tile"
              onClick={() => run(onToggleTabLayout)}
            >
              {settings.tabLayout === 'vertical' ? <PanelTop size={16} /> : <PanelLeft size={16} />}
              <span>{settings.tabLayout === 'vertical' ? 'Top tabs' : 'Vertical'}</span>
            </button>
            <button
              type="button"
              className="chrome-menu-tile"
              onClick={() => run(onNewIncognitoTab)}
            >
              <EyeOff size={16} />
              <span>Incognito</span>
            </button>
          </div>

          <div className="chrome-menu-section-title">Your Chrome Glass</div>

          <div className="chrome-menu-card">
            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() => run(() => onOpenInternal(INTERNAL_URLS.PASSWORDS))}
            >
              <span className="cg-menu-icon">
                <KeyRound size={14} />
              </span>
              <span className="cg-menu-label">Passwords and autofill</span>
              <ChevronRight size={13} style={{ opacity: 0.6 }} />
            </button>

            <button
              type="button"
              className={`cg-menu-item ${activeSubmenu === 'history' ? 'active' : ''}`}
              onMouseEnter={() => setActiveSubmenu('history')}
              onClick={() => run(() => onOpenInternal(INTERNAL_URLS.HISTORY))}
            >
              <span className="cg-menu-icon">
                <History size={14} />
              </span>
              <span className="cg-menu-label">History</span>
              <span className="cg-menu-shortcut">Ctrl+H</span>
            </button>

            <button
              type="button"
              className={`cg-menu-item ${activeSubmenu === 'recent' ? 'active' : ''}`}
              onMouseEnter={() => setActiveSubmenu('recent')}
              onClick={() => run(() => onReopenClosedTab())}
            >
              <span className="cg-menu-icon">
                <RotateCcw size={14} />
              </span>
              <span className="cg-menu-label">Recently closed</span>
              <ChevronRight size={13} style={{ opacity: 0.6 }} />
            </button>

            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() => run(onRestorePreviousSession)}
            >
              <span className="cg-menu-icon">
                <History size={14} />
              </span>
              <span className="cg-menu-label">Restore previous session</span>
            </button>

            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() => run(() => onOpenInternal(INTERNAL_URLS.DOWNLOADS))}
            >
              <span className="cg-menu-icon">
                <Download size={14} />
              </span>
              <span className="cg-menu-label">Downloads</span>
              <span className="cg-menu-shortcut">Ctrl+J</span>
            </button>

            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() => run(() => onOpenInternal(INTERNAL_URLS.BOOKMARKS))}
            >
              <span className="cg-menu-icon">
                <Bookmark size={14} />
              </span>
              <span className="cg-menu-label">Bookmarks and lists</span>
              <ChevronRight size={13} style={{ opacity: 0.6 }} />
            </button>

            <button
              type="button"
              className={`cg-menu-item ${activeSubmenu === 'tabs' ? 'active' : ''}`}
              onMouseEnter={() => setActiveSubmenu('tabs')}
              onClick={() => setActiveSubmenu((prev) => (prev === 'tabs' ? 'none' : 'tabs'))}
            >
              <span className="cg-menu-icon">
                <PanelLeft size={14} />
              </span>
              <span className="cg-menu-label">Tab strip & vertical tabs</span>
              <ChevronRight size={13} style={{ opacity: 0.6 }} />
            </button>

            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() => run(() => onOpenInternal(INTERNAL_URLS.EXTENSIONS))}
            >
              <span className="cg-menu-icon">
                <Puzzle size={14} />
              </span>
              <span className="cg-menu-label">Extensions</span>
              <ChevronRight size={13} style={{ opacity: 0.6 }} />
            </button>

            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() => run(onClearHistory)}
            >
              <span className="cg-menu-icon">
                <Trash2 size={14} />
              </span>
              <span className="cg-menu-label">Delete browsing data</span>
            </button>
          </div>

          <div className="chrome-menu-section-title">Tools and actions</div>

          {/* Zoom Bar */}
          <div className="chrome-menu-card">
            <div className="chrome-zoom-row">
              <span style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Search size={13} />
                Zoom
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button type="button" className="icon-btn" style={{ width: 26, height: 26 }} onClick={onZoomOut} title="Zoom out">
                  <Minus size={13} />
                </button>
                <button
                  type="button"
                  className="zoom-pill"
                  onClick={onResetZoom}
                  title="Reset zoom to 100%"
                >
                  {Math.round(zoomFactor * 100)}%
                </button>
                <button type="button" className="icon-btn" style={{ width: 26, height: 26 }} onClick={onZoomIn} title="Zoom in">
                  <Plus size={13} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 26, height: 26 }}
                  onClick={() => run(onToggleFullScreen)}
                  title="Fullscreen (F11)"
                >
                  <Maximize size={13} />
                </button>
              </div>
            </div>
          </div>

          <div className="chrome-menu-card">
            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() => run(onOpenTransparencyStudio)}
            >
              <span className="cg-menu-icon">
                <Sliders size={14} />
              </span>
              <span className="cg-menu-label">Transparency Studio</span>
            </button>

            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() => run(() => onOpenInternal(INTERNAL_URLS.NEWTAB))}
            >
              <span className="cg-menu-icon">
                <Palette size={14} />
              </span>
              <span className="cg-menu-label">Customize Homepage</span>
            </button>

            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() => run(onOpenFind)}
            >
              <span className="cg-menu-icon">
                <Search size={14} />
              </span>
              <span className="cg-menu-label">Find in page</span>
              <span className="cg-menu-shortcut">Ctrl+F</span>
            </button>

            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() => run(onOpenDevTools)}
            >
              <span className="cg-menu-icon">
                <Code2 size={14} />
              </span>
              <span className="cg-menu-label">Developer tools</span>
              <span className="cg-menu-shortcut">F12</span>
            </button>

            <button
              type="button"
              className="cg-menu-item"
              onMouseEnter={() => setActiveSubmenu('none')}
              onClick={() =>
                run(() => {
                  window.chromeGlass.updaterCheck();
                  onOpenInternal(INTERNAL_URLS.SETTINGS);
                })
              }
            >
              <span className="cg-menu-icon">
                <Download size={14} />
              </span>
              <span className="cg-menu-label">Check for updates</span>
            </button>
          </div>

          {/* Footer: Exit & Settings */}
          <div className="chrome-menu-footer">
            <button type="button" className="cg-menu-item" style={{ flex: 1 }} onClick={() => run(onExit)}>
              <span className="cg-menu-icon">
                <LogOut size={13} />
              </span>
              <span className="cg-menu-label">Exit</span>
            </button>
            <button
              type="button"
              className="cg-menu-item"
              style={{ flex: 1 }}
              onClick={() => run(() => onOpenInternal(INTERNAL_URLS.SETTINGS))}
            >
              <span className="cg-menu-icon">
                <Settings size={13} />
              </span>
              <span className="cg-menu-label">Settings</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
