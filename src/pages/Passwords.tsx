import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BrowserSettings, PasswordEntry } from '../../shared/types';

interface PasswordsPageProps {
  settings: BrowserSettings;
  onUpdateSettings: (partial: Partial<BrowserSettings>) => void;
  onNavigate: (url: string) => void;
}

type ActiveTab = 'passwords' | 'checkup' | 'settings';

export const PasswordsPage: React.FC<PasswordsPageProps> = ({
  settings,
  onUpdateSettings,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('passwords');
  const [entries, setEntries] = useState<PasswordEntry[]>([]);
  const [query, setQuery] = useState('');
  const [revealedMap, setRevealedMap] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formUrl, setFormUrl] = useState('');
  const [formSiteName, setFormSiteName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formShowPassword, setFormShowPassword] = useState(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const loadPasswords = useCallback(async (search?: string) => {
    const list = await window.chromeGlass.passwordsList(search);
    setEntries(list);
  }, []);

  useEffect(() => {
    loadPasswords(query);
  }, [query, loadPasswords]);

  useEffect(() => {
    const unsub = window.chromeGlass.onPasswordsUpdated(() => {
      loadPasswords(query);
    });
    return unsub;
  }, [query, loadPasswords]);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const handleToggleReveal = async (id: string) => {
    if (revealedMap[id] !== undefined) {
      setRevealedMap((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    const plain = await window.chromeGlass.passwordsReveal(id);
    if (plain !== null) {
      setRevealedMap((prev) => ({ ...prev, [id]: plain }));
    }
  };

  const handleCopyPassword = async (id: string) => {
    const plain = revealedMap[id] ?? (await window.chromeGlass.passwordsReveal(id));
    if (plain !== null) {
      await navigator.clipboard.writeText(plain);
      setCopiedId(`pw-${id}`);
      showToast('Password copied to clipboard');
      setTimeout(() => setCopiedId(null), 1600);
    }
  };

  const handleCopyUsername = async (entry: PasswordEntry) => {
    await navigator.clipboard.writeText(entry.username);
    setCopiedId(`user-${entry.id}`);
    showToast('Username copied to clipboard');
    setTimeout(() => setCopiedId(null), 1600);
  };

  const openAddModal = () => {
    setEditingId(null);
    setFormUrl('');
    setFormSiteName('');
    setFormUsername('');
    setFormPassword('');
    setFormNote('');
    setFormShowPassword(false);
    setModalOpen(true);
  };

  const openEditModal = async (entry: PasswordEntry) => {
    const plain = revealedMap[entry.id] ?? (await window.chromeGlass.passwordsReveal(entry.id)) ?? '';
    setEditingId(entry.id);
    setFormUrl(entry.url);
    setFormSiteName(entry.siteName);
    setFormUsername(entry.username);
    setFormPassword(plain);
    setFormNote(entry.note || '');
    setFormShowPassword(false);
    setModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formUrl.trim() || !formPassword) return;
    await window.chromeGlass.passwordsSave({
      id: editingId ?? undefined,
      url: formUrl.trim(),
      siteName: formSiteName.trim() || undefined,
      username: formUsername.trim(),
      password: formPassword,
      note: formNote.trim() || undefined,
    });
    setModalOpen(false);
    setRevealedMap({});
    await loadPasswords(query);
    showToast(editingId ? 'Password updated' : 'Password saved');
  };

  const handleGenerateInForm = async () => {
    const generated = await window.chromeGlass.passwordsGenerate(16);
    setFormPassword(generated);
    setFormShowPassword(true);
  };

  const handleDelete = async (id: string) => {
    await window.chromeGlass.passwordsDelete(id);
    setRevealedMap((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    await loadPasswords(query);
    showToast('Password removed');
  };

  const handleExportCsv = async () => {
    const csv = await window.chromeGlass.passwordsExportCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chrome-glass-passwords.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported passwords to chrome-glass-passwords.csv');
  };

  const handleImportCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const res = await window.chromeGlass.passwordsImportCsv(reader.result);
        await loadPasswords(query);
        showToast(`Imported ${res.imported} password(s)${res.skipped ? `, skipped ${res.skipped}` : ''}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const weakPasswords = useMemo(() => entries.filter((e) => e.strength === 'weak'), [entries]);
  const reusedPasswords = useMemo(() => entries.filter((e) => e.reused), [entries]);

  return (
    <div className="internal-page">
      <div className="internal-container">
        <div className="page-header">
          <div>
            <h1 className="page-title glass-text" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <KeyRound size={22} style={{ color: 'var(--cg-accent)' }} />
              Password Manager
            </h1>
            <p className="page-subtitle">
              Save, autofill, generate, and check passwords — encrypted locally with Windows DPAPI
            </p>
          </div>

          <button type="button" className="cg-btn primary" onClick={openAddModal}>
            <Plus size={14} />
            Add Password
          </button>
        </div>

        {/* Navigation Tabs (Google Password Manager style) */}
        <div className="pwm-tabs">
          <button
            type="button"
            className={`cg-btn ${activeTab === 'passwords' ? 'primary' : ''}`}
            onClick={() => setActiveTab('passwords')}
          >
            <KeyRound size={13} />
            Passwords ({entries.length})
          </button>
          <button
            type="button"
            className={`cg-btn ${activeTab === 'checkup' ? 'primary' : ''}`}
            onClick={() => setActiveTab('checkup')}
          >
            <ShieldCheck size={13} />
            Checkup
            {(weakPasswords.length > 0 || reusedPasswords.length > 0) && (
              <span className="pwm-alert-dot">
                {weakPasswords.length + reusedPasswords.length}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`cg-btn ${activeTab === 'settings' ? 'primary' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            Settings & Import/Export
          </button>
        </div>

        {statusMessage && (
          <div className="pwm-toast glass-panel">
            <Check size={14} style={{ color: '#34d399' }} />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* TAB 1: Saved Passwords */}
        {activeTab === 'passwords' && (
          <section className="section-block glass-panel">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Search size={15} style={{ color: 'var(--cg-text-muted)' }} />
              <input
                type="text"
                className="cg-input"
                placeholder="Search saved sites, usernames, or notes…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            {entries.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--cg-text-muted)' }}>
                <KeyRound size={28} style={{ opacity: 0.45, marginBottom: 8 }} />
                <div style={{ fontSize: 14, color: 'var(--cg-text-secondary)', fontWeight: 500 }}>
                  {query ? 'No matching passwords found' : 'No saved passwords yet'}
                </div>
                <div style={{ fontSize: 12.5, marginTop: 4 }}>
                  Sign in to any website and click Save, add one manually, or import a Google Chrome CSV.
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {entries.map((entry) => {
                  const isRevealed = revealedMap[entry.id] !== undefined;
                  return (
                    <div key={entry.id} className="list-row pwm-row">
                      <div className="list-row-main" style={{ cursor: 'default' }}>
                        <div className="shortcut-icon" style={{ flexShrink: 0 }}>
                          {entry.favicon ? (
                            <img
                              src={entry.favicon}
                              alt=""
                              width={18}
                              height={18}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            entry.siteName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="list-row-text" style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="list-row-title">{entry.siteName}</span>
                            <span className={`badge pwm-strength-${entry.strength}`}>
                              {entry.strength}
                            </span>
                            {entry.reused && <span className="badge pwm-warn">reused</span>}
                          </div>
                          <span className="list-row-url">
                            {entry.username || '(no username)'} •{' '}
                            <span style={{ fontFamily: 'var(--cg-font-mono)' }}>
                              {isRevealed
                                ? revealedMap[entry.id]
                                : '•'.repeat(Math.min(14, Math.max(8, entry.passwordLength)))}
                            </span>
                          </span>
                          {entry.note && (
                            <span className="list-row-url" style={{ opacity: 0.8 }}>
                              Note: {entry.note}
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          title={isRevealed ? 'Hide password' : 'Show password'}
                          onClick={() => handleToggleReveal(entry.id)}
                        >
                          {isRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Copy username"
                          onClick={() => handleCopyUsername(entry)}
                        >
                          {copiedId === `user-${entry.id}` ? <Check size={14} /> : <Copy size={13} />}
                        </button>
                        <button
                          type="button"
                          className="cg-btn"
                          style={{ padding: '4px 9px', fontSize: 11.5 }}
                          title="Copy password"
                          onClick={() => handleCopyPassword(entry.id)}
                        >
                          {copiedId === `pw-${entry.id}` ? <Check size={12} /> : <KeyRound size={12} />}
                          Copy
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Open site"
                          onClick={() => onNavigate(entry.url)}
                        >
                          <ExternalLink size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit"
                          onClick={() => openEditModal(entry)}
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Delete password"
                          onClick={() => handleDelete(entry.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: Password Checkup */}
        {activeTab === 'checkup' && (
          <section className="section-block glass-panel">
            <h2 className="section-heading">Password Checkup</h2>
            <div className="pwm-checkup-grid">
              <div className="diag-item">
                <span className="diag-key">Total Saved</span>
                <span className="diag-val" style={{ fontSize: 20 }}>
                  {entries.length}
                </span>
              </div>
              <div className="diag-item">
                <span className="diag-key">Weak Passwords</span>
                <span
                  className="diag-val"
                  style={{ fontSize: 20, color: weakPasswords.length > 0 ? '#f87171' : '#34d399' }}
                >
                  {weakPasswords.length}
                </span>
              </div>
              <div className="diag-item">
                <span className="diag-key">Reused Passwords</span>
                <span
                  className="diag-val"
                  style={{ fontSize: 20, color: reusedPasswords.length > 0 ? '#fbbf24' : '#34d399' }}
                >
                  {reusedPasswords.length}
                </span>
              </div>
            </div>

            {weakPasswords.length === 0 && reusedPasswords.length === 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 4px', color: '#34d399' }}>
                <ShieldCheck size={18} />
                <span>All saved passwords look strong and unique.</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[...new Map([...weakPasswords, ...reusedPasswords].map((e) => [e.id, e])).values()].map(
                  (entry) => (
                    <div key={entry.id} className="list-row">
                      <div className="list-row-main" style={{ cursor: 'default' }}>
                        <AlertTriangle size={15} style={{ color: '#fbbf24', flexShrink: 0 }} />
                        <div className="list-row-text">
                          <span className="list-row-title">{entry.siteName}</span>
                          <span className="list-row-url">
                            {entry.username} •{' '}
                            {entry.strength === 'weak' ? 'Weak password' : ''}
                            {entry.strength === 'weak' && entry.reused ? ' & ' : ''}
                            {entry.reused ? 'Reused on multiple sites' : ''}
                          </span>
                        </div>
                      </div>
                      <button type="button" className="cg-btn primary" onClick={() => openEditModal(entry)}>
                        Update Password
                      </button>
                    </div>
                  )
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: Settings & Import/Export */}
        {activeTab === 'settings' && (
          <section className="section-block glass-panel">
            <h2 className="section-heading">Password Manager Settings</h2>

            <div className="control-row">
              <div className="control-label">
                <span>Offer to save passwords</span>
                <span className="control-desc">
                  Show a Save / Update password prompt when signing in to websites
                </span>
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
                <span className="control-desc">
                  Automatically fill credentials when a single saved account matches a login page
                </span>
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

            <div className="control-row">
              <div className="control-label">
                <span>Import from Google Chrome / CSV</span>
                <span className="control-desc">
                  Import a standard CSV file (name, url, username, password, note)
                </span>
              </div>
              <button
                type="button"
                className="cg-btn"
                onClick={() => importInputRef.current?.click()}
              >
                <Upload size={13} />
                Import CSV
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".csv,text/csv"
                style={{ display: 'none' }}
                onChange={handleImportCsvFile}
              />
            </div>

            <div className="control-row">
              <div className="control-label">
                <span>Export passwords</span>
                <span className="control-desc">
                  Download a Google Chrome-compatible CSV backup of your saved passwords
                </span>
              </div>
              <button
                type="button"
                className="cg-btn"
                disabled={entries.length === 0}
                onClick={handleExportCsv}
              >
                <Download size={13} />
                Export CSV
              </button>
            </div>

            <div className="control-row">
              <div className="control-label">
                <span>Clear all saved passwords</span>
                <span className="control-desc">Permanently delete every saved login from this browser</span>
              </div>
              <button
                type="button"
                className="cg-btn danger"
                disabled={entries.length === 0}
                onClick={async () => {
                  await window.chromeGlass.passwordsClearAll();
                  await loadPasswords(query);
                  showToast('All saved passwords cleared');
                }}
              >
                <Trash2 size={13} />
                Clear All
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Add / Edit Password Modal */}
      {modalOpen && (
        <div className="drawer-backdrop" onClick={() => setModalOpen(false)}>
          <aside className="drawer-panel glass-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <h2 className="drawer-title">
                <KeyRound size={16} style={{ color: 'var(--cg-accent)' }} />
                {editingId ? 'Edit Password' : 'Add Password'}
              </h2>
              <button type="button" className="icon-btn" onClick={() => setModalOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form
              onSubmit={handleSaveForm}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div className="control-label">
                <span>Website URL *</span>
                <input
                  type="text"
                  className="cg-input"
                  placeholder="https://github.com"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  required
                />
              </div>

              <div className="control-label">
                <span>Site Name</span>
                <input
                  type="text"
                  className="cg-input"
                  placeholder="GitHub (optional)"
                  value={formSiteName}
                  onChange={(e) => setFormSiteName(e.target.value)}
                />
              </div>

              <div className="control-label">
                <span>Username or Email</span>
                <input
                  type="text"
                  className="cg-input"
                  placeholder="you@example.com"
                  value={formUsername}
                  onChange={(e) => setFormUsername(e.target.value)}
                />
              </div>

              <div className="control-label">
                <span>Password *</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type={formShowPassword ? 'text' : 'password'}
                    className="cg-input"
                    placeholder="Enter or generate password"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    title={formShowPassword ? 'Hide' : 'Show'}
                    onClick={() => setFormShowPassword((prev) => !prev)}
                  >
                    {formShowPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                <button
                  type="button"
                  className="cg-btn"
                  style={{ marginTop: 6, justifyContent: 'center' }}
                  onClick={handleGenerateInForm}
                >
                  <Sparkles size={13} />
                  Suggest Strong Password
                </button>
              </div>

              <div className="control-label">
                <span>Note</span>
                <input
                  type="text"
                  className="cg-input"
                  placeholder="Optional note…"
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button
                  type="button"
                  className="cg-btn"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cg-btn primary"
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  {editingId ? 'Update' : 'Save'}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
};
