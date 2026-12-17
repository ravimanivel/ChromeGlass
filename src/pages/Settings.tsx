import React, { useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  Cpu,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  Info,
  KeyRound,
  Palette,
  Play,
  RotateCcw,
  Search,
  Shield,
  Sliders,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import {
  BrowserProfile,
  BrowserSettings,
  ClearDataTimeRange,
  DetectedBrowserSource,
  INTERNAL_URLS,
  PermissionRecord,
  SEARCH_ENGINES,
  SearchEngineId,
  StartupPageMode,
  TabLayout,
  ThemeMode,
  TransparencyDiagnostics,
  TransparencyMode,
  TransparencySettings,
  UpdateStatus,
} from '../../shared/types';

interface SettingsPageProps {
  settings: BrowserSettings;
  diagnostics: TransparencyDiagnostics | null;
  updateStatus: UpdateStatus | null;
  profiles: BrowserProfile[];
  activeProfileId: string;
  transparencyQuantity: number;
  onChangeTransparencyQuantity: (quantity: number) => void;
  onUpdateSettings: (partial: Partial<BrowserSettings>) => void;
  onUpdateTransparency: (partial: Partial<TransparencySettings>) => void;
  onSwitchMode: (mode: TransparencyMode) => void;
  onOpenTransparencyStudio: () => void;
  onNavigate: (url: string) => void;
  onSwitchProfile: (profileId: string) => void;
}

type SettingsSectionId =
  | 'you'
  | 'autofill'
  | 'privacy'
  | 'appearance'
  | 'search'
  | 'default-browser'
  | 'startup'
  | 'languages'
  | 'downloads'
  | 'accessibility'
  | 'system'
  | 'reset'
  | 'about';

const SECTIONS: Array<{ id: SettingsSectionId; label: string; icon: React.ReactNode }> = [
  { id: 'you', label: 'You and Google', icon: <User size={14} /> },
  { id: 'autofill', label: 'Autofill and passwords', icon: <KeyRound size={14} /> },
  { id: 'privacy', label: 'Privacy and security', icon: <Shield size={14} /> },
  { id: 'appearance', label: 'Appearance & Glass', icon: <Palette size={14} /> },
  { id: 'search', label: 'Search engine', icon: <Search size={14} /> },
  { id: 'default-browser', label: 'Default browser', icon: <Globe size={14} /> },
  { id: 'startup', label: 'On startup', icon: <Play size={14} /> },
  { id: 'languages', label: 'Languages', icon: <Globe size={14} /> },
  { id: 'downloads', label: 'Downloads', icon: <Download size={14} /> },
  { id: 'accessibility', label: 'Accessibility', icon: <Accessibility size={14} /> },
  { id: 'system', label: 'System', icon: <Cpu size={14} /> },
  { id: 'reset', label: 'Reset & Backup', icon: <RotateCcw size={14} /> },
  { id: 'about', label: 'About Chrome Glass', icon: <Info size={14} /> },
];

const ACCENT_SWATCHES = ['#60a5fa', '#a78bfa', '#34d399', '#f472b6', '#fbbf24', '#38bdf8'];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  diagnostics,
  updateStatus,
  profiles,
  activeProfileId,
  transparencyQuantity,
  onChangeTransparencyQuantity,
  onUpdateSettings,
  onUpdateTransparency,
  onSwitchMode,
  onOpenTransparencyStudio,
  onNavigate,
  onSwitchProfile,
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('appearance');
  const [permissions, setPermissions] = useState<PermissionRecord[]>([]);
  const [clearRange, setClearRange] = useState<ClearDataTimeRange>('all');
  const [clearHistory, setClearHistory] = useState(true);
  const [clearCookies, setClearCookies] = useState(false);
  const [clearCache, setClearCache] = useState(true);
  const [clearDownloads, setClearDownloads] = useState(false);
  const [detectedBrowsers, setDetectedBrowsers] = useState<DetectedBrowserSource[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const importBackupRef = useRef<HTMLInputElement | null>(null);

  const loadPermissions = async () => {
    const list = await window.chromeGlass.permissionsList();
    setPermissions(list);
  };

  const loadDetectedBrowsers = async () => {
    const list = await window.chromeGlass.importDetectBrowsers();
    setDetectedBrowsers(list);
  };

  useEffect(() => {
    loadPermissions();
    loadDetectedBrowsers();
  }, []);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg((prev) => (prev === msg ? null : prev)), 3000);
  };

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0];

  const handleExportBackup = async () => {
    const json = await window.chromeGlass.systemExportBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chrome-glass-backup-${activeProfile?.id || 'default'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Profile backup exported');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const res = await window.chromeGlass.systemImportBackup(reader.result);
        flash(res.ok ? 'Profile backup restored' : `Import failed: ${res.error}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="internal-page settings-layout-page">
      <div className="settings-shell">
        {/* 13-Section Chrome Settings Sidebar */}
        <aside className="settings-sidebar glass-panel">
          <div style={{ padding: '4px 10px 8px', fontSize: 15, fontWeight: 600 }} className="glass-text">
            Settings
          </div>
          {SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className={`settings-nav-btn ${activeSection === sec.id ? 'active' : ''}`}
              onClick={() => setActiveSection(sec.id)}
            >
              {sec.icon}
              <span>{sec.label}</span>
            </button>
          ))}
        </aside>

        {/* Active Section Content */}
        <div className="settings-content">
          {statusMsg && <div className="pwm-toast glass-panel">{statusMsg}</div>}

          {/* 1. You and Google */}
          {activeSection === 'you' && (
            <section className="section-block glass-panel">
              <h2 className="section-heading">You and Google</h2>
              {activeProfile && (
                <div className="control-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      className="profile-avatar-circle"
                      style={{ width: 38, height: 38, fontSize: 15, background: activeProfile.color }}
                    >
                      {activeProfile.avatar}
                    </div>
                    <div className="control-label">
                      <span style={{ fontWeight: 600 }}>{activeProfile.name}</span>
                      <span className="control-desc">
                        Isolated persistent Chromium profile (cookies, sessions, history, bookmarks, passwords)
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="cg-btn primary"
                    onClick={() => onNavigate('https://accounts.google.com')}
                  >
                    <ExternalLink size={13} />
                    Google Account
                  </button>
                </div>
              )}

              {profiles.length > 1 && (
                <div className="control-row">
                  <div className="control-label">
                    <span>Switch Active Profile</span>
                  </div>
                  <select
                    className="cg-select"
                    value={activeProfileId}
                    onChange={(e) => onSwitchProfile(e.target.value)}
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="diag-item" style={{ gap: 6, padding: 12 }}>
                <span className="diag-key">Google Services & Chrome Sync Notice</span>
                <span style={{ fontSize: 12.5, color: 'var(--cg-text-secondary)', lineHeight: 1.5 }}>
                  Chrome Glass supports standard Google OAuth login, persistent sessions, and multiple Google accounts
                  across Gmail, Drive, Docs, Sheets, Meet, Calendar, Photos, YouTube, and Maps. Official Google Chrome
                  Sync and proprietary Safe Browsing APIs are restricted by Google to official Chrome builds and are not
                  faked here — use Browser Import, Profile Backup/Restore, and CSV/HTML export instead.
                </span>
              </div>

              {/* Automatic Import from Chrome / Edge / Brave / Vivaldi / Opera */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="section-heading">Import Bookmarks from Installed Browsers</span>
                  <button type="button" className="cg-btn" onClick={loadDetectedBrowsers}>
                    Scan Browsers
                  </button>
                </div>
                {detectedBrowsers.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--cg-text-muted)' }}>
                    No local Chrome, Edge, Brave, Vivaldi, or Opera bookmark profiles detected. You can also import Chrome HTML bookmarks or CSV passwords manually.
                  </div>
                ) : (
                  detectedBrowsers.map((src) => (
                    <div key={src.id} className="list-row">
                      <div className="list-row-text">
                        <span className="list-row-title">
                          {src.browserName} — {src.profileName}
                        </span>
                        <span className="list-row-url">
                          {src.bookmarkCount} bookmark{src.bookmarkCount === 1 ? '' : 's'} detected
                        </span>
                      </div>
                      <button
                        type="button"
                        className="cg-btn primary"
                        onClick={async () => {
                          const res = await window.chromeGlass.importFromBrowser(src.id);
                          flash(`Imported ${res.imported} bookmarks from ${res.browserName}`);
                        }}
                      >
                        <Download size={13} />
                        Import
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* 2. Autofill and passwords */}
          {activeSection === 'autofill' && (
            <section className="section-block glass-panel">
              <h2 className="section-heading">Autofill and Passwords</h2>
              <div className="control-row">
                <div className="control-label">
                  <span>Chrome Glass Password Manager</span>
                  <span className="control-desc">
                    DPAPI-encrypted local vault with Save/Update prompts, Autofill, Checkup, and Chrome CSV import/export
                  </span>
                </div>
                <button
                  type="button"
                  className="cg-btn primary"
                  onClick={() => onNavigate(INTERNAL_URLS.PASSWORDS)}
                >
                  Open Password Manager
                </button>
              </div>
              <div className="control-row">
                <div className="control-label">
                  <span>Offer to save passwords</span>
                  <span className="control-desc">Prompt before saving or updating website credentials</span>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${settings.offerToSavePasswords ? 'on' : ''}`}
                  onClick={() =>
                    onUpdateSettings({ offerToSavePasswords: !settings.offerToSavePasswords })
                  }
                >
                  <span className="toggle-knob" />
                </button>
              </div>
              <div className="control-row">
                <div className="control-label">
                  <span>Auto-fill saved logins</span>
                  <span className="control-desc">Automatically fill when a single saved account matches a site</span>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${settings.autoFillPasswords ? 'on' : ''}`}
                  onClick={() =>
                    onUpdateSettings({ autoFillPasswords: !settings.autoFillPasswords })
                  }
                >
                  <span className="toggle-knob" />
                </button>
              </div>
            </section>
          )}

          {/* 3. Privacy and security */}
          {activeSection === 'privacy' && (
            <>
              <section className="section-block glass-panel">
                <h2 className="section-heading">Clear Browsing Data</h2>
                <div className="control-row">
                  <span className="control-label">Time Range</span>
                  <select
                    className="cg-select"
                    value={clearRange}
                    onChange={(e) => setClearRange(e.target.value as ClearDataTimeRange)}
                  >
                    <option value="hour">Last hour</option>
                    <option value="day">Last 24 hours</option>
                    <option value="week">Last 7 days</option>
                    <option value="all">All time</option>
                  </select>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12.5 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={clearHistory} onChange={(e) => setClearHistory(e.target.checked)} />
                    Browsing history
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={clearCookies} onChange={(e) => setClearCookies(e.target.checked)} />
                    Cookies & site data
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={clearCache} onChange={(e) => setClearCache(e.target.checked)} />
                    Cached files
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={clearDownloads} onChange={(e) => setClearDownloads(e.target.checked)} />
                    Completed downloads
                  </label>
                </div>
                <div>
                  <button
                    type="button"
                    className="cg-btn danger"
                    onClick={async () => {
                      await window.chromeGlass.privacyClearData({
                        timeRange: clearRange,
                        history: clearHistory,
                        cookies: clearCookies,
                        cache: clearCache,
                        downloads: clearDownloads,
                      });
                      flash('Selected browsing data cleared');
                    }}
                  >
                    <Trash2 size={13} />
                    Clear Data Now
                  </button>
                </div>
              </section>

              <section className="section-block glass-panel">
                <h2 className="section-heading">Privacy Controls</h2>
                <div className="control-row">
                  <div className="control-label">
                    <span>Send &quot;Do Not Track&quot; request</span>
                    <span className="control-desc">Adds DNT: 1 header to outgoing web requests</span>
                  </div>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.doNotTrack ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ doNotTrack: !settings.doNotTrack })}
                  >
                    <span className="toggle-knob" />
                  </button>
                </div>
                <div className="control-row">
                  <div className="control-label">
                    <span>Block unsolicited pop-ups</span>
                    <span className="control-desc">Validates window.open requests against safe protocols</span>
                  </div>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.blockPopups ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ blockPopups: !settings.blockPopups })}
                  >
                    <span className="toggle-knob" />
                  </button>
                </div>
              </section>

              <section className="section-block glass-panel">
                <h2 className="section-heading">Site Permissions</h2>
                {permissions.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--cg-text-muted)' }}>
                    No site permissions stored yet. Camera, microphone, geolocation, and notification prompts will appear when requested.
                  </div>
                ) : (
                  permissions.map((p) => (
                    <div key={`${p.origin}-${p.permission}`} className="list-row">
                      <div className="list-row-text">
                        <span className="list-row-title">{p.origin}</span>
                        <span className="list-row-url">Permission: {p.permission}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          className={`cg-btn ${p.status === 'allow' ? 'primary' : ''}`}
                          onClick={async () => {
                            await window.chromeGlass.permissionsSet(
                              p.origin,
                              p.permission,
                              p.status === 'allow' ? 'deny' : 'allow'
                            );
                            loadPermissions();
                          }}
                        >
                          {p.status === 'allow' ? 'Allowed' : 'Blocked'}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={async () => {
                            await window.chromeGlass.permissionsReset(p.origin, p.permission);
                            loadPermissions();
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </section>
            </>
          )}

          {/* 4. Appearance & Glass */}
          {activeSection === 'appearance' && (
            <>
              <section className="section-block glass-panel">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h2 className="section-heading">Transparency Engine</h2>
                  <button type="button" className="cg-btn primary" onClick={onOpenTransparencyStudio}>
                    <Sliders size={13} />
                    Transparency Studio
                  </button>
                </div>

                <div className="control-row">
                  <div className="control-label">
                    <span>Window Composition Mode</span>
                    <span className="control-desc">True Alpha, Windows 11 DWM Acrylic/Mica, or Fallback Glass</span>
                  </div>
                  <select
                    className="cg-select"
                    value={settings.transparency.mode}
                    onChange={(e) => onSwitchMode(e.target.value as TransparencyMode)}
                  >
                    <option value="true-alpha">True Alpha (Full Wallpaper)</option>
                    <option value="dwm-acrylic">Windows 11 DWM Acrylic</option>
                    <option value="dwm-mica">Windows 11 DWM Mica</option>
                    <option value="fallback-glass">Fallback Mode (Opaque Safe)</option>
                  </select>
                </div>

                <div className="slider-block">
                  <div className="slider-header">
                    <span>Transparency Quantity</span>
                    <span className="slider-value">{transparencyQuantity}%</span>
                  </div>
                  <input
                    type="range"
                    className="cg-slider"
                    min={0}
                    max={100}
                    step={1}
                    value={transparencyQuantity}
                    onChange={(e) => onChangeTransparencyQuantity(Number(e.target.value))}
                  />
                </div>

                <div className="slider-block">
                  <div className="slider-header">
                    <span>Glass Blur Intensity</span>
                    <span className="slider-value">{settings.transparency.glassBlur}px</span>
                  </div>
                  <input
                    type="range"
                    className="cg-slider"
                    min={0}
                    max={40}
                    step={1}
                    value={settings.transparency.glassBlur}
                    onChange={(e) =>
                      onUpdateTransparency({ glassBlur: Number(e.target.value), preset: 'custom' })
                    }
                  />
                </div>
              </section>

              <section className="section-block glass-panel">
                <h2 className="section-heading">Browser Appearance</h2>
                <div className="control-row">
                  <span className="control-label">Show Bookmarks Bar (Ctrl+Shift+B)</span>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.showBookmarksBar ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ showBookmarksBar: !settings.showBookmarksBar })}
                  >
                    <span className="toggle-knob" />
                  </button>
                </div>

                <div className="control-row">
                  <div className="control-label">
                    <span>Tab Bar Layout</span>
                    <span className="control-desc">Top horizontal strip or left vertical sidebar (Ctrl+Shift+V)</span>
                  </div>
                  <select
                    className="cg-select"
                    value={settings.tabLayout}
                    onChange={(e) => onUpdateSettings({ tabLayout: e.target.value as TabLayout })}
                  >
                    <option value="horizontal">Horizontal Tabs (Top)</option>
                    <option value="vertical">Vertical Tabs (Left Sidebar)</option>
                  </select>
                </div>

                {settings.tabLayout === 'vertical' && (
                  <>
                    <div className="control-row">
                      <div className="control-label">
                        <span>Auto-Hide Vertical Tabs (46px Rail)</span>
                        <span className="control-desc">
                          Collapse to a narrow favicon rail when unpinned (Ctrl+Shift+E / Ctrl+Shift+L)
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`toggle-switch ${settings.verticalTabsCollapsed ? 'on' : ''}`}
                        onClick={() =>
                          onUpdateSettings({ verticalTabsCollapsed: !settings.verticalTabsCollapsed })
                        }
                      >
                        <span className="toggle-knob" />
                      </button>
                    </div>
                    <div className="control-row">
                      <div className="control-label">
                        <span>Auto-Expand on Mouse Hover</span>
                        <span className="control-desc">
                          Expand to 236px on hover and auto-collapse 300ms after leaving
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`toggle-switch ${settings.verticalTabsAutoExpand ? 'on' : ''}`}
                        onClick={() =>
                          onUpdateSettings({ verticalTabsAutoExpand: !settings.verticalTabsAutoExpand })
                        }
                      >
                        <span className="toggle-knob" />
                      </button>
                    </div>
                  </>
                )}

                <div className="control-row">
                  <span className="control-label">Theme</span>
                  <select
                    className="cg-select"
                    value={settings.theme}
                    onChange={(e) => onUpdateSettings({ theme: e.target.value as ThemeMode })}
                  >
                    <option value="dark">Dark Glass</option>
                    <option value="light">Light Glass</option>
                    <option value="system">System</option>
                  </select>
                </div>

                <div className="control-row">
                  <span className="control-label">Accent Color</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {ACCENT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onUpdateSettings({ accentColor: hex })}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          background: hex,
                          border: settings.accentColor === hex ? '2px solid #fff' : '1px solid rgba(255,255,255,0.25)',
                          cursor: 'pointer',
                        }}
                      />
                    ))}
                  </div>
                </div>
              </section>
            </>
          )}

          {/* 5. Search Engine */}
          {activeSection === 'search' && (
            <section className="section-block glass-panel">
              <h2 className="section-heading">Search Engine</h2>
              <div className="control-row">
                <div className="control-label">
                  <span>Search engine used in address bar & New Tab</span>
                </div>
                <select
                  className="cg-select"
                  value={settings.searchEngine}
                  onChange={(e) => onUpdateSettings({ searchEngine: e.target.value as SearchEngineId })}
                >
                  {(Object.keys(SEARCH_ENGINES) as SearchEngineId[]).map((id) => (
                    <option key={id} value={id}>
                      {SEARCH_ENGINES[id].name}
                    </option>
                  ))}
                </select>
              </div>
            </section>
          )}

          {/* 6. Default Browser */}
          {activeSection === 'default-browser' && (
            <section className="section-block glass-panel">
              <h2 className="section-heading">Default Browser</h2>
              <div className="control-row">
                <div className="control-label">
                  <span>Set Chrome Glass as default Windows browser</span>
                  <span className="control-desc">
                    Opens Windows Settings → Default Apps where you can assign HTTP/HTTPS links to Chrome Glass
                  </span>
                </div>
                <button
                  type="button"
                  className="cg-btn primary"
                  onClick={() => window.chromeGlass.systemOpenDefaultBrowserSettings()}
                >
                  <ExternalLink size={13} />
                  Open Windows Default Apps
                </button>
              </div>
            </section>
          )}

          {/* 7. On Startup */}
          {activeSection === 'startup' && (
            <section className="section-block glass-panel">
              <h2 className="section-heading">On Startup & Home Page</h2>
              <div className="control-row">
                <span className="control-label">On Startup</span>
                <select
                  className="cg-select"
                  value={settings.startupPage}
                  onChange={(e) => onUpdateSettings({ startupPage: e.target.value as StartupPageMode })}
                >
                  <option value="newtab">Open the New Tab page</option>
                  <option value="restore">Continue where you left off</option>
                  <option value="custom">Open a specific page</option>
                </select>
              </div>
              {settings.startupPage === 'custom' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span className="control-label">Startup Pages (one per line)</span>
                  <textarea
                    className="cg-input"
                    style={{ height: 86, padding: '8px 10px', resize: 'vertical', fontFamily: 'var(--cg-font-mono)', fontSize: 12 }}
                    value={(settings.startupUrls && settings.startupUrls.length > 0
                      ? settings.startupUrls
                      : [settings.startupUrl]
                    ).join('\n')}
                    onChange={(e) => {
                      const urls = e.target.value
                        .split(/\r?\n/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                      onUpdateSettings({
                        startupUrls: urls,
                        startupUrl: urls[0] || 'chrome-glass://newtab',
                      });
                    }}
                    placeholder={'https://www.google.com\nhttps://mail.google.com'}
                  />
                </div>
              )}
              <div className="control-row">
                <span className="control-label">Home Button URL</span>
                <input
                  type="text"
                  className="cg-input"
                  style={{ maxWidth: 340 }}
                  value={settings.homeUrl}
                  onChange={(e) => onUpdateSettings({ homeUrl: e.target.value })}
                />
              </div>
            </section>
          )}

          {/* 8. Languages */}
          {activeSection === 'languages' && (
            <section className="section-block glass-panel">
              <h2 className="section-heading">Languages</h2>
              <div className="control-row">
                <span className="control-label">Preferred Browser Language</span>
                <select
                  className="cg-select"
                  value={settings.language}
                  onChange={(e) => onUpdateSettings({ language: e.target.value })}
                >
                  <option value="en-US">English (United States)</option>
                  <option value="en-GB">English (United Kingdom)</option>
                  <option value="ta-IN">Tamil (India)</option>
                  <option value="hi-IN">Hindi (India)</option>
                  <option value="es-ES">Spanish</option>
                  <option value="fr-FR">French</option>
                  <option value="de-DE">German</option>
                  <option value="ja-JP">Japanese</option>
                </select>
              </div>
            </section>
          )}

          {/* 9. Downloads */}
          {activeSection === 'downloads' && (
            <section className="section-block glass-panel">
              <h2 className="section-heading">Downloads</h2>
              <div className="control-row">
                <div className="control-label">
                  <span>Download Location</span>
                  <span className="control-desc">{settings.downloadPath || 'System Default Downloads Folder'}</span>
                </div>
                <button
                  type="button"
                  className="cg-btn"
                  onClick={async () => {
                    const folder = await window.chromeGlass.systemChooseDownloadFolder();
                    if (folder) flash(`Download folder set to ${folder}`);
                  }}
                >
                  <FolderOpen size={13} />
                  Change
                </button>
              </div>
              <div className="control-row">
                <div className="control-label">
                  <span>Ask where to save each file before downloading</span>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${settings.askWhereToSave ? 'on' : ''}`}
                  onClick={() => onUpdateSettings({ askWhereToSave: !settings.askWhereToSave })}
                >
                  <span className="toggle-knob" />
                </button>
              </div>
            </section>
          )}

          {/* 10. Accessibility */}
          {activeSection === 'accessibility' && (
            <section className="section-block glass-panel">
              <h2 className="section-heading">Accessibility</h2>
              <div className="control-row">
                <span className="control-label">Interface Font Size</span>
                <select
                  className="cg-select"
                  value={settings.fontSize}
                  onChange={(e) =>
                    onUpdateSettings({ fontSize: e.target.value as 'small' | 'medium' | 'large' })
                  }
                >
                  <option value="small">Small</option>
                  <option value="medium">Medium (Recommended)</option>
                  <option value="large">Large</option>
                </select>
              </div>
              <div className="control-row">
                <span className="control-label">Default Page Zoom</span>
                <select
                  className="cg-select"
                  value={String(settings.defaultZoom)}
                  onChange={(e) => onUpdateSettings({ defaultZoom: Number(e.target.value) })}
                >
                  <option value="0.8">80%</option>
                  <option value="0.9">90%</option>
                  <option value="1">100%</option>
                  <option value="1.1">110%</option>
                  <option value="1.25">125%</option>
                  <option value="1.5">150%</option>
                </select>
              </div>
            </section>
          )}

          {/* 11. System */}
          {activeSection === 'system' && (
            <section className="section-block glass-panel">
              <h2 className="section-heading">System</h2>
              <div className="control-row">
                <div className="control-label">
                  <span>Use hardware acceleration when available</span>
                  <span className="control-desc">Recommended for smooth GPU composition & transparency (restart required)</span>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${settings.hardwareAcceleration ? 'on' : ''}`}
                  onClick={() =>
                    onUpdateSettings({ hardwareAcceleration: !settings.hardwareAcceleration })
                  }
                >
                  <span className="toggle-knob" />
                </button>
              </div>
              <div className="control-row">
                <div className="control-label">
                  <span>Launch Chrome Glass on Windows startup</span>
                  <span className="control-desc">Registers Chrome Glass in Windows Login Items</span>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${settings.launchAtStartup ? 'on' : ''}`}
                  onClick={() => onUpdateSettings({ launchAtStartup: !settings.launchAtStartup })}
                >
                  <span className="toggle-knob" />
                </button>
              </div>
            </section>
          )}

          {/* 12. Reset & Backup */}
          {activeSection === 'reset' && (
            <section className="section-block glass-panel">
              <h2 className="section-heading">Reset Settings & Profile Backup</h2>
              <div className="control-row">
                <div className="control-label">
                  <span>Export Profile Backup (JSON)</span>
                  <span className="control-desc">Saves settings, homepage customization, and bookmarks</span>
                </div>
                <button type="button" className="cg-btn" onClick={handleExportBackup}>
                  <Download size={13} />
                  Export Backup
                </button>
              </div>
              <div className="control-row">
                <div className="control-label">
                  <span>Restore Profile Backup (JSON)</span>
                </div>
                <button
                  type="button"
                  className="cg-btn"
                  onClick={() => importBackupRef.current?.click()}
                >
                  <Upload size={13} />
                  Import Backup
                </button>
                <input
                  ref={importBackupRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={handleImportBackup}
                />
              </div>
              <div className="control-row">
                <div className="control-label">
                  <span>Restore settings to original defaults</span>
                  <span className="control-desc">Resets appearance, transparency, homepage, and startup settings</span>
                </div>
                <button
                  type="button"
                  className="cg-btn danger"
                  onClick={async () => {
                    await window.chromeGlass.systemResetSettings();
                    flash('Settings restored to defaults');
                  }}
                >
                  <RotateCcw size={13} />
                  Reset Settings
                </button>
              </div>
            </section>
          )}

          {/* 13. About Chrome Glass & Updates */}
          {activeSection === 'about' && (
            <section className="section-block glass-panel">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <h2 className="section-heading">About Chrome Glass</h2>
                  <div style={{ fontSize: 17, fontWeight: 600, marginTop: 4 }}>
                    Chrome Glass v{updateStatus?.currentVersion || '1.1.0'}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--cg-text-secondary)', marginTop: 2 }}>
                    Full-Featured Transparent Chromium Browser for Windows 11
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  {updateStatus?.phase === 'downloaded' ? (
                    <button
                      type="button"
                      className="cg-btn primary"
                      onClick={() => window.chromeGlass.updaterInstall()}
                    >
                      <Download size={13} />
                      Restart & Install v{updateStatus.latestVersion}
                    </button>
                  ) : updateStatus?.phase === 'available' ? (
                    <button
                      type="button"
                      className="cg-btn primary"
                      onClick={() => window.chromeGlass.updaterDownload()}
                    >
                      <Download size={13} />
                      Download Update v{updateStatus.latestVersion}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cg-btn primary"
                      disabled={updateStatus?.phase === 'checking' || updateStatus?.phase === 'downloading'}
                      onClick={() => window.chromeGlass.updaterCheck()}
                    >
                      <RotateCcw size={13} />
                      {updateStatus?.phase === 'checking' ? 'Checking…' : 'Check for Updates'}
                    </button>
                  )}
                </div>
              </div>

              {/* Live Update Status Box */}
              {updateStatus && updateStatus.phase !== 'idle' && (
                <div className="diag-item" style={{ padding: 12, gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="diag-key">Update Status</span>
                    <span className={`badge ${updateStatus.phase === 'up-to-date' || updateStatus.phase === 'downloaded' ? 'ok' : ''}`}>
                      {updateStatus.phase === 'checking'
                        ? 'Checking GitHub Releases…'
                        : updateStatus.phase === 'up-to-date'
                        ? `Up to date (v${updateStatus.currentVersion})`
                        : updateStatus.phase === 'available'
                        ? `New version available: v${updateStatus.latestVersion}`
                        : updateStatus.phase === 'downloading'
                        ? `Downloading update… ${updateStatus.downloadProgress ?? 0}%`
                        : updateStatus.phase === 'downloaded'
                        ? `Ready to install v${updateStatus.latestVersion}`
                        : 'Check failed'}
                    </span>
                  </div>

                  {updateStatus.phase === 'downloading' && (
                    <div className="dl-progress-track">
                      <div
                        className="dl-progress-fill"
                        style={{ width: `${updateStatus.downloadProgress ?? 0}%` }}
                      />
                    </div>
                  )}

                  {updateStatus.error && (
                    <div style={{ fontSize: 12, color: '#fca5a5' }}>{updateStatus.error}</div>
                  )}

                  {updateStatus.releaseNotes && (updateStatus.phase === 'available' || updateStatus.phase === 'downloaded') && (
                    <div
                      style={{
                        fontSize: 12,
                        color: 'var(--cg-text-secondary)',
                        whiteSpace: 'pre-wrap',
                        maxHeight: 140,
                        overflowY: 'auto',
                        marginTop: 4,
                      }}
                    >
                      {updateStatus.releaseNotes}
                    </div>
                  )}

                  {updateStatus.releaseUrl && (
                    <div>
                      <button
                        type="button"
                        className="cg-btn"
                        style={{ marginTop: 4 }}
                        onClick={() => onNavigate(updateStatus.releaseUrl!)}
                      >
                        <ExternalLink size={12} />
                        View Release on GitHub
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="control-row">
                <div className="control-label">
                  <span>Automatically check for minor updates on startup</span>
                  <span className="control-desc">
                    Checks GitHub Releases (ravimanivel/ChromeGlass) in the background
                  </span>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${settings.autoCheckUpdates ? 'on' : ''}`}
                  onClick={() =>
                    onUpdateSettings({ autoCheckUpdates: !settings.autoCheckUpdates })
                  }
                >
                  <span className="toggle-knob" />
                </button>
              </div>

              {diagnostics && (
                <div className="diag-grid" style={{ marginTop: 8 }}>
                  <div className="diag-item">
                    <span className="diag-key">Electron / Chromium</span>
                    <span className="diag-val">
                      {diagnostics.electronVersion} / {diagnostics.chromiumVersion}
                    </span>
                  </div>
                  <div className="diag-item">
                    <span className="diag-key">OS Release</span>
                    <span className="diag-val">
                      {diagnostics.platform} {diagnostics.osRelease}
                    </span>
                  </div>
                  <div className="diag-item">
                    <span className="diag-key">Active Transparency Mode</span>
                    <span className="diag-val">{diagnostics.activeMode}</span>
                  </div>
                  <div className="diag-item">
                    <span className="diag-key">DWM Background Material</span>
                    <span className="diag-val">{diagnostics.backgroundMaterialActive}</span>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
