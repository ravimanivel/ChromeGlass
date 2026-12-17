import React, { useState } from 'react';
import { Plus, Trash2, User, Users, X } from 'lucide-react';
import { BrowserProfile } from '../../shared/types';

interface ProfilePopoverProps {
  profiles: BrowserProfile[];
  activeProfileId: string;
  onClose: () => void;
  onSwitchProfile: (profileId: string) => void;
  onCreateProfile: (name: string, avatar: string, color: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onLaunchGuest: () => void;
}

const PROFILE_COLORS = ['#60a5fa', '#a78bfa', '#34d399', '#f472b6', '#fbbf24', '#38bdf8', '#f87171'];

export const ProfilePopover: React.FC<ProfilePopoverProps> = ({
  profiles,
  activeProfileId,
  onClose,
  onSwitchProfile,
  onCreateProfile,
  onDeleteProfile,
  onLaunchGuest,
}) => {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [color, setColor] = useState(PROFILE_COLORS[0]);

  const active = profiles.find((p) => p.id === activeProfileId) ?? profiles[0];
  const others = profiles.filter((p) => p.id !== activeProfileId && !p.isGuest);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateProfile(name.trim(), avatar.trim() || name.trim().charAt(0).toUpperCase(), color);
    setName('');
    setAvatar('');
    setCreating(false);
  };

  return (
    <div className="cg-overlay-backdrop" onClick={onClose}>
      <div
        className="pwm-prompt-card glass-panel"
        style={{ top: 48, right: 48, width: 300 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <div className="drawer-title" style={{ fontSize: 14 }}>
            <Users size={15} style={{ color: 'var(--cg-accent)' }} />
            Chrome Glass Profiles
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        {/* Active Profile Card */}
        {active && (
          <div className="chrome-menu-card" style={{ padding: '10px 12px', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                className="profile-avatar-circle"
                style={{ width: 34, height: 34, fontSize: 14, background: active.color }}
              >
                {active.avatar}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{active.name}</div>
                <div style={{ fontSize: 11, color: 'var(--cg-text-muted)' }}>
                  {active.isGuest ? 'Temporary Guest Session' : 'Isolated persistent session'}
                </div>
              </div>
              <span className="badge ok">Active</span>
            </div>
          </div>
        )}

        {/* Other Profiles */}
        {others.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div className="chrome-menu-section-title">Switch profile</div>
            {others.map((p) => (
              <div key={p.id} className="list-row" style={{ padding: '6px 8px' }}>
                <div
                  className="list-row-main"
                  onClick={() => {
                    onClose();
                    onSwitchProfile(p.id);
                  }}
                >
                  <div
                    className="profile-avatar-circle"
                    style={{ width: 24, height: 24, fontSize: 11, background: p.color }}
                  >
                    {p.avatar}
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 500 }}>{p.name}</span>
                </div>
                {p.id !== 'default' && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 24, height: 24 }}
                    title="Delete profile"
                    onClick={() => onDeleteProfile(p.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Create New Profile Form */}
        {creating ? (
          <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                className="cg-input"
                style={{ width: 52, textAlign: 'center', padding: '0 4px' }}
                maxLength={2}
                placeholder="A"
                value={avatar}
                onChange={(e) => setAvatar(e.target.value)}
              />
              <input
                type="text"
                className="cg-input"
                placeholder="Profile name (e.g. Work)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {PROFILE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: hex,
                    border: color === hex ? '2px solid #fff' : '1px solid rgba(255,255,255,0.2)',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="cg-btn"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setCreating(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="cg-btn primary"
                style={{ flex: 1, justifyContent: 'center' }}
              >
                Create
              </button>
            </div>
          </form>
        ) : (
          <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
            <button
              type="button"
              className="cg-btn"
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => {
                onClose();
                onLaunchGuest();
              }}
            >
              <User size={13} />
              Guest
            </button>
            <button
              type="button"
              className="cg-btn primary"
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setCreating(true)}
            >
              <Plus size={13} />
              Add Profile
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
