import React, { useEffect, useMemo, useState } from 'react';
import { Clock, ExternalLink, Trash2 } from 'lucide-react';
import { ClearDataTimeRange, HistoryItem } from '../../shared/types';

interface HistoryProps {
  onNavigate: (url: string) => void;
}

function getDateGroupLabel(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  if (timestamp >= startOfToday) return 'Today';
  if (timestamp >= startOfYesterday) return 'Yesterday';
  return date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

export const History: React.FC<HistoryProps> = ({ onNavigate }) => {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [clearRange, setClearRange] = useState<ClearDataTimeRange>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRestoreSelected = async () => {
    const urls = items.filter((i) => selectedIds.has(i.id)).map((i) => i.url);
    if (urls.length === 0) return;
    await window.chromeGlass.tabOpenMany(urls);
    setSelectedIds(new Set());
  };

  const load = async (q?: string) => {
    const list = await window.chromeGlass.historyList(q);
    setItems(list);
  };

  useEffect(() => {
    load(search);
  }, [search]);

  const grouped = useMemo(() => {
    const map = new Map<string, HistoryItem[]>();
    for (const item of items) {
      const label = getDateGroupLabel(item.visitedAt);
      const arr = map.get(label) ?? [];
      arr.push(item);
      map.set(label, arr);
    }
    return Array.from(map.entries());
  }, [items]);

  return (
    <div className="internal-page">
      <div className="internal-container">
        <div className="page-header">
          <div>
            <h1 className="page-title glass-text">History</h1>
            <p className="page-subtitle">Profile browsing history grouped by date (Incognito is never stored)</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {selectedIds.size > 0 && (
              <button
                type="button"
                className="cg-btn primary"
                onClick={handleRestoreSelected}
              >
                <ExternalLink size={13} />
                Restore Selected ({selectedIds.size})
              </button>
            )}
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
            <button
              type="button"
              className="cg-btn danger"
              onClick={async () => {
                await window.chromeGlass.historyClear(clearRange);
                load(search);
              }}
            >
              <Trash2 size={13} />
              Clear History
            </button>
          </div>
        </div>

        <input
          type="text"
          className="cg-input glass-subtle"
          placeholder="Search browsing history…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {grouped.length === 0 ? (
          <div className="section-block glass-panel">
            <div style={{ textAlign: 'center', padding: 28, color: 'var(--cg-text-muted)', fontSize: 13 }}>
              No history entries found.
            </div>
          </div>
        ) : (
          grouped.map(([dateLabel, groupItems]) => (
            <div key={dateLabel} className="section-block glass-panel">
              <h2 className="section-heading">{dateLabel}</h2>
              {groupItems.map((item) => (
                <div key={item.id} className="list-row">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(item.id)}
                    onChange={() => toggleSelected(item.id)}
                    style={{ cursor: 'pointer', flexShrink: 0 }}
                    title="Select to restore as tab"
                  />
                  <div className="list-row-main" onClick={() => onNavigate(item.url)}>
                    {item.favicon ? (
                      <img
                        src={item.favicon}
                        alt=""
                        width={14}
                        height={14}
                        style={{ borderRadius: 2, flexShrink: 0 }}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <Clock size={14} style={{ color: 'var(--cg-text-muted)', flexShrink: 0 }} />
                    )}
                    <div className="list-row-text">
                      <span className="list-row-title">{item.title}</span>
                      <span className="list-row-url">{item.url}</span>
                    </div>
                  </div>
                  <span className="badge">
                    {new Date(item.visitedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Remove"
                    onClick={async () => {
                      await window.chromeGlass.historyDelete(item.id);
                      load(search);
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
