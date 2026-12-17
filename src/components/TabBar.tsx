import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Copy,
  EyeOff,
  Globe,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Minus,
  PanelLeft,
  PanelTop,
  Pin,
  PinOff,
  Plus,
  Search,
  Sparkles,
  VolumeX,
  X,
} from 'lucide-react';
import { TabGroup, TabInfo, TabLayout } from '../../shared/types';

interface TabBarProps {
  tabs: TabInfo[];
  groups: TabGroup[];
  activeTabId: string | null;
  isMaximized: boolean;
  orientation?: TabLayout;
  collapsed?: boolean;
  autoExpand?: boolean;
  collapseDelayMs?: number;
  onToggleCollapsed?: () => void;
  onToggleOrientation?: () => void;
  onOpenTabSearch?: () => void;
  onCreateGroupForActiveTab?: () => void;
  onHoverExpandedChange?: (expanded: boolean) => void;
  onTabContextMenu?: (e: React.MouseEvent, tab: TabInfo | null) => void;
  onSwitchTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCreateTab: (incognito?: boolean) => void;
  onDuplicateTab: (tabId: string) => void;
  onReorderTabs: (fromIndex: number, toIndex: number) => void;
  onMinimize: () => void;
  onMaximizeToggle: () => void;
  onCloseWindow: () => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  groups,
  activeTabId,
  isMaximized,
  orientation = 'horizontal',
  collapsed = true,
  autoExpand = true,
  collapseDelayMs = 300,
  onToggleCollapsed,
  onToggleOrientation,
  onOpenTabSearch,
  onCreateGroupForActiveTab,
  onHoverExpandedChange,
  onTabContextMenu,
  onSwitchTab,
  onCloseTab,
  onCreateTab,
  onDuplicateTab,
  onReorderTabs,
  onMinimize,
  onMaximizeToggle,
  onCloseWindow,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [hoverExpanded, setHoverExpanded] = useState(false);

  const sidebarRef = useRef<HTMLElement | null>(null);
  const collapseTimerRef = useRef<number | null>(null);

  const isPinned = !collapsed;
  const isExpanded = isPinned || (autoExpand && hoverExpanded);

  const clearCollapseTimer = useCallback(() => {
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
  }, []);

  const collapseImmediately = useCallback(() => {
    clearCollapseTimer();
    setHoverExpanded(false);
  }, [clearCollapseTimer]);

  const scheduleCollapse = useCallback(
    (delay = collapseDelayMs) => {
      clearCollapseTimer();
      collapseTimerRef.current = window.setTimeout(() => {
        collapseTimerRef.current = null;
        setHoverExpanded(false);
      }, delay);
    },
    [clearCollapseTimer, collapseDelayMs]
  );

  // Clean up any pending timer on unmount or when pinned/orientation changes
  useEffect(() => {
    if (orientation !== 'vertical' || isPinned || !autoExpand) {
      collapseImmediately();
    }
    return () => clearCollapseTimer();
  }, [orientation, isPinned, autoExpand, collapseImmediately, clearCollapseTimer]);

  // Notify parent when hover-expanded overlay state changes (for WebContentsView coordination)
  useEffect(() => {
    onHoverExpandedChange?.(orientation === 'vertical' && !isPinned && autoExpand && hoverExpanded);
  }, [orientation, isPinned, autoExpand, hoverExpanded, onHoverExpandedChange]);

  // Safety guards: prevent stale hover when pointer moves into native WebContentsView, leaves window, or Escape is pressed
  useEffect(() => {
    if (orientation !== 'vertical' || isPinned || !autoExpand || !hoverExpanded) return;

    const onWindowBlur = () => collapseImmediately();
    const onDocPointerLeave = () => scheduleCollapse(180);
    const onDocPointerMove = (e: PointerEvent) => {
      const el = sidebarRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right + 2 &&
        e.clientY >= rect.top - 2 &&
        e.clientY <= rect.bottom + 2;
      if (inside) {
        clearCollapseTimer();
      } else if (collapseTimerRef.current === null) {
        scheduleCollapse(collapseDelayMs);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        collapseImmediately();
      }
    };

    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('pointerleave', onDocPointerLeave);
    document.addEventListener('pointermove', onDocPointerMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('pointerleave', onDocPointerLeave);
      document.removeEventListener('pointermove', onDocPointerMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    orientation,
    isPinned,
    autoExpand,
    hoverExpanded,
    collapseDelayMs,
    clearCollapseTimer,
    collapseImmediately,
    scheduleCollapse,
  ]);

  const handleSidebarPointerEnter = () => {
    clearCollapseTimer();
    if (!isPinned && autoExpand) {
      setHoverExpanded(true);
    }
  };

  const handleSidebarPointerLeave = () => {
    if (!isPinned && autoExpand) {
      scheduleCollapse(collapseDelayMs);
    }
  };

  const handlePinToggle = () => {
    clearCollapseTimer();
    if (isPinned) {
      // Unpin -> immediately collapse to icon rail
      setHoverExpanded(false);
    }
    onToggleCollapsed?.();
  };

  const renderTabIcon = (tab: TabInfo) => {
    if (tab.isLoading) return <span className="tab-spinner" />;
    if (tab.isIncognito) return <EyeOff size={14} style={{ flexShrink: 0, color: '#c4b5fd' }} />;
    if (tab.favicon) {
      return (
        <img
          src={tab.favicon}
          alt=""
          className="tab-favicon"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      );
    }
    if (tab.isInternal) {
      return <Sparkles size={14} style={{ flexShrink: 0, color: 'var(--cg-accent)' }} />;
    }
    return <Globe size={14} style={{ flexShrink: 0, opacity: 0.78 }} />;
  };

  if (orientation === 'vertical') {
    const isOverlayExpanded = !isPinned && isExpanded;

    return (
      <div className={`vertical-tabbar-slot ${isPinned ? 'pinned' : 'auto-hide'}`}>
        <aside
          ref={sidebarRef}
          aria-label="Vertical Tabs"
          className={`vertical-tabbar glass-sidebar ${isExpanded ? 'expanded' : 'collapsed'} ${
            isOverlayExpanded ? 'overlay-expanded' : ''
          }`}
          onPointerEnter={handleSidebarPointerEnter}
          onPointerLeave={handleSidebarPointerLeave}
          onContextMenu={(e) => {
            e.preventDefault();
            onTabContextMenu?.(e, null);
          }}
        >
          <div className="vertical-tabbar-header">
            <span className="vertical-icon-slot">
              <button
                type="button"
                className={`icon-btn ${isPinned ? 'active' : ''}`}
                style={{ width: 28, height: 28 }}
                aria-pressed={isPinned}
                title={
                  isPinned
                    ? 'Unpin sidebar (enable auto-hide)'
                    : 'Pin sidebar open (disable auto-hide)'
                }
                onClick={handlePinToggle}
              >
                {isPinned ? <Pin size={14} /> : <PinOff size={14} />}
              </button>
            </span>

            <span className="vertical-tabbar-label glass-text vertical-reveal">
              Tabs ({tabs.length})
            </span>

            <div className="vertical-header-actions vertical-reveal">
              {onToggleOrientation && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 26, height: 26 }}
                  tabIndex={isExpanded ? 0 : -1}
                  title="Switch to Horizontal Tabs (Ctrl+Shift+V)"
                  onClick={onToggleOrientation}
                >
                  <PanelTop size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Chrome Vertical Tabs Utility Card: Tab groups & Tab search */}
          <div className="vertical-utility-card vertical-reveal">
            <button
              type="button"
              className="vertical-utility-btn"
              tabIndex={isExpanded ? 0 : -1}
              onClick={() => onCreateGroupForActiveTab?.()}
            >
              <LayoutGrid size={14} style={{ flexShrink: 0, opacity: 0.85 }} />
              <span>Tab groups</span>
            </button>
            <button
              type="button"
              className="vertical-utility-btn"
              tabIndex={isExpanded ? 0 : -1}
              onClick={() => onOpenTabSearch?.()}
            >
              <Search size={14} style={{ flexShrink: 0, opacity: 0.85 }} />
              <span>Tab search</span>
            </button>
          </div>

          <div className="vertical-tab-list" role="tablist" aria-orientation="vertical">
            {tabs.map((tab, index) => {
              const isActive = tab.id === activeTabId;
              const group = tab.groupId ? groups.find((g) => g.id === tab.groupId) : null;
              return (
                <div
                  key={tab.id}
                  role="tab"
                  tabIndex={0}
                  aria-selected={isActive}
                  draggable
                  className={`vertical-tab-item ${isActive ? 'active' : ''} ${
                    tab.isIncognito ? 'incognito' : ''
                  } ${tab.pinned ? 'pinned' : ''} ${
                    group ? `tab-in-group group-border-${group.color}` : ''
                  } ${dragIndex === index ? 'dragging' : ''}`}
                  onClick={() => {
                    onSwitchTab(tab.id);
                    if (!isPinned) collapseImmediately();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSwitchTab(tab.id);
                      if (!isPinned) collapseImmediately();
                    }
                  }}
                  onMouseDown={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      onCloseTab(tab.id);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onTabContextMenu?.(e, tab);
                  }}
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== index) {
                      onReorderTabs(dragIndex, index);
                    }
                    setDragIndex(null);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  title={!isExpanded ? tab.title || 'New Tab' : undefined}
                >
                  <span className="vertical-icon-slot">{renderTabIcon(tab)}</span>

                  <span className="tab-title glass-text vertical-reveal">
                    {tab.title || 'New Tab'}
                  </span>

                  <div className="vertical-tab-meta vertical-reveal">
                    {tab.pinned && (
                      <Pin size={11} style={{ color: 'var(--cg-accent)', flexShrink: 0 }} />
                    )}
                    {tab.muted && <VolumeX size={11} style={{ color: '#f87171', flexShrink: 0 }} />}
                    {group && (
                      <span
                        className={`tab-group-dot group-${group.color}`}
                        title={`Group: ${group.title}`}
                      />
                    )}
                    <button
                      type="button"
                      className="tab-close-btn vertical-tab-close"
                      tabIndex={isExpanded ? 0 : -1}
                      title="Close tab (Ctrl+W)"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(tab.id);
                      }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Dedicated + New Tab pill immediately after the last tab */}
            <button
              type="button"
              className="vertical-new-tab-btn"
              title="New Tab (Ctrl+T)"
              aria-label="New Tab"
              onClick={() => onCreateTab(false)}
            >
              <Plus size={16} />
            </button>
          </div>
        </aside>
      </div>
    );
  }

  return (
    <div
      className="tabbar"
      onDoubleClick={onMaximizeToggle}
      onContextMenu={(e) => {
        e.preventDefault();
        onTabContextMenu?.(e, null);
      }}
    >
      {onToggleOrientation && (
        <button
          type="button"
          className="tab-new-btn"
          title="Show Tabs Vertically (Ctrl+Shift+V)"
          onClick={onToggleOrientation}
        >
          <PanelLeft size={14} />
        </button>
      )}

      {onOpenTabSearch && (
        <button
          type="button"
          className="tab-new-btn"
          title="Search Open Tabs (Ctrl+Shift+A)"
          onClick={onOpenTabSearch}
        >
          <Search size={13} />
        </button>
      )}

      <div className="tabbar-tabs" role="tablist">
        {tabs.map((tab, index) => {
          const isActive = tab.id === activeTabId;
          const group = tab.groupId ? groups.find((g) => g.id === tab.groupId) : null;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              draggable
              className={`tab-item ${isActive ? 'active' : ''} ${tab.isIncognito ? 'incognito' : ''} ${
                tab.pinned ? 'pinned' : ''
              } ${group ? `tab-in-group group-border-${group.color}` : ''} ${
                dragIndex === index ? 'dragging' : ''
              }`}
              onClick={() => onSwitchTab(tab.id)}
              onMouseDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onTabContextMenu?.(e, tab);
              }}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== index) {
                  onReorderTabs(dragIndex, index);
                }
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              title={`${tab.title}\nRight-click for tab options • Middle-click to close`}
            >
              {renderTabIcon(tab)}

              {!tab.pinned && <span className="tab-title glass-text">{tab.title || 'New Tab'}</span>}
              {tab.pinned && <Pin size={10} style={{ color: 'var(--cg-accent)', flexShrink: 0 }} />}
              {tab.muted && <VolumeX size={11} style={{ color: '#f87171', flexShrink: 0 }} />}
              {group && !tab.pinned && (
                <span className={`tab-group-dot group-${group.color}`} title={`Group: ${group.title}`} />
              )}

              {!tab.pinned && (
                <>
                  <button
                    type="button"
                    className="tab-close-btn"
                    title="Duplicate tab"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateTab(tab.id);
                    }}
                  >
                    <Copy size={11} />
                  </button>

                  <button
                    type="button"
                    className="tab-close-btn"
                    title="Close tab (Ctrl+W)"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                  >
                    <X size={12} />
                  </button>
                </>
              )}
            </div>
          );
        })}

        <button
          type="button"
          className="tab-new-btn"
          title="New Tab (Ctrl+T)"
          onClick={() => onCreateTab(false)}
        >
          <Plus size={15} />
        </button>
      </div>

      <div className="window-controls" onDoubleClick={(e) => e.stopPropagation()}>
        <button type="button" className="win-btn" title="Minimize" onClick={onMinimize}>
          <Minus size={14} />
        </button>
        <button
          type="button"
          className="win-btn"
          title={isMaximized ? 'Restore' : 'Maximize'}
          onClick={onMaximizeToggle}
        >
          {isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </button>
        <button type="button" className="win-btn close" title="Close" onClick={onCloseWindow}>
          <X size={14} />
        </button>
      </div>
    </div>
  );
};
