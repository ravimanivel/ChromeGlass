import React, { useEffect, useRef } from 'react';
import {
  BookmarkPlus,
  Code2,
  Copy,
  FolderPlus,
  Maximize2,
  Minimize2,
  Minus,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PanelTop,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { TabGroupColor, TabInfo, TabLayout } from '../../shared/types';

export interface TabContextMenuState {
  x: number;
  y: number;
  tab: TabInfo | null; // null if right-clicked on empty tab strip area
}

interface TabContextMenuProps {
  menu: TabContextMenuState;
  tabLayout: TabLayout;
  verticalTabsCollapsed: boolean;
  verticalTabsAutoExpand: boolean;
  isMaximized: boolean;
  totalTabs: number;
  onCloseMenu: () => void;
  onNewTab: () => void;
  onReopenClosedTab: () => void;
  onBookmarkAllTabs: () => void;
  onDuplicateTab: (tabId: string) => void;
  onReloadTab: (tabId: string) => void;
  onTogglePinTab: (tabId: string) => void;
  onToggleMuteTab: (tabId: string) => void;
  onCreateTabGroup: (tabId: string, color?: TabGroupColor) => void;
  onRemoveFromGroup: (tabId: string) => void;
  onOpenDevTools: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCloseOtherTabs: (tabId: string) => void;
  onToggleTabLayout: () => void;
  onToggleVerticalCollapsed: () => void;
  onToggleAutoExpand: () => void;
  onMinimize: () => void;
  onMaximizeToggle: () => void;
  onCloseWindow: () => void;
}

export const TabContextMenu: React.FC<TabContextMenuProps> = ({
  menu,
  tabLayout,
  verticalTabsCollapsed,
  verticalTabsAutoExpand,
  isMaximized,
  totalTabs,
  onCloseMenu,
  onNewTab,
  onReopenClosedTab,
  onBookmarkAllTabs,
  onDuplicateTab,
  onReloadTab,
  onTogglePinTab,
  onToggleMuteTab,
  onCreateTabGroup,
  onRemoveFromGroup,
  onOpenDevTools,
  onCloseTab,
  onCloseOtherTabs,
  onToggleTabLayout,
  onToggleVerticalCollapsed,
  onToggleAutoExpand,
  onMinimize,
  onMaximizeToggle,
  onCloseWindow,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Keep menu within viewport bounds
  const menuWidth = 285;
  const approxHeight = menu.tab ? 440 : 350;
  const left = Math.min(Math.max(8, menu.x), Math.max(8, window.innerWidth - menuWidth - 10));
  const top = Math.min(Math.max(8, menu.y), Math.max(8, window.innerHeight - approxHeight - 10));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMenu();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCloseMenu]);

  const run = (fn: () => void) => {
    onCloseMenu();
    fn();
  };

  return (
    <div
      className="cg-overlay-backdrop"
      onClick={onCloseMenu}
      onContextMenu={(e) => {
        e.preventDefault();
        onCloseMenu();
      }}
    >
      <div
        ref={menuRef}
        className="cg-context-menu glass-panel"
        style={{ left, top, width: menuWidth }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Window Section */}
        <button type="button" className="cg-menu-item" onClick={() => run(onMaximizeToggle)}>
          <span className="cg-menu-icon">
            {isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </span>
          <span className="cg-menu-label">{isMaximized ? 'Restore' : 'Maximize'}</span>
        </button>
        <button type="button" className="cg-menu-item" onClick={() => run(onMinimize)}>
          <span className="cg-menu-icon">
            <Minus size={13} />
          </span>
          <span className="cg-menu-label">Minimize</span>
        </button>

        <div className="cg-menu-sep" />

        {/* Tab Actions */}
        <button type="button" className="cg-menu-item" onClick={() => run(onNewTab)}>
          <span className="cg-menu-icon">
            <Plus size={13} />
          </span>
          <span className="cg-menu-label">New tab</span>
          <span className="cg-menu-shortcut">Ctrl+T</span>
        </button>

        {menu.tab && (
          <>
            <button
              type="button"
              className="cg-menu-item"
              onClick={() => run(() => onReloadTab(menu.tab!.id))}
            >
              <span className="cg-menu-icon">
                <RefreshCw size={13} />
              </span>
              <span className="cg-menu-label">Reload</span>
              <span className="cg-menu-shortcut">Ctrl+R</span>
            </button>
            <button
              type="button"
              className="cg-menu-item"
              onClick={() => run(() => onDuplicateTab(menu.tab!.id))}
            >
              <span className="cg-menu-icon">
                <Copy size={13} />
              </span>
              <span className="cg-menu-label">Duplicate tab</span>
            </button>
            <button
              type="button"
              className="cg-menu-item"
              onClick={() => run(() => onTogglePinTab(menu.tab!.id))}
            >
              <span className="cg-menu-icon">
                <Pin size={13} />
              </span>
              <span className="cg-menu-label">{menu.tab.pinned ? 'Unpin tab' : 'Pin tab'}</span>
            </button>
            <button
              type="button"
              className="cg-menu-item"
              onClick={() => run(() => onToggleMuteTab(menu.tab!.id))}
            >
              <span className="cg-menu-icon">
                {menu.tab.muted ? <Volume2 size={13} /> : <VolumeX size={13} />}
              </span>
              <span className="cg-menu-label">{menu.tab.muted ? 'Unmute site' : 'Mute site'}</span>
            </button>
            <button
              type="button"
              className="cg-menu-item"
              onClick={() =>
                run(() =>
                  menu.tab!.groupId
                    ? onRemoveFromGroup(menu.tab!.id)
                    : onCreateTabGroup(menu.tab!.id, 'blue')
                )
              }
            >
              <span className="cg-menu-icon">
                <FolderPlus size={13} />
              </span>
              <span className="cg-menu-label">
                {menu.tab.groupId ? 'Remove from group' : 'Add tab to new group'}
              </span>
            </button>
            <button
              type="button"
              className="cg-menu-item"
              onClick={() => run(() => onOpenDevTools(menu.tab!.id))}
            >
              <span className="cg-menu-icon">
                <Code2 size={13} />
              </span>
              <span className="cg-menu-label">Inspect / DevTools</span>
              <span className="cg-menu-shortcut">F12</span>
            </button>
            <button
              type="button"
              className="cg-menu-item"
              onClick={() => run(() => onCloseTab(menu.tab!.id))}
            >
              <span className="cg-menu-icon">
                <X size={13} />
              </span>
              <span className="cg-menu-label">Close tab</span>
              <span className="cg-menu-shortcut">Ctrl+W</span>
            </button>
            {totalTabs > 1 && (
              <button
                type="button"
                className="cg-menu-item"
                onClick={() => run(() => onCloseOtherTabs(menu.tab!.id))}
              >
                <span className="cg-menu-icon" />
                <span className="cg-menu-label">Close other tabs</span>
              </button>
            )}
          </>
        )}

        <button type="button" className="cg-menu-item" onClick={() => run(onReopenClosedTab)}>
          <span className="cg-menu-icon">
            <RotateCcw size={13} />
          </span>
          <span className="cg-menu-label">Reopen closed tab</span>
          <span className="cg-menu-shortcut">Ctrl+Shift+T</span>
        </button>

        <button type="button" className="cg-menu-item" onClick={() => run(onBookmarkAllTabs)}>
          <span className="cg-menu-icon">
            <BookmarkPlus size={13} />
          </span>
          <span className="cg-menu-label">Bookmark all tabs…</span>
          <span className="cg-menu-shortcut">Ctrl+Shift+D</span>
        </button>

        <div className="cg-menu-sep" />

        {/* Tab Layout Controls (Chrome Vertical Tabs Style) */}
        <button type="button" className="cg-menu-item" onClick={() => run(onToggleTabLayout)}>
          <span className="cg-menu-icon">
            {tabLayout === 'vertical' ? <PanelTop size={13} /> : <PanelLeft size={13} />}
          </span>
          <span className="cg-menu-label">
            {tabLayout === 'vertical' ? 'Show tabs horizontally' : 'Show tabs vertically'}
          </span>
          <span className="cg-menu-shortcut">Ctrl+Shift+V</span>
        </button>

        {tabLayout === 'vertical' && (
          <>
            <button
              type="button"
              className="cg-menu-item"
              onClick={() => run(onToggleVerticalCollapsed)}
            >
              <span className="cg-menu-icon">
                {verticalTabsCollapsed ? <PanelLeftOpen size={13} /> : <PanelLeftClose size={13} />}
              </span>
              <span className="cg-menu-label">
                {verticalTabsCollapsed ? 'Expand tabs' : 'Collapse tabs'}
              </span>
              <span className="cg-menu-shortcut">Ctrl+Shift+L</span>
            </button>

            <button type="button" className="cg-menu-item" onClick={() => run(onToggleAutoExpand)}>
              <span className="cg-menu-icon">
                <Sparkles size={13} />
              </span>
              <span className="cg-menu-label">
                {verticalTabsAutoExpand
                  ? 'Turn off auto-expanding tabs'
                  : 'Turn on auto-expanding tabs'}
              </span>
            </button>
          </>
        )}

        <div className="cg-menu-sep" />

        <button type="button" className="cg-menu-item danger" onClick={() => run(onCloseWindow)}>
          <span className="cg-menu-icon">
            <X size={13} />
          </span>
          <span className="cg-menu-label">Close</span>
          <span className="cg-menu-shortcut">Alt+F4</span>
        </button>
      </div>
    </div>
  );
};
