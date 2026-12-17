import React, { useMemo, useState } from 'react';
import { Globe, Pin, Search, Sparkles, VolumeX, X } from 'lucide-react';
import { TabGroup, TabInfo } from '../../shared/types';

interface TabSearchPopoverProps {
  tabs: TabInfo[];
  groups: TabGroup[];
  activeTabId: string | null;
  onClose: () => void;
  onSwitchTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
}

export const TabSearchPopover: React.FC<TabSearchPopoverProps> = ({
  tabs,
  groups,
  activeTabId,
  onClose,
  onSwitchTab,
  onCloseTab,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tabs;
    return tabs.filter(
      (t) =>
        (t.title || '').toLowerCase().includes(q) || (t.url || '').toLowerCase().includes(q)
    );
  }, [tabs, query]);

  return (
    <div className="cg-overlay-backdrop" onClick={onClose}>
      <div
        className="pwm-prompt-card glass-panel"
        style={{ top: 52, left: '50%', right: 'auto', transform: 'translateX(-50%)', width: 420 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Search size={15} style={{ color: 'var(--cg-accent)', flexShrink: 0 }} />
          <input
            type="text"
            className="cg-input"
            placeholder="Search open tabs…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
          {filtered.length === 0 ? (
            <div style={{ padding: 16, textAlign: 'center', fontSize: 12.5, color: 'var(--cg-text-muted)' }}>
              No matching tabs
            </div>
          ) : (
            filtered.map((tab) => {
              const group = tab.groupId ? groups.find((g) => g.id === tab.groupId) : null;
              return (
                <div
                  key={tab.id}
                  className={`list-row ${tab.id === activeTabId ? 'active' : ''}`}
                  style={{ padding: '7px 10px' }}
                >
                  <div
                    className="list-row-main"
                    onClick={() => {
                      onSwitchTab(tab.id);
                      onClose();
                    }}
                  >
                    {tab.isInternal ? (
                      <Sparkles size={13} style={{ color: 'var(--cg-accent)', flexShrink: 0 }} />
                    ) : (
                      <Globe size={13} style={{ opacity: 0.7, flexShrink: 0 }} />
                    )}
                    <div className="list-row-text">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="list-row-title" style={{ fontSize: 12.5 }}>
                          {tab.title || 'New Tab'}
                        </span>
                        {tab.pinned && <Pin size={11} style={{ color: 'var(--cg-accent)' }} />}
                        {tab.muted && <VolumeX size={11} style={{ color: '#f87171' }} />}
                        {group && (
                          <span className={`tab-group-badge group-${group.color}`}>{group.title}</span>
                        )}
                      </div>
                      <span className="list-row-url">{tab.url}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 24, height: 24 }}
                    title="Close tab"
                    onClick={() => onCloseTab(tab.id)}
                  >
                    <X size={12} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
