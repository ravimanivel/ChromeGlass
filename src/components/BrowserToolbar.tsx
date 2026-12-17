import React from 'react';
import {
  Bookmark,
  Download,
  Droplets,
  EyeOff,
  History,
  KeyRound,
  Maximize,
  Maximize2,
  Minimize2,
  Minus,
  MoreVertical,
  PanelLeft,
  PanelTop,
  Puzzle,
  RotateCcw,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { BrowserProfile, INTERNAL_URLS, SearchEngineId, TabInfo, TabLayout } from '../../shared/types';
import { NavigationControls } from './NavigationControls';
import { AddressBar } from './AddressBar';

interface BrowserToolbarProps {
  activeTab: TabInfo | null;
  isBookmarked: boolean;
  searchEngine: SearchEngineId;
  isTransparencyDrawerOpen: boolean;
  isPasswordPopoverOpen: boolean;
  isAppMenuOpen: boolean;
  isProfilePopoverOpen: boolean;
  activeProfile: BrowserProfile | null;
  sitePasswordCount: number;
  activeDownloadCount: number;
  extensionCount: number;
  tabLayout: TabLayout;
  transparencyQuantity: number;
  isWebpageTransparent: boolean;
  showWindowControls?: boolean;
  isMaximized?: boolean;
  addressInputRef: React.RefObject<HTMLInputElement | null>;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onStop: () => void;
  onHome: () => void;
  onNavigate: (input: string) => void;
  onSwitchTab: (tabId: string) => void;
  onUpdateSearchEngine: (engine: SearchEngineId) => void;
  onOmniboxOpenChange: (open: boolean) => void;
  onToggleBookmark: () => void;
  onResetZoom: () => void;
  onOpenInternal: (url: string) => void;
  onNewIncognitoTab: () => void;
  onRestoreClosedTab: () => void;
  onToggleTransparencyDrawer: () => void;
  onTogglePasswordPopover: () => void;
  onToggleAppMenu: () => void;
  onToggleProfilePopover: () => void;
  onToggleWebpageGlass: () => void;
  onChangeTransparencyQuantity: (quantity: number) => void;
  onToggleTabLayout: () => void;
  onToggleFullScreen: () => void;
  onMinimize?: () => void;
  onMaximizeToggle?: () => void;
  onCloseWindow?: () => void;
}

export const BrowserToolbar: React.FC<BrowserToolbarProps> = ({
  activeTab,
  isBookmarked,
  searchEngine,
  isTransparencyDrawerOpen,
  isPasswordPopoverOpen,
  isAppMenuOpen,
  isProfilePopoverOpen,
  activeProfile,
  sitePasswordCount,
  activeDownloadCount,
  extensionCount,
  tabLayout,
  transparencyQuantity,
  isWebpageTransparent,
  showWindowControls = false,
  isMaximized = false,
  addressInputRef,
  onBack,
  onForward,
  onReload,
  onStop,
  onHome,
  onNavigate,
  onSwitchTab,
  onUpdateSearchEngine,
  onOmniboxOpenChange,
  onToggleBookmark,
  onResetZoom,
  onOpenInternal,
  onNewIncognitoTab,
  onRestoreClosedTab,
  onToggleTransparencyDrawer,
  onTogglePasswordPopover,
  onToggleAppMenu,
  onToggleProfilePopover,
  onToggleWebpageGlass,
  onChangeTransparencyQuantity,
  onToggleTabLayout,
  onToggleFullScreen,
  onMinimize,
  onMaximizeToggle,
  onCloseWindow,
}) => {
  return (
    <div
      className={`toolbar ${showWindowControls ? 'toolbar-draggable' : ''}`}
      onDoubleClick={showWindowControls ? onMaximizeToggle : undefined}
    >
      <div className="toolbar-no-drag" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button
          type="button"
          className={`icon-btn ${tabLayout === 'vertical' ? 'active' : ''}`}
          title={
            tabLayout === 'vertical'
              ? 'Switch to Horizontal Tabs (Ctrl+Shift+V)'
              : 'Show Tabs Vertically (Ctrl+Shift+V)'
          }
          onClick={onToggleTabLayout}
        >
          {tabLayout === 'vertical' ? <PanelTop size={15} /> : <PanelLeft size={15} />}
        </button>

        <NavigationControls
          canGoBack={Boolean(activeTab?.canGoBack)}
          canGoForward={Boolean(activeTab?.canGoForward)}
          isLoading={Boolean(activeTab?.isLoading)}
          onBack={onBack}
          onForward={onForward}
          onReload={onReload}
          onStop={onStop}
          onHome={onHome}
        />
      </div>

      <div className="toolbar-no-drag" style={{ flex: 1, minWidth: 160, display: 'flex' }}>
        <AddressBar
          activeTab={activeTab}
          isBookmarked={isBookmarked}
          searchEngine={searchEngine}
          inputRef={addressInputRef}
          onNavigate={onNavigate}
          onSwitchTab={onSwitchTab}
          onUpdateSearchEngine={onUpdateSearchEngine}
          onToggleBookmark={onToggleBookmark}
          onResetZoom={onResetZoom}
          onDropdownOpenChange={onOmniboxOpenChange}
        />
      </div>

      {/* Inline Transparency Quantity Quick Control + 1-Click Webpage Glass Toggle */}
      <div
        className="toolbar-transparency-pill toolbar-no-drag"
        title={`Transparency Quantity: ${transparencyQuantity}% (Drag to adjust glass transparency)`}
      >
        <button
          type="button"
          className={`icon-btn ${isWebpageTransparent ? 'active' : ''}`}
          style={{ width: 22, height: 22 }}
          title={
            isWebpageTransparent
              ? 'Webpage Glass: ON (Click to make webpages opaque/readable)'
              : 'Webpage Glass: OFF (Click to make this webpage body transparent)'
          }
          onClick={onToggleWebpageGlass}
        >
          <Sparkles size={12} />
        </button>
        <Droplets size={13} style={{ color: 'var(--cg-accent)', flexShrink: 0 }} />
        <input
          type="range"
          className="cg-slider toolbar-transparency-slider"
          min={0}
          max={100}
          step={1}
          value={transparencyQuantity}
          aria-label="Transparency Quantity"
          onChange={(e) => onChangeTransparencyQuantity(Number(e.target.value))}
        />
        <span className="toolbar-transparency-val">{transparencyQuantity}%</span>
      </div>

      <div className="toolbar-actions toolbar-no-drag">
        <button
          type="button"
          className={`icon-btn ${isTransparencyDrawerOpen ? 'active' : ''}`}
          title="Transparency Studio (Advanced Glass Controls)"
          onClick={onToggleTransparencyDrawer}
        >
          <Sliders size={15} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title="New Incognito Tab (Ctrl+Shift+N)"
          onClick={onNewIncognitoTab}
        >
          <EyeOff size={15} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Reopen Closed Tab (Ctrl+Shift+T)"
          onClick={onRestoreClosedTab}
        >
          <RotateCcw size={14} />
        </button>
        <button
          type="button"
          className={`icon-btn pwm-key-btn ${isPasswordPopoverOpen ? 'active' : ''}`}
          title={
            sitePasswordCount > 0
              ? `Password Manager (${sitePasswordCount} saved for this site)`
              : 'Password Manager'
          }
          onClick={onTogglePasswordPopover}
        >
          <KeyRound size={14} />
          {sitePasswordCount > 0 && <span className="pwm-key-badge">{sitePasswordCount}</span>}
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Bookmarks"
          onClick={() => onOpenInternal(INTERNAL_URLS.BOOKMARKS)}
        >
          <Bookmark size={14} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title="History"
          onClick={() => onOpenInternal(INTERNAL_URLS.HISTORY)}
        >
          <History size={14} />
        </button>
        <button
          type="button"
          className="icon-btn pwm-key-btn"
          title="Extensions"
          onClick={() => onOpenInternal(INTERNAL_URLS.EXTENSIONS)}
        >
          <Puzzle size={14} />
          {extensionCount > 0 && <span className="pwm-key-badge">{extensionCount}</span>}
        </button>
        <button
          type="button"
          className="icon-btn pwm-key-btn"
          title="Downloads (Ctrl+J)"
          onClick={() => onOpenInternal(INTERNAL_URLS.DOWNLOADS)}
        >
          <Download size={14} />
          {activeDownloadCount > 0 && <span className="pwm-key-badge">{activeDownloadCount}</span>}
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Fullscreen (F11)"
          onClick={onToggleFullScreen}
        >
          <Maximize size={14} />
        </button>
        <button
          type="button"
          className={`profile-toolbar-btn ${isProfilePopoverOpen ? 'active' : ''}`}
          title={`Profile: ${activeProfile?.name || 'Person 1'}`}
          onClick={onToggleProfilePopover}
        >
          <span
            className="profile-avatar-circle"
            style={{ width: 22, height: 22, fontSize: 10.5, background: activeProfile?.color || '#60a5fa' }}
          >
            {activeProfile?.avatar || 'G'}
          </span>
        </button>
        <button
          type="button"
          className={`icon-btn ${isAppMenuOpen ? 'active' : ''}`}
          title="Customize and control Chrome Glass (Menu & Settings)"
          onClick={onToggleAppMenu}
        >
          <MoreVertical size={15} />
        </button>
      </div>

      {showWindowControls && onMinimize && onMaximizeToggle && onCloseWindow && (
        <div
          className="window-controls toolbar-no-drag"
          style={{ marginBottom: 0 }}
          onDoubleClick={(e) => e.stopPropagation()}
        >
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
      )}
    </div>
  );
};
