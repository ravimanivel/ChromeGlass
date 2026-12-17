import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, KeyRound, Sparkles, X } from 'lucide-react';
import {
  BookmarkItem,
  BrowserProfile,
  BrowserSettings,
  DEFAULT_BROWSER_SETTINGS,
  DownloadItem,
  FindInPageResult,
  HomepageSettings,
  InstalledExtension,
  INTERNAL_URLS,
  PasswordEntry,
  PasswordPromptPayload,
  TabGroup,
  TabInfo,
  TransparencyMode,
  TransparencySettings,
  UpdateStatus,
  WindowStateInfo,
} from '../shared/types';
import { TabBar } from './components/TabBar';
import { BrowserToolbar } from './components/BrowserToolbar';
import { BookmarksBar } from './components/BookmarksBar';
import { SettingsPanel } from './components/SettingsPanel';
import { PasswordPrompt } from './components/PasswordPrompt';
import { ProfilePopover } from './components/ProfilePopover';
import { TabSearchPopover } from './components/TabSearchPopover';
import { TabContextMenu, TabContextMenuState } from './components/TabContextMenu';
import { BrowserMenu } from './components/BrowserMenu';
import { NewTab } from './pages/NewTab';
import { History } from './pages/History';
import { Bookmarks } from './pages/Bookmarks';
import { Downloads } from './pages/Downloads';
import { PasswordsPage } from './pages/Passwords';
import { ExtensionsPage } from './pages/Extensions';
import { SettingsPage } from './pages/Settings';

const RESIZE_EDGES = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'] as const;

export const App: React.FC = () => {
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [tabGroups, setTabGroups] = useState<TabGroup[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [settings, setSettings] = useState<BrowserSettings>(DEFAULT_BROWSER_SETTINGS);
  const [windowState, setWindowState] = useState<WindowStateInfo | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [profiles, setProfiles] = useState<BrowserProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>('default');
  const [extensions, setExtensions] = useState<InstalledExtension[]>([]);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [passwordPrompt, setPasswordPrompt] = useState<PasswordPromptPayload | null>(null);
  const [passwordPopoverOpen, setPasswordPopoverOpen] = useState(false);
  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const [profilePopoverOpen, setProfilePopoverOpen] = useState(false);
  const [tabSearchOpen, setTabSearchOpen] = useState(false);
  const [omniboxOpen, setOmniboxOpen] = useState(false);
  const [verticalHoverExpanded, setVerticalHoverExpanded] = useState(false);
  const [frozenBackdrop, setFrozenBackdrop] = useState<string | null>(null);
  const [tabContextMenu, setTabContextMenu] = useState<TabContextMenuState | null>(null);
  const [sitePasswords, setSitePasswords] = useState<PasswordEntry[]>([]);
  const [generatedNotice, setGeneratedNotice] = useState<string | null>(null);

  // Find in page state
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findResult, setFindResult] = useState<FindInPageResult | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const addressInputRef = useRef<HTMLInputElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId]
  );

  const isBookmarked = useMemo(() => {
    if (!activeTab || activeTab.isInternal) return false;
    return bookmarks.some((b) => b.url === activeTab.url);
  }, [activeTab, bookmarks]);

  const refreshBookmarks = useCallback(async () => {
    const list = await window.chromeGlass.bookmarksList();
    setBookmarks(list);
  }, []);

  // Bootstrap initial state & IPC event subscriptions
  useEffect(() => {
    let mounted = true;

    Promise.all([
      window.chromeGlass.tabList(),
      window.chromeGlass.settingsGet(),
      window.chromeGlass.windowGetState(),
      window.chromeGlass.bookmarksList(),
      window.chromeGlass.downloadsList(),
      window.chromeGlass.profilesList(),
      window.chromeGlass.extensionsList(),
      window.chromeGlass.updaterGetStatus(),
    ]).then(([tabState, loadedSettings, winState, bmList, dlList, profState, extList, updStatus]) => {
      if (!mounted) return;
      setTabs(tabState.tabs);
      setTabGroups(tabState.groups || []);
      setActiveTabId(tabState.activeTabId);
      setSettings(loadedSettings);
      setWindowState(winState);
      setBookmarks(bmList);
      setDownloads(dlList);
      setProfiles(profState.profiles);
      setActiveProfileId(profState.activeProfileId);
      setExtensions(extList);
      setUpdateStatus(updStatus);
    });

    const unsubTabs = window.chromeGlass.onTabsUpdated((data) => {
      setTabs(data.tabs);
      setTabGroups(data.groups || []);
      setActiveTabId(data.activeTabId);
    });
    const unsubWin = window.chromeGlass.onWindowStateChanged((state) => {
      setWindowState(state);
    });
    const unsubSettings = window.chromeGlass.onSettingsUpdated((next) => {
      setSettings(next);
    });
    const unsubDownloads = window.chromeGlass.onDownloadsUpdated((list) => {
      setDownloads(list);
    });
    const unsubFind = window.chromeGlass.onFindInPageResult((res) => {
      setFindResult(res);
    });
    const unsubShortcut = window.chromeGlass.onShortcutAction((action) => {
      if (action === 'focus-address-bar') {
        addressInputRef.current?.focus();
        addressInputRef.current?.select();
      } else if (action === 'open-find') {
        setFindOpen(true);
        setTimeout(() => findInputRef.current?.focus(), 20);
      } else if (action === 'bookmark-current') {
        refreshBookmarks();
      }
    });
    const unsubPwdPrompt = window.chromeGlass.onPasswordPrompt((payload) => {
      setPasswordPopoverOpen(false);
      setPasswordPrompt(payload);
    });
    const unsubProfile = window.chromeGlass.onProfileChanged((data) => {
      setProfiles(data.profiles);
      setActiveProfileId(data.activeProfileId);
      refreshBookmarks();
    });
    const unsubExt = window.chromeGlass.onExtensionsUpdated((list) => {
      setExtensions(list);
    });
    const unsubUpdater = window.chromeGlass.onUpdaterStatus((status) => {
      setUpdateStatus(status);
    });

    return () => {
      mounted = false;
      unsubTabs();
      unsubWin();
      unsubSettings();
      unsubDownloads();
      unsubFind();
      unsubShortcut();
      unsubPwdPrompt();
      unsubProfile();
      unsubExt();
      unsubUpdater();
    };
  }, [refreshBookmarks]);

  // Load saved passwords matching the active tab URL
  const refreshSitePasswords = useCallback(async () => {
    if (!activeTab || activeTab.isInternal || !activeTab.url) {
      setSitePasswords([]);
      return;
    }
    const matches = await window.chromeGlass.passwordsForUrl(activeTab.url);
    setSitePasswords(matches);
  }, [activeTab]);

  useEffect(() => {
    refreshSitePasswords();
  }, [refreshSitePasswords]);

  useEffect(() => {
    return window.chromeGlass.onPasswordsUpdated(() => {
      refreshSitePasswords();
    });
  }, [refreshSitePasswords]);

  // Apply CSS theme & live transparency variables to root
  useEffect(() => {
    const root = document.documentElement;
    const resolvedTheme =
      settings.theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark'
        : settings.theme;
    root.setAttribute('data-theme', resolvedTheme);
    root.style.setProperty('--cg-accent', settings.accentColor);
    root.style.setProperty('--cg-toolbar-opacity', String(settings.transparency.toolbarOpacity));
    root.style.setProperty('--cg-webpage-opacity', String(settings.transparency.webpageOpacity));
    root.style.setProperty('--cg-glass-blur', `${settings.transparency.glassBlur}px`);
    root.style.fontSize =
      settings.fontSize === 'small' ? '13px' : settings.fontSize === 'large' ? '16px' : '14px';
  }, [settings]);

  // Sync WebContentsView bounds precisely with .viewport-area (never shift webpage horizontally!)
  const syncViewportBounds = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    window.chromeGlass.viewSetContentBounds({
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.max(0, Math.round(rect.width)),
      height: Math.round(rect.height),
    });
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    syncViewportBounds();
    const ro = new ResizeObserver(() => syncViewportBounds());
    ro.observe(el);
    window.addEventListener('resize', syncViewportBounds);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncViewportBounds);
    };
  }, [
    syncViewportBounds,
    settings.tabLayout,
    settings.verticalTabsCollapsed,
    settings.showBookmarksBar,
  ]);

  const anyOverlayActive =
    drawerOpen ||
    Boolean(passwordPrompt) ||
    passwordPopoverOpen ||
    appMenuOpen ||
    profilePopoverOpen ||
    tabSearchOpen ||
    omniboxOpen ||
    Boolean(tabContextMenu) ||
    (settings.tabLayout === 'vertical' && settings.verticalTabsCollapsed && verticalHoverExpanded);

  // Capture the current webpage backdrop BEFORE hiding WebContentsView so the three-dot menu,
  // Omnibox, popovers, and vertical tabs ALWAYS float as a layer directly over the current tab!
  useEffect(() => {
    let cancelled = false;

    if (!anyOverlayActive) {
      window.chromeGlass.viewSetOverlayVisible(false);
      setFrozenBackdrop(null);
      return;
    }

    if (!activeTab || activeTab.isInternal) {
      setFrozenBackdrop(null);
      window.chromeGlass.viewSetOverlayVisible(true);
      return;
    }

    window.chromeGlass
      .viewCaptureBackdrop()
      .then((dataUrl) => {
        if (cancelled) return;
        setFrozenBackdrop(dataUrl);
        window.chromeGlass.viewSetOverlayVisible(true);
      })
      .catch(() => {
        if (!cancelled) {
          window.chromeGlass.viewSetOverlayVisible(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [anyOverlayActive, activeTab]);

  // Shell-level keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (e.key === 'Escape') {
        if (findOpen) {
          setFindOpen(false);
          setFindQuery('');
          setFindResult(null);
          window.chromeGlass.navStopFindInPage();
        } else if (tabContextMenu) {
          setTabContextMenu(null);
        } else if (appMenuOpen) {
          setAppMenuOpen(false);
        } else if (passwordPrompt) {
          setPasswordPrompt(null);
        } else if (passwordPopoverOpen) {
          setPasswordPopoverOpen(false);
        } else if (drawerOpen) {
          setDrawerOpen(false);
        }
        return;
      }

      if (ctrl && !e.shiftKey && key === 't') {
        e.preventDefault();
        window.chromeGlass.tabCreate(INTERNAL_URLS.NEWTAB, { active: true });
      } else if (ctrl && e.shiftKey && key === 't') {
        e.preventDefault();
        window.chromeGlass.tabRestoreClosed();
      } else if (ctrl && e.shiftKey && key === 'n') {
        e.preventDefault();
        window.chromeGlass.tabCreate(INTERNAL_URLS.NEWTAB, { incognito: true, active: true });
      } else if (ctrl && e.shiftKey && key === 'e') {
        e.preventDefault();
        if (settings.tabLayout !== 'vertical') {
          window.chromeGlass
            .settingsUpdate({ tabLayout: 'vertical', verticalTabsCollapsed: true })
            .then(setSettings);
        } else {
          window.chromeGlass
            .settingsUpdate({ verticalTabsCollapsed: !settings.verticalTabsCollapsed })
            .then(setSettings);
        }
      } else if (ctrl && e.shiftKey && key === 'v') {
        e.preventDefault();
        window.chromeGlass
          .settingsUpdate({
            tabLayout: settings.tabLayout === 'vertical' ? 'horizontal' : 'vertical',
          })
          .then(setSettings);
      } else if (ctrl && e.shiftKey && key === 'l') {
        e.preventDefault();
        if (settings.tabLayout === 'vertical') {
          window.chromeGlass
            .settingsUpdate({
              verticalTabsCollapsed: !settings.verticalTabsCollapsed,
            })
            .then(setSettings);
        }
      } else if (ctrl && e.shiftKey && key === 'd') {
        e.preventDefault();
        Promise.all(
          tabs
            .filter((t) => !t.isInternal && t.url)
            .map((t) =>
              window.chromeGlass.bookmarksAdd({
                url: t.url,
                title: t.title || t.url,
                favicon: t.favicon,
              })
            )
        ).then(() => refreshBookmarks());
      } else if (ctrl && e.shiftKey && key === 'a') {
        e.preventDefault();
        setTabSearchOpen((prev) => !prev);
      } else if (ctrl && e.shiftKey && key === 'b') {
        e.preventDefault();
        window.chromeGlass
          .settingsUpdate({ showBookmarksBar: !settings.showBookmarksBar })
          .then(setSettings);
      } else if (ctrl && !e.shiftKey && key === 'd') {
        e.preventDefault();
        if (activeTab && !activeTab.isInternal) {
          window.chromeGlass
            .bookmarksToggle(activeTab.url, activeTab.title, activeTab.favicon)
            .then(() => refreshBookmarks());
        }
      } else if (e.key === 'F12' || (ctrl && e.shiftKey && key === 'i')) {
        e.preventDefault();
        window.chromeGlass.tabOpenDevTools();
      } else if (ctrl && !e.shiftKey && key === 'h') {
        e.preventDefault();
        window.chromeGlass.tabCreate(INTERNAL_URLS.HISTORY, { active: true });
      } else if (ctrl && !e.shiftKey && key === 'j') {
        e.preventDefault();
        window.chromeGlass.tabCreate(INTERNAL_URLS.DOWNLOADS, { active: true });
      } else if (ctrl && !e.shiftKey && key === 'w') {
        e.preventDefault();
        if (activeTabId) window.chromeGlass.tabClose(activeTabId);
      } else if (ctrl && !e.shiftKey && (key === 'l' || key === 'e')) {
        e.preventDefault();
        addressInputRef.current?.focus();
        addressInputRef.current?.select();
      } else if (ctrl && !e.shiftKey && key === 'f') {
        e.preventDefault();
        setFindOpen(true);
        setTimeout(() => findInputRef.current?.focus(), 20);
      } else if ((ctrl && key === 'r') || e.key === 'F5') {
        e.preventDefault();
        window.chromeGlass.navReload(undefined, e.shiftKey);
      } else if (e.key === 'F11') {
        e.preventDefault();
        window.chromeGlass.windowToggleFullScreen();
      } else if (ctrl && (key === '=' || key === '+')) {
        e.preventDefault();
        window.chromeGlass.navSetZoom((activeTab?.zoomFactor ?? 1) + 0.1);
      } else if (ctrl && key === '-') {
        e.preventDefault();
        window.chromeGlass.navSetZoom((activeTab?.zoomFactor ?? 1) - 0.1);
      } else if (ctrl && key === '0') {
        e.preventDefault();
        window.chromeGlass.navSetZoom(1.0);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    activeTabId,
    tabs,
    drawerOpen,
    findOpen,
    passwordPrompt,
    passwordPopoverOpen,
    appMenuOpen,
    tabContextMenu,
    settings.tabLayout,
    settings.verticalTabsCollapsed,
    refreshBookmarks,
  ]);

  // Custom frameless window resize drag
  const handleResizePointerDown = (edge: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (windowState?.isMaximized || windowState?.isFullScreen) return;
    e.preventDefault();
    const startX = e.screenX;
    const startY = e.screenY;
    window.chromeGlass.windowStartResize(edge);

    const onMove = (moveEvent: PointerEvent) => {
      window.chromeGlass.windowResizeByDelta(
        edge,
        moveEvent.screenX - startX,
        moveEvent.screenY - startY
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleUpdateSettings = useCallback(async (partial: Partial<BrowserSettings>) => {
    const next = await window.chromeGlass.settingsUpdate(partial);
    setSettings(next);
  }, []);

  const handleUpdateTransparency = useCallback(async (partial: Partial<TransparencySettings>) => {
    const next = await window.chromeGlass.transparencyUpdate(partial);
    setSettings(next);
  }, []);

  const handleSwitchMode = useCallback(async (mode: TransparencyMode) => {
    const next = await window.chromeGlass.transparencySwitchMode(mode);
    setSettings(next);
  }, []);

  const transparencyQuantity = useMemo(() => {
    const t = settings.transparency;
    return Math.round((1 - Math.min(0.95, Math.max(0.05, t.toolbarOpacity) - 0.05) / 0.9) * 100);
  }, [settings.transparency]);

  const handleChangeTransparencyQuantity = useCallback(
    async (quantity: number) => {
      // Layer 2 (Toolbar Chrome) + Layer 3 webpage opacity ONLY when Webpage Glass is enabled
      const clamped = Math.max(0, Math.min(100, Math.round(quantity)));
      const ratio = clamped / 100;
      const toolbarOpacity = Number((0.05 + (1 - ratio) * 0.9).toFixed(2));
      const webpageOpacity = Number((0.15 + (1 - ratio) * 0.81).toFixed(2));

      await handleUpdateSettings({
        transparency: {
          ...settings.transparency,
          toolbarOpacity,
          ...(settings.transparency.webpageTransparency && !settings.transparency.readabilityMode
            ? { webpageOpacity }
            : {}),
          preset: 'custom',
        },
        homepage: {
          ...settings.homepage,
          bodyTransparency: clamped,
        },
      });
    },
    [handleUpdateSettings, settings.homepage, settings.transparency]
  );

  const handleToggleWebpageGlass = useCallback(async () => {
    const currentlyOn =
      settings.transparency.webpageTransparency && !settings.transparency.readabilityMode;
    if (currentlyOn) {
      await handleUpdateTransparency({
        webpageTransparency: false,
        readabilityMode: true,
        preset: 'normal',
      });
    } else {
      await handleUpdateTransparency({
        webpageTransparency: true,
        readabilityMode: false,
        webpageOpacity: Math.min(0.45, settings.transparency.webpageOpacity || 0.38),
        webpageGlassMode: 'smart',
        preset: 'glass',
      });
    }
  }, [handleUpdateTransparency, settings.transparency]);

  const handleUpdateHomepage = useCallback(
    async (partial: Partial<HomepageSettings>) => {
      await handleUpdateSettings({
        homepage: {
          ...settings.homepage,
          ...partial,
        },
      });
    },
    [handleUpdateSettings, settings.homepage]
  );

  const handleToggleTabLayout = useCallback(() => {
    const nextLayout = settings.tabLayout === 'vertical' ? 'horizontal' : 'vertical';
    handleUpdateSettings({
      tabLayout: nextLayout,
      ...(nextLayout === 'vertical' && settings.verticalTabsAutoExpand
        ? { verticalTabsCollapsed: true }
        : {}),
    });
  }, [handleUpdateSettings, settings.tabLayout, settings.verticalTabsAutoExpand]);

  const handleToggleVerticalCollapsed = useCallback(() => {
    handleUpdateSettings({
      verticalTabsCollapsed: !settings.verticalTabsCollapsed,
    });
  }, [handleUpdateSettings, settings.verticalTabsCollapsed]);

  const handleToggleAutoExpand = useCallback(() => {
    handleUpdateSettings({
      verticalTabsAutoExpand: !settings.verticalTabsAutoExpand,
    });
  }, [handleUpdateSettings, settings.verticalTabsAutoExpand]);

  const handleBookmarkAllTabs = useCallback(async () => {
    const webTabs = tabs.filter((t) => !t.isInternal && t.url);
    for (const t of webTabs) {
      await window.chromeGlass.bookmarksAdd({
        url: t.url,
        title: t.title || t.url,
        favicon: t.favicon,
      });
    }
    await refreshBookmarks();
  }, [tabs, refreshBookmarks]);

  const handleCloseOtherTabs = useCallback(
    async (keepTabId: string) => {
      const others = tabs.filter((t) => t.id !== keepTabId);
      for (const t of others) {
        await window.chromeGlass.tabClose(t.id);
      }
    },
    [tabs]
  );

  const handleOpenTabContextMenu = useCallback((e: React.MouseEvent, tab: TabInfo | null) => {
    setAppMenuOpen(false);
    setPasswordPopoverOpen(false);
    setDrawerOpen(false);
    setTabContextMenu({ x: e.clientX, y: e.clientY, tab });
  }, []);

  const handleNavigate = useCallback((input: string) => {
    setDrawerOpen(false);
    window.chromeGlass.navGo(input);
  }, []);

  const handleToggleBookmark = useCallback(async () => {
    if (!activeTab || activeTab.isInternal) return;
    await window.chromeGlass.bookmarksToggle(activeTab.url, activeTab.title, activeTab.favicon);
    await refreshBookmarks();
  }, [activeTab, refreshBookmarks]);

  const isMaximized = Boolean(windowState?.isMaximized);
  const isFullScreen = Boolean(windowState?.isFullScreen);

  const renderInternalPage = () => {
    if (!activeTab || !activeTab.isInternal) return null;

    switch (activeTab.url) {
      case INTERNAL_URLS.HISTORY:
        return <History onNavigate={handleNavigate} />;
      case INTERNAL_URLS.BOOKMARKS:
        return (
          <Bookmarks
            bookmarks={bookmarks}
            onNavigate={handleNavigate}
            onRefreshBookmarks={refreshBookmarks}
          />
        );
      case INTERNAL_URLS.DOWNLOADS:
        return <Downloads downloads={downloads} />;
      case INTERNAL_URLS.PASSWORDS:
        return (
          <PasswordsPage
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onNavigate={handleNavigate}
          />
        );
      case INTERNAL_URLS.EXTENSIONS:
        return (
          <ExtensionsPage
            extensions={extensions}
            onRefreshExtensions={setExtensions}
            onNavigate={handleNavigate}
          />
        );
      case INTERNAL_URLS.SETTINGS:
        return (
          <SettingsPage
            settings={settings}
            diagnostics={windowState?.transparencyDiagnostics ?? null}
            updateStatus={updateStatus}
            profiles={profiles}
            activeProfileId={activeProfileId}
            transparencyQuantity={transparencyQuantity}
            onChangeTransparencyQuantity={handleChangeTransparencyQuantity}
            onUpdateSettings={handleUpdateSettings}
            onUpdateTransparency={handleUpdateTransparency}
            onSwitchMode={handleSwitchMode}
            onOpenTransparencyStudio={() => setDrawerOpen(true)}
            onNavigate={handleNavigate}
            onSwitchProfile={(id) => window.chromeGlass.profilesSwitch(id)}
          />
        );
      case INTERNAL_URLS.NEWTAB:
      default:
        return (
          <NewTab
            bookmarks={bookmarks}
            searchEngine={settings.searchEngine}
            homepage={settings.homepage}
            transparencyMode={settings.transparency.mode}
            onNavigate={handleNavigate}
            onUpdateHomepage={handleUpdateHomepage}
            onUpdateSearchEngine={(searchEngine) => handleUpdateSettings({ searchEngine })}
            onSwitchTransparencyMode={handleSwitchMode}
            onOpenTransparencyStudio={() => setDrawerOpen(true)}
          />
        );
    }
  };

  return (
    <div
      className={`browser-shell ${isMaximized ? 'maximized' : ''} ${
        isFullScreen ? 'fullscreen' : ''
      }`}
    >
      {/* Custom Resize Handles for Frameless Transparent Window */}
      {!isMaximized &&
        !isFullScreen &&
        RESIZE_EDGES.map((edge) => (
          <div
            key={edge}
            className={`resize-handle resize-${edge}`}
            onPointerDown={(e) => handleResizePointerDown(edge, e)}
          />
        ))}

      {/* Translucent Glass Browser Chrome */}
      <header className="browser-chrome glass-chrome">
        {settings.tabLayout === 'horizontal' && (
          <TabBar
            tabs={tabs}
            groups={tabGroups}
            activeTabId={activeTabId}
            isMaximized={isMaximized}
            orientation="horizontal"
            onToggleOrientation={handleToggleTabLayout}
            onOpenTabSearch={() => setTabSearchOpen(true)}
            onTabContextMenu={handleOpenTabContextMenu}
            onSwitchTab={(id) => window.chromeGlass.tabSwitch(id)}
            onCloseTab={(id) => window.chromeGlass.tabClose(id)}
            onCreateTab={(incognito) =>
              window.chromeGlass.tabCreate(INTERNAL_URLS.NEWTAB, { incognito, active: true })
            }
            onDuplicateTab={(id) => window.chromeGlass.tabDuplicate(id)}
            onReorderTabs={(from, to) => window.chromeGlass.tabReorder(from, to)}
            onMinimize={() => window.chromeGlass.windowMinimize()}
            onMaximizeToggle={() => window.chromeGlass.windowMaximizeToggle()}
            onCloseWindow={() => window.chromeGlass.windowClose()}
          />
        )}

        <BrowserToolbar
          activeTab={activeTab}
          isBookmarked={isBookmarked}
          searchEngine={settings.searchEngine}
          isTransparencyDrawerOpen={drawerOpen}
          isPasswordPopoverOpen={passwordPopoverOpen}
          isAppMenuOpen={appMenuOpen}
          isProfilePopoverOpen={profilePopoverOpen}
          activeProfile={profiles.find((p) => p.id === activeProfileId) ?? null}
          sitePasswordCount={sitePasswords.length}
          activeDownloadCount={downloads.filter((d) => d.state === 'progressing').length}
          extensionCount={extensions.filter((e) => e.enabled).length}
          tabLayout={settings.tabLayout}
          transparencyQuantity={transparencyQuantity}
          isWebpageTransparent={
            settings.transparency.webpageTransparency && !settings.transparency.readabilityMode
          }
          showWindowControls={settings.tabLayout === 'vertical'}
          isMaximized={isMaximized}
          addressInputRef={addressInputRef}
          onBack={() => window.chromeGlass.navBack()}
          onForward={() => window.chromeGlass.navForward()}
          onReload={() => window.chromeGlass.navReload()}
          onStop={() => window.chromeGlass.navStop()}
          onHome={() => window.chromeGlass.navHome()}
          onNavigate={handleNavigate}
          onSwitchTab={(id) => window.chromeGlass.tabSwitch(id)}
          onUpdateSearchEngine={(searchEngine) => handleUpdateSettings({ searchEngine })}
          onOmniboxOpenChange={setOmniboxOpen}
          onToggleBookmark={handleToggleBookmark}
          onResetZoom={() => window.chromeGlass.navSetZoom(1.0)}
          onOpenInternal={(url) => window.chromeGlass.tabCreate(url, { active: true })}
          onNewIncognitoTab={() =>
            window.chromeGlass.tabCreate(INTERNAL_URLS.NEWTAB, { incognito: true, active: true })
          }
          onRestoreClosedTab={() => window.chromeGlass.tabRestoreClosed()}
          onToggleTransparencyDrawer={() => {
            setPasswordPopoverOpen(false);
            setAppMenuOpen(false);
            setProfilePopoverOpen(false);
            setDrawerOpen((prev) => !prev);
          }}
          onTogglePasswordPopover={() => {
            setAppMenuOpen(false);
            setProfilePopoverOpen(false);
            if (!activeTab || activeTab.isInternal) {
              setPasswordPopoverOpen(false);
              window.chromeGlass.tabCreate(INTERNAL_URLS.PASSWORDS, { active: true });
            } else {
              setDrawerOpen(false);
              setPasswordPopoverOpen((prev) => !prev);
            }
          }}
          onToggleAppMenu={() => {
            setDrawerOpen(false);
            setPasswordPopoverOpen(false);
            setProfilePopoverOpen(false);
            setTabContextMenu(null);
            setAppMenuOpen((prev) => !prev);
          }}
          onToggleProfilePopover={() => {
            setDrawerOpen(false);
            setPasswordPopoverOpen(false);
            setAppMenuOpen(false);
            setProfilePopoverOpen((prev) => !prev);
          }}
          onToggleWebpageGlass={handleToggleWebpageGlass}
          onChangeTransparencyQuantity={handleChangeTransparencyQuantity}
          onToggleTabLayout={handleToggleTabLayout}
          onToggleFullScreen={() => window.chromeGlass.windowToggleFullScreen()}
          onMinimize={() => window.chromeGlass.windowMinimize()}
          onMaximizeToggle={() => window.chromeGlass.windowMaximizeToggle()}
          onCloseWindow={() => window.chromeGlass.windowClose()}
        />

        {settings.showBookmarksBar && (
          <BookmarksBar
            bookmarks={bookmarks}
            onNavigate={handleNavigate}
            onOpenBookmarksManager={() =>
              window.chromeGlass.tabCreate(INTERNAL_URLS.BOOKMARKS, { active: true })
            }
          />
        )}
      </header>

      {/* Main Body: Optional Vertical Tab Sidebar + Transparent Content Viewport */}
      <div className="browser-body">
        {settings.tabLayout === 'vertical' && (
          <TabBar
            tabs={tabs}
            groups={tabGroups}
            activeTabId={activeTabId}
            isMaximized={isMaximized}
            orientation="vertical"
            collapsed={settings.verticalTabsCollapsed}
            autoExpand={settings.verticalTabsAutoExpand}
            collapseDelayMs={300}
            onToggleCollapsed={handleToggleVerticalCollapsed}
            onToggleOrientation={handleToggleTabLayout}
            onOpenTabSearch={() => setTabSearchOpen(true)}
            onCreateGroupForActiveTab={() => {
              if (activeTabId) {
                window.chromeGlass.tabGroupCreate(activeTabId, 'Group', 'blue');
              }
            }}
            onHoverExpandedChange={setVerticalHoverExpanded}
            onTabContextMenu={handleOpenTabContextMenu}
            onSwitchTab={(id) => window.chromeGlass.tabSwitch(id)}
            onCloseTab={(id) => window.chromeGlass.tabClose(id)}
            onCreateTab={(incognito) =>
              window.chromeGlass.tabCreate(INTERNAL_URLS.NEWTAB, { incognito, active: true })
            }
            onDuplicateTab={(id) => window.chromeGlass.tabDuplicate(id)}
            onReorderTabs={(from, to) => window.chromeGlass.tabReorder(from, to)}
            onMinimize={() => window.chromeGlass.windowMinimize()}
            onMaximizeToggle={() => window.chromeGlass.windowMaximizeToggle()}
            onCloseWindow={() => window.chromeGlass.windowClose()}
          />
        )}

        {/* Transparent Content Viewport */}
        <main ref={viewportRef} className="viewport-area">
          {frozenBackdrop && !activeTab?.isInternal && (
            <img src={frozenBackdrop} alt="" className="viewport-frozen-backdrop" />
          )}
          {renderInternalPage()}

          {/* Find-in-Page Floating Bar */}
          {findOpen && (
            <div className="find-bar glass-panel">
              <input
                ref={findInputRef}
                type="text"
                className="find-input"
                placeholder="Find in page…"
                value={findQuery}
                onChange={(e) => {
                  const next = e.target.value;
                  setFindQuery(next);
                  if (next) {
                    window.chromeGlass.navFindInPage(next, { forward: true, findNext: false });
                  } else {
                    setFindResult(null);
                    window.chromeGlass.navStopFindInPage();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && findQuery) {
                    window.chromeGlass.navFindInPage(findQuery, {
                      forward: !e.shiftKey,
                      findNext: true,
                    });
                  }
                }}
              />
              <span className="find-count">
                {findResult ? `${findResult.activeMatchOrdinal}/${findResult.matches}` : ''}
              </span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() =>
                  findQuery &&
                  window.chromeGlass.navFindInPage(findQuery, { forward: false, findNext: true })
                }
              >
                <ChevronUp size={14} />
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() =>
                  findQuery &&
                  window.chromeGlass.navFindInPage(findQuery, { forward: true, findNext: true })
                }
              >
                <ChevronDown size={14} />
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() => {
                  setFindOpen(false);
                  setFindQuery('');
                  setFindResult(null);
                  window.chromeGlass.navStopFindInPage();
                }}
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Slide-Over Transparency Studio Drawer */}
          {drawerOpen && (
            <SettingsPanel
              settings={settings}
              diagnostics={windowState?.transparencyDiagnostics ?? null}
              transparencyQuantity={transparencyQuantity}
              onChangeTransparencyQuantity={handleChangeTransparencyQuantity}
              onUpdateTransparency={handleUpdateTransparency}
              onSwitchMode={handleSwitchMode}
              onUpdateTheme={(theme) => handleUpdateSettings({ theme })}
              onClose={() => setDrawerOpen(false)}
            />
          )}

          {/* Save / Update Password Prompt */}
          {passwordPrompt && (
            <PasswordPrompt
              prompt={passwordPrompt}
              onSave={async (username, password) => {
                await window.chromeGlass.passwordsSave({
                  id: passwordPrompt.existingId,
                  url: passwordPrompt.url,
                  siteName: passwordPrompt.siteName,
                  username,
                  password,
                  favicon: passwordPrompt.favicon,
                });
                setPasswordPrompt(null);
              }}
              onDismiss={() => setPasswordPrompt(null)}
            />
          )}

          {/* Quick Autofill Password Popover */}
          {passwordPopoverOpen && (
            <div
              className="drawer-backdrop"
              style={{ background: 'rgba(0,0,0,0.08)' }}
              onClick={() => setPasswordPopoverOpen(false)}
            >
              <div
                className="pwm-prompt-card glass-panel"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="drawer-header">
                  <div className="drawer-title" style={{ fontSize: 14 }}>
                    <KeyRound size={15} style={{ color: 'var(--cg-accent)' }} />
                    Password Manager
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setPasswordPopoverOpen(false)}
                  >
                    <X size={14} />
                  </button>
                </div>

                {sitePasswords.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--cg-text-muted)' }}>
                    No saved passwords for this site yet.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {sitePasswords.map((entry) => (
                      <div key={entry.id} className="list-row" style={{ padding: '7px 10px' }}>
                        <div className="list-row-text">
                          <span className="list-row-title" style={{ fontSize: 12.5 }}>
                            {entry.username || entry.siteName}
                          </span>
                          <span className="list-row-url">{entry.siteName}</span>
                        </div>
                        <button
                          type="button"
                          className="cg-btn primary"
                          style={{ padding: '4px 10px', fontSize: 12 }}
                          onClick={async () => {
                            setPasswordPopoverOpen(false);
                            await window.chromeGlass.passwordsAutofill(entry.id);
                          }}
                        >
                          Autofill
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {generatedNotice && (
                  <div style={{ fontSize: 11.5, color: '#34d399', wordBreak: 'break-all' }}>
                    Copied strong password: {generatedNotice}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    className="cg-btn"
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={async () => {
                      const pw = await window.chromeGlass.passwordsGenerate(16);
                      await navigator.clipboard.writeText(pw);
                      setGeneratedNotice(pw);
                    }}
                  >
                    <Sparkles size={13} />
                    Generate
                  </button>
                  <button
                    type="button"
                    className="cg-btn primary"
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => {
                      setPasswordPopoverOpen(false);
                      window.chromeGlass.tabCreate(INTERNAL_URLS.PASSWORDS, { active: true });
                    }}
                  >
                    Manage Passwords
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Tab / Tab-Strip Right-Click Context Menu */}
      {tabContextMenu && (
        <TabContextMenu
          menu={tabContextMenu}
          tabLayout={settings.tabLayout}
          verticalTabsCollapsed={settings.verticalTabsCollapsed}
          verticalTabsAutoExpand={settings.verticalTabsAutoExpand}
          isMaximized={isMaximized}
          totalTabs={tabs.length}
          onCloseMenu={() => setTabContextMenu(null)}
          onNewTab={() => window.chromeGlass.tabCreate(INTERNAL_URLS.NEWTAB, { active: true })}
          onReopenClosedTab={() => window.chromeGlass.tabRestoreClosed()}
          onBookmarkAllTabs={handleBookmarkAllTabs}
          onDuplicateTab={(id) => window.chromeGlass.tabDuplicate(id)}
          onReloadTab={(id) => window.chromeGlass.navReload(id)}
          onTogglePinTab={(id) => window.chromeGlass.tabTogglePin(id)}
          onToggleMuteTab={(id) => window.chromeGlass.tabToggleMute(id)}
          onCreateTabGroup={(id, color) => window.chromeGlass.tabGroupCreate(id, 'Group', color)}
          onRemoveFromGroup={(id) => window.chromeGlass.tabGroupAssign(id, null)}
          onOpenDevTools={(id) => window.chromeGlass.tabOpenDevTools(id)}
          onCloseTab={(id) => window.chromeGlass.tabClose(id)}
          onCloseOtherTabs={handleCloseOtherTabs}
          onToggleTabLayout={handleToggleTabLayout}
          onToggleVerticalCollapsed={handleToggleVerticalCollapsed}
          onToggleAutoExpand={handleToggleAutoExpand}
          onMinimize={() => window.chromeGlass.windowMinimize()}
          onMaximizeToggle={() => window.chromeGlass.windowMaximizeToggle()}
          onCloseWindow={() => window.chromeGlass.windowClose()}
        />
      )}

      {/* Chrome-Style Settings / App Menu */}
      {appMenuOpen && (
        <BrowserMenu
          settings={settings}
          updateStatus={updateStatus}
          zoomFactor={activeTab?.zoomFactor ?? 1.0}
          onClose={() => setAppMenuOpen(false)}
          onNewTab={() => window.chromeGlass.tabCreate(INTERNAL_URLS.NEWTAB, { active: true })}
          onNewIncognitoTab={() =>
            window.chromeGlass.tabCreate(INTERNAL_URLS.NEWTAB, { incognito: true, active: true })
          }
          onOpenInternal={(url) => window.chromeGlass.tabCreate(url, { active: true })}
          onNavigate={handleNavigate}
          onToggleTabLayout={handleToggleTabLayout}
          onToggleVerticalCollapsed={handleToggleVerticalCollapsed}
          onToggleAutoExpand={handleToggleAutoExpand}
          onZoomIn={() => window.chromeGlass.navSetZoom((activeTab?.zoomFactor ?? 1) + 0.1)}
          onZoomOut={() => window.chromeGlass.navSetZoom((activeTab?.zoomFactor ?? 1) - 0.1)}
          onResetZoom={() => window.chromeGlass.navSetZoom(1.0)}
          onToggleFullScreen={() => window.chromeGlass.windowToggleFullScreen()}
          onOpenTransparencyStudio={() => setDrawerOpen(true)}
          onOpenFind={() => {
            setFindOpen(true);
            setTimeout(() => findInputRef.current?.focus(), 20);
          }}
          onOpenDevTools={() => window.chromeGlass.tabOpenDevTools()}
          onReopenClosedTab={(closedId) => window.chromeGlass.tabRestoreClosed(closedId)}
          onRestorePreviousSession={() => window.chromeGlass.tabRestorePreviousSession()}
          onClearHistory={() => window.chromeGlass.historyClear()}
          onExit={() => window.chromeGlass.windowClose()}
        />
      )}

      {/* Profile Switcher Popover */}
      {profilePopoverOpen && (
        <ProfilePopover
          profiles={profiles}
          activeProfileId={activeProfileId}
          onClose={() => setProfilePopoverOpen(false)}
          onSwitchProfile={(id) => window.chromeGlass.profilesSwitch(id)}
          onCreateProfile={(name, avatar, color) =>
            window.chromeGlass.profilesCreate(name, avatar, color)
          }
          onDeleteProfile={(id) => window.chromeGlass.profilesDelete(id)}
          onLaunchGuest={() => window.chromeGlass.profilesLaunchGuest()}
        />
      )}

      {/* Tab Search Popover (Ctrl+Shift+A) */}
      {tabSearchOpen && (
        <TabSearchPopover
          tabs={tabs}
          groups={tabGroups}
          activeTabId={activeTabId}
          onClose={() => setTabSearchOpen(false)}
          onSwitchTab={(id) => window.chromeGlass.tabSwitch(id)}
          onCloseTab={(id) => window.chromeGlass.tabClose(id)}
        />
      )}
    </div>
  );
};
