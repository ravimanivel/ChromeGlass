import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Droplets,
  Globe,
  Image as ImageIcon,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BookmarkItem,
  DEFAULT_HOMEPAGE_SETTINGS,
  HomepageAlignment,
  HomepageBackgroundMode,
  HomepageSettings,
  HomepageShortcut,
  OmniboxSuggestion,
  SEARCH_ENGINES,
  SearchEngineId,
  TransparencyMode,
} from '../../shared/types';

interface NewTabProps {
  bookmarks: BookmarkItem[];
  searchEngine: SearchEngineId;
  homepage: HomepageSettings;
  transparencyMode: TransparencyMode;
  onNavigate: (input: string) => void;
  onUpdateHomepage: (partial: Partial<HomepageSettings>) => void;
  onUpdateSearchEngine: (engine: SearchEngineId) => void;
  onSwitchTransparencyMode: (mode: TransparencyMode) => void;
  onOpenTransparencyStudio: () => void;
}

const GRADIENT_PRESETS = [
  {
    name: 'Aurora Blue',
    value: 'linear-gradient(135deg, rgba(59,130,246,0.55), rgba(139,92,246,0.55))',
  },
  {
    name: 'Sunset Glass',
    value: 'linear-gradient(135deg, rgba(244,114,182,0.55), rgba(251,146,60,0.55))',
  },
  {
    name: 'Emerald Mist',
    value: 'linear-gradient(135deg, rgba(16,185,129,0.52), rgba(14,165,233,0.52))',
  },
  {
    name: 'Midnight Velvet',
    value: 'linear-gradient(135deg, rgba(15,23,42,0.82), rgba(49,46,129,0.72))',
  },
  {
    name: 'Rose Quartz',
    value: 'linear-gradient(135deg, rgba(236,72,153,0.45), rgba(99,102,241,0.55))',
  },
  {
    name: 'Amber Glow',
    value: 'linear-gradient(135deg, rgba(245,158,11,0.48), rgba(239,68,68,0.48))',
  },
];

function getDynamicGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function normalizeShortcutUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const NewTab: React.FC<NewTabProps> = ({
  bookmarks,
  searchEngine,
  homepage,
  transparencyMode,
  onNavigate,
  onUpdateHomepage,
  onUpdateSearchEngine,
  onSwitchTransparencyMode,
  onOpenTransparencyStudio,
}) => {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<OmniboxSuggestion[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [now, setNow] = useState(() => new Date());
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [glassQuickBarOpen, setGlassQuickBarOpen] = useState(false);

  const suggestDebounceRef = useRef<number | null>(null);
  const suggestReqIdRef = useRef(0);

  // Add shortcut form state
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newIcon, setNewIcon] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const intervalMs = homepage.showSeconds ? 1_000 : 15_000;
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [homepage.showSeconds]);

  const timeString = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: homepage.showSeconds ? '2-digit' : undefined,
    hour12: homepage.clockFormat === '12h',
  });

  const dateString = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const greetingText = homepage.customGreeting.trim() || getDynamicGreeting(now);
  const engineName = SEARCH_ENGINES[searchEngine]?.name ?? 'Google';
  const placeholderText =
    homepage.searchPlaceholder.trim() || `Search ${engineName} or enter a web address…`;

  useEffect(() => {
    if (suggestDebounceRef.current !== null) {
      window.clearTimeout(suggestDebounceRef.current);
      suggestDebounceRef.current = null;
    }
    const q = query.trim();
    if (!searchFocused || !q) {
      setSuggestions([]);
      setSelectedIndex(-1);
      return;
    }
    const reqId = ++suggestReqIdRef.current;
    suggestDebounceRef.current = window.setTimeout(async () => {
      try {
        const list = await window.chromeGlass.omniboxSuggest(q, searchEngine, false);
        if (suggestReqIdRef.current === reqId) {
          setSuggestions(list);
          setSelectedIndex(-1);
        }
      } catch {
        if (suggestReqIdRef.current === reqId) setSuggestions([]);
      }
    }, 180);

    return () => {
      if (suggestDebounceRef.current !== null) {
        window.clearTimeout(suggestDebounceRef.current);
      }
    };
  }, [query, searchFocused, searchEngine]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
      const item = suggestions[selectedIndex];
      setSuggestions([]);
      onNavigate(item.url || item.query || item.title);
      return;
    }
    if (!query.trim()) return;
    setSuggestions([]);
    onNavigate(query.trim());
  };

  const handleAddShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    const url = normalizeShortcutUrl(newUrl);
    if (!url) return;
    const title = newTitle.trim() || url.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0];
    const next: HomepageShortcut = {
      id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      url,
      icon: newIcon.trim() || undefined,
    };
    onUpdateHomepage({
      shortcutSource: 'custom',
      customShortcuts: [...homepage.customShortcuts, next],
    });
    setNewTitle('');
    setNewUrl('');
    setNewIcon('');
  };

  const handleRemoveShortcut = (id: string) => {
    onUpdateHomepage({
      customShortcuts: homepage.customShortcuts.filter((s) => s.id !== id),
    });
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateHomepage({
          backgroundMode: 'image',
          backgroundImageUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const renderBackgroundLayer = () => {
    if (homepage.backgroundMode === 'transparent') return null;

    if (homepage.backgroundMode === 'gradient') {
      return (
        <div
          className="newtab-bg-layer"
          style={{
            background: homepage.backgroundGradient,
            opacity: homepage.backgroundOpacity,
          }}
        />
      );
    }

    if (homepage.backgroundMode === 'solid') {
      return (
        <div
          className="newtab-bg-layer"
          style={{
            backgroundColor: homepage.backgroundColor,
            opacity: homepage.backgroundOpacity,
          }}
        />
      );
    }

    if (homepage.backgroundMode === 'image' && homepage.backgroundImageUrl.trim()) {
      const effectiveBlur = Math.max(homepage.backgroundBlur, homepage.bodyBlur);
      return (
        <div
          className="newtab-bg-layer newtab-bg-image"
          style={{
            backgroundImage: `url("${homepage.backgroundImageUrl.replace(/"/g, '\\"')}")`,
            opacity: homepage.backgroundOpacity,
            filter: effectiveBlur > 0 ? `blur(${effectiveBlur}px)` : undefined,
          }}
        />
      );
    }

    return null;
  };

  const bodyTintAlpha = Math.max(0, Math.min(1, (100 - (homepage.bodyTransparency ?? 82)) / 100));
  const bodyBlurPx = Math.max(0, Math.min(40, homepage.bodyBlur ?? 0));
  const isAcrylicBlurActive = transparencyMode === 'dwm-acrylic';

  return (
    <div className={`newtab-page ${homepage.alignment === 'top' ? 'align-top' : ''}`}>
      {renderBackgroundLayer()}

      {/* Page Body Glass Tint & Blur Layer */}
      <div
        className="newtab-glass-layer"
        style={{
          background:
            bodyTintAlpha > 0
              ? `rgba(var(--cg-surface-rgb), ${bodyTintAlpha.toFixed(3)})`
              : 'transparent',
          backdropFilter: bodyBlurPx > 0 ? `blur(${bodyBlurPx}px) saturate(145%)` : undefined,
          WebkitBackdropFilter:
            bodyBlurPx > 0 ? `blur(${bodyBlurPx}px) saturate(145%)` : undefined,
        }}
      />

      <div className="newtab-content">
        {(homepage.showGreeting || homepage.showClock || homepage.showDate) && (
          <div className="newtab-clock glass-text">
            {homepage.showGreeting && <div className="newtab-greeting">{greetingText}</div>}
            {homepage.showClock && <div className="newtab-time">{timeString}</div>}
            {homepage.showDate && <div className="newtab-date">{dateString}</div>}
          </div>
        )}

        {homepage.showSearchBar && (
          <div className="newtab-search-wrap">
            <form className="newtab-search-form glass-panel" onSubmit={handleSubmit}>
              <Search size={17} style={{ color: 'var(--cg-text-muted)', flexShrink: 0 }} />
              <input
                type="text"
                className="newtab-search-input"
                value={query}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => {
                  window.setTimeout(() => {
                    setSearchFocused(false);
                    setSuggestions([]);
                    setSelectedIndex(-1);
                  }, 140);
                }}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSuggestions([]);
                    setSelectedIndex(-1);
                  } else if (e.key === 'ArrowDown' && suggestions.length > 0) {
                    e.preventDefault();
                    setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
                  } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
                    e.preventDefault();
                    setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
                  } else if (e.key === 'Tab' && suggestions.length > 0) {
                    const target = selectedIndex >= 0 ? suggestions[selectedIndex] : suggestions[0];
                    if (target) {
                      e.preventDefault();
                      setQuery(target.url || target.query || target.title);
                    }
                  }
                }}
                placeholder={placeholderText}
                autoFocus
              />
              <select
                className="newtab-engine-select"
                value={searchEngine}
                title="Search Engine"
                onChange={(e) => onUpdateSearchEngine(e.target.value as SearchEngineId)}
              >
                {(Object.keys(SEARCH_ENGINES) as SearchEngineId[]).map((id) => (
                  <option key={id} value={id}>
                    {SEARCH_ENGINES[id].name}
                  </option>
                ))}
              </select>
            </form>

            {searchFocused && suggestions.length > 0 && (
              <div className="omnibox-dropdown newtab-omnibox-dropdown" role="listbox">
                {suggestions.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={idx === selectedIndex}
                    className={`omnibox-item ${idx === selectedIndex ? 'selected' : ''}`}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSuggestions([]);
                      onNavigate(item.url || item.query || item.title);
                    }}
                  >
                    {item.kind === 'url' ? (
                      <Globe size={14} style={{ color: 'var(--cg-accent)', flexShrink: 0 }} />
                    ) : item.kind === 'tab' ? (
                      <ArrowRight size={14} style={{ color: '#34d399', flexShrink: 0 }} />
                    ) : item.kind === 'bookmark' ? (
                      <Star size={14} style={{ color: '#fbbf24', flexShrink: 0 }} />
                    ) : item.kind === 'history' ? (
                      <Clock size={14} style={{ color: 'var(--cg-text-muted)', flexShrink: 0 }} />
                    ) : (
                      <Search size={14} style={{ color: 'var(--cg-text-muted)', flexShrink: 0 }} />
                    )}
                    <span className="omnibox-item-title">{item.title}</span>
                    {item.subtitle && (
                      <span className="omnibox-item-subtitle">{item.subtitle}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {homepage.showShortcuts && (
          <div className="newtab-shortcuts">
            {homepage.shortcutSource === 'bookmarks'
              ? bookmarks.slice(0, 10).map((bm) => (
                  <div
                    key={bm.id}
                    className="shortcut-tile glass-subtle"
                    onClick={() => onNavigate(bm.url)}
                    title={bm.url}
                  >
                    <div className="shortcut-icon">
                      {bm.favicon ? (
                        <img
                          src={bm.favicon}
                          alt=""
                          width={18}
                          height={18}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        bm.title.charAt(0).toUpperCase()
                      )}
                    </div>
                    <span className="shortcut-name glass-text">{bm.title}</span>
                  </div>
                ))
              : homepage.customShortcuts.map((sc) => (
                  <div
                    key={sc.id}
                    className="shortcut-tile glass-subtle"
                    onClick={() => onNavigate(sc.url)}
                    title={sc.url}
                  >
                    <button
                      type="button"
                      className="shortcut-remove-btn"
                      title="Remove shortcut"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveShortcut(sc.id);
                      }}
                    >
                      <X size={11} />
                    </button>
                    <div className="shortcut-icon">
                      {sc.icon ? sc.icon : sc.title.charAt(0).toUpperCase()}
                    </div>
                    <span className="shortcut-name glass-text">{sc.title}</span>
                  </div>
                ))}

            {homepage.shortcutSource === 'custom' && (
              <div
                className="shortcut-tile glass-subtle shortcut-add-tile"
                onClick={() => setCustomizerOpen(true)}
                title="Add custom shortcut"
              >
                <div className="shortcut-icon">
                  <Plus size={16} />
                </div>
                <span className="shortcut-name glass-text">Add Site</span>
              </div>
            )}
          </div>
        )}

        <div className="newtab-footer-actions">
          <button
            type="button"
            className={`cg-btn glass-subtle ${glassQuickBarOpen ? 'primary' : ''}`}
            onClick={() => setGlassQuickBarOpen((prev) => !prev)}
          >
            <Droplets size={13} />
            Body Blur & Transparency
          </button>
          <button
            type="button"
            className="cg-btn glass-subtle"
            onClick={() => setCustomizerOpen(true)}
          >
            <Palette size={13} />
            Customize Homepage
          </button>
          <button type="button" className="cg-btn glass-subtle" onClick={onOpenTransparencyStudio}>
            <Sliders size={13} />
            Customize Glass Transparency
          </button>
        </div>

        {/* Inline Quick Body Transparency & Blur Controls */}
        {glassQuickBarOpen && (
          <div className="newtab-glass-quickbar glass-panel">
            <div className="newtab-quickbar-slider">
              <div className="slider-header">
                <span>Body Transparency</span>
                <span className="slider-value">{homepage.bodyTransparency ?? 82}%</span>
              </div>
              <input
                type="range"
                className="cg-slider"
                min={0}
                max={100}
                step={1}
                value={homepage.bodyTransparency ?? 82}
                onChange={(e) => onUpdateHomepage({ bodyTransparency: Number(e.target.value) })}
              />
            </div>

            <div className="newtab-quickbar-slider">
              <div className="slider-header">
                <span>Body Blur</span>
                <span className="slider-value">{bodyBlurPx}px</span>
              </div>
              <input
                type="range"
                className="cg-slider"
                min={0}
                max={40}
                step={1}
                value={bodyBlurPx}
                onChange={(e) => onUpdateHomepage({ bodyBlur: Number(e.target.value) })}
              />
            </div>

            <button
              type="button"
              className={`cg-btn ${isAcrylicBlurActive ? 'primary' : ''}`}
              title="Use Windows DWM Acrylic to natively blur your desktop wallpaper behind this page"
              onClick={() =>
                onSwitchTransparencyMode(isAcrylicBlurActive ? 'true-alpha' : 'dwm-acrylic')
              }
            >
              <Sparkles size={13} />
              {isAcrylicBlurActive ? 'Wallpaper Blur: On' : 'Blur Desktop Wallpaper'}
            </button>
          </div>
        )}
      </div>

      {/* Slide-Over Homepage Customizer */}
      {customizerOpen && (
        <div className="drawer-backdrop" onClick={() => setCustomizerOpen(false)}>
          <aside className="drawer-panel glass-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <h2 className="drawer-title">
                <Palette size={16} style={{ color: 'var(--cg-accent)' }} />
                Customize Homepage
              </h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCustomizerOpen(false)}
                title="Close customizer"
              >
                <X size={15} />
              </button>
            </div>

            {/* Page Body Transparency & Blur */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span className="section-heading">Page Body Transparency & Blur</span>

              <div className="slider-block">
                <div className="slider-header">
                  <span>Body Transparency Quantity</span>
                  <span className="slider-value">{homepage.bodyTransparency ?? 82}%</span>
                </div>
                <input
                  type="range"
                  className="cg-slider"
                  min={0}
                  max={100}
                  step={1}
                  value={homepage.bodyTransparency ?? 82}
                  onChange={(e) => onUpdateHomepage({ bodyTransparency: Number(e.target.value) })}
                />
                <span className="control-desc">
                  0% = Solid frosted body • 100% = Completely clear wallpaper
                </span>
              </div>

              <div className="slider-block">
                <div className="slider-header">
                  <span>Body Page Blur</span>
                  <span className="slider-value">{bodyBlurPx}px</span>
                </div>
                <input
                  type="range"
                  className="cg-slider"
                  min={0}
                  max={40}
                  step={1}
                  value={bodyBlurPx}
                  onChange={(e) => onUpdateHomepage({ bodyBlur: Number(e.target.value) })}
                />
              </div>

              <div className="control-row">
                <div className="control-label">
                  <span>Native Desktop Wallpaper Blur</span>
                  <span className="control-desc">
                    Uses Windows DWM Acrylic to frost-blur the desktop behind this page
                  </span>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${isAcrylicBlurActive ? 'on' : ''}`}
                  onClick={() =>
                    onSwitchTransparencyMode(isAcrylicBlurActive ? 'true-alpha' : 'dwm-acrylic')
                  }
                >
                  <span className="toggle-knob" />
                </button>
              </div>
            </div>

            {/* Background Style */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span className="section-heading">Homepage Background</span>
              <div className="preset-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                {(
                  [
                    ['transparent', 'Desktop Glass'],
                    ['gradient', 'Gradient'],
                    ['solid', 'Solid Color'],
                    ['image', 'Custom Image'],
                  ] as Array<[HomepageBackgroundMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`preset-btn ${homepage.backgroundMode === mode ? 'active' : ''}`}
                    onClick={() => onUpdateHomepage({ backgroundMode: mode })}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {homepage.backgroundMode === 'gradient' && (
                <div className="gradient-swatch-grid">
                  {GRADIENT_PRESETS.map((g) => (
                    <button
                      key={g.name}
                      type="button"
                      className={`gradient-swatch ${
                        homepage.backgroundGradient === g.value ? 'active' : ''
                      }`}
                      style={{ background: g.value }}
                      title={g.name}
                      onClick={() => onUpdateHomepage({ backgroundGradient: g.value })}
                    />
                  ))}
                </div>
              )}

              {homepage.backgroundMode === 'solid' && (
                <div className="control-row">
                  <span className="control-label">Background Color</span>
                  <input
                    type="color"
                    value={homepage.backgroundColor}
                    onChange={(e) => onUpdateHomepage({ backgroundColor: e.target.value })}
                    style={{
                      width: 38,
                      height: 28,
                      border: '1px solid var(--cg-border)',
                      borderRadius: 6,
                      background: 'transparent',
                      cursor: 'pointer',
                    }}
                  />
                </div>
              )}

              {homepage.backgroundMode === 'image' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input
                    type="text"
                    className="cg-input"
                    placeholder="Paste image URL (https://...)"
                    value={
                      homepage.backgroundImageUrl.startsWith('data:')
                        ? ''
                        : homepage.backgroundImageUrl
                    }
                    onChange={(e) => onUpdateHomepage({ backgroundImageUrl: e.target.value })}
                  />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="cg-btn"
                      style={{ flex: 1, justifyContent: 'center' }}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={13} />
                      Upload Local Image
                    </button>
                    {homepage.backgroundImageUrl && (
                      <button
                        type="button"
                        className="cg-btn danger"
                        onClick={() => onUpdateHomepage({ backgroundImageUrl: '' })}
                        title="Clear image"
                      >
                        <ImageIcon size={13} />
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleImageFileUpload}
                  />
                </div>
              )}

              {homepage.backgroundMode !== 'transparent' && (
                <div className="slider-block">
                  <div className="slider-header">
                    <span>Background Opacity</span>
                    <span className="slider-value">
                      {Math.round(homepage.backgroundOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="cg-slider"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={homepage.backgroundOpacity}
                    onChange={(e) =>
                      onUpdateHomepage({ backgroundOpacity: Number(e.target.value) })
                    }
                  />
                </div>
              )}

              {homepage.backgroundMode === 'image' && (
                <div className="slider-block">
                  <div className="slider-header">
                    <span>Background Image Blur</span>
                    <span className="slider-value">{homepage.backgroundBlur}px</span>
                  </div>
                  <input
                    type="range"
                    className="cg-slider"
                    min={0}
                    max={30}
                    step={1}
                    value={homepage.backgroundBlur}
                    onChange={(e) => onUpdateHomepage({ backgroundBlur: Number(e.target.value) })}
                  />
                </div>
              )}
            </div>

            {/* Greeting & Widgets */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span className="section-heading">Widgets & Layout</span>

              <div className="control-row">
                <div className="control-label">
                  <span>Layout Alignment</span>
                </div>
                <select
                  className="cg-select"
                  value={homepage.alignment}
                  onChange={(e) =>
                    onUpdateHomepage({ alignment: e.target.value as HomepageAlignment })
                  }
                >
                  <option value="center">Centered</option>
                  <option value="top">Top Aligned</option>
                </select>
              </div>

              <div className="control-row">
                <span className="control-label">Show Greeting</span>
                <button
                  type="button"
                  className={`toggle-switch ${homepage.showGreeting ? 'on' : ''}`}
                  onClick={() => onUpdateHomepage({ showGreeting: !homepage.showGreeting })}
                >
                  <span className="toggle-knob" />
                </button>
              </div>

              {homepage.showGreeting && (
                <input
                  type="text"
                  className="cg-input"
                  placeholder="Custom greeting (leave blank for auto)"
                  value={homepage.customGreeting}
                  onChange={(e) => onUpdateHomepage({ customGreeting: e.target.value })}
                />
              )}

              <div className="control-row">
                <span className="control-label">Show Clock</span>
                <button
                  type="button"
                  className={`toggle-switch ${homepage.showClock ? 'on' : ''}`}
                  onClick={() => onUpdateHomepage({ showClock: !homepage.showClock })}
                >
                  <span className="toggle-knob" />
                </button>
              </div>

              {homepage.showClock && (
                <>
                  <div className="control-row">
                    <span className="control-label">Clock Format</span>
                    <select
                      className="cg-select"
                      value={homepage.clockFormat}
                      onChange={(e) =>
                        onUpdateHomepage({ clockFormat: e.target.value as '12h' | '24h' })
                      }
                    >
                      <option value="12h">12-hour</option>
                      <option value="24h">24-hour</option>
                    </select>
                  </div>
                  <div className="control-row">
                    <span className="control-label">Show Seconds</span>
                    <button
                      type="button"
                      className={`toggle-switch ${homepage.showSeconds ? 'on' : ''}`}
                      onClick={() => onUpdateHomepage({ showSeconds: !homepage.showSeconds })}
                    >
                      <span className="toggle-knob" />
                    </button>
                  </div>
                </>
              )}

              <div className="control-row">
                <span className="control-label">Show Date</span>
                <button
                  type="button"
                  className={`toggle-switch ${homepage.showDate ? 'on' : ''}`}
                  onClick={() => onUpdateHomepage({ showDate: !homepage.showDate })}
                >
                  <span className="toggle-knob" />
                </button>
              </div>

              <div className="control-row">
                <span className="control-label">Show Search Bar</span>
                <button
                  type="button"
                  className={`toggle-switch ${homepage.showSearchBar ? 'on' : ''}`}
                  onClick={() => onUpdateHomepage({ showSearchBar: !homepage.showSearchBar })}
                >
                  <span className="toggle-knob" />
                </button>
              </div>

              {homepage.showSearchBar && (
                <input
                  type="text"
                  className="cg-input"
                  placeholder="Custom search bar placeholder"
                  value={homepage.searchPlaceholder}
                  onChange={(e) => onUpdateHomepage({ searchPlaceholder: e.target.value })}
                />
              )}
            </div>

            {/* Shortcuts */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span className="section-heading">Quick Shortcuts</span>

              <div className="control-row">
                <span className="control-label">Show Shortcuts</span>
                <button
                  type="button"
                  className={`toggle-switch ${homepage.showShortcuts ? 'on' : ''}`}
                  onClick={() => onUpdateHomepage({ showShortcuts: !homepage.showShortcuts })}
                >
                  <span className="toggle-knob" />
                </button>
              </div>

              {homepage.showShortcuts && (
                <>
                  <div className="control-row">
                    <span className="control-label">Shortcut Source</span>
                    <select
                      className="cg-select"
                      value={homepage.shortcutSource}
                      onChange={(e) =>
                        onUpdateHomepage({
                          shortcutSource: e.target.value as 'bookmarks' | 'custom',
                        })
                      }
                    >
                      <option value="bookmarks">Bookmarks</option>
                      <option value="custom">Custom Shortcuts</option>
                    </select>
                  </div>

                  {homepage.shortcutSource === 'custom' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <form
                        onSubmit={handleAddShortcut}
                        style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                      >
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            type="text"
                            className="cg-input"
                            style={{ width: 56, textAlign: 'center', padding: '0 6px' }}
                            placeholder="Icon"
                            maxLength={2}
                            value={newIcon}
                            onChange={(e) => setNewIcon(e.target.value)}
                          />
                          <input
                            type="text"
                            className="cg-input"
                            placeholder="Title (e.g. YouTube)"
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value)}
                          />
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            type="text"
                            className="cg-input"
                            placeholder="URL (e.g. youtube.com)"
                            value={newUrl}
                            onChange={(e) => setNewUrl(e.target.value)}
                          />
                          <button type="submit" className="cg-btn primary" style={{ flexShrink: 0 }}>
                            <Plus size={13} />
                            Add
                          </button>
                        </div>
                      </form>

                      {homepage.customShortcuts.map((sc) => (
                        <div key={sc.id} className="list-row" style={{ padding: '6px 10px' }}>
                          <div className="list-row-text">
                            <span className="list-row-title" style={{ fontSize: 12.5 }}>
                              {sc.icon ? `${sc.icon} ` : ''}
                              {sc.title}
                            </span>
                            <span className="list-row-url">{sc.url}</span>
                          </div>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Delete shortcut"
                            onClick={() => handleRemoveShortcut(sc.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <button
              type="button"
              className="cg-btn danger"
              style={{ justifyContent: 'center', marginTop: 4 }}
              onClick={() => onUpdateHomepage(DEFAULT_HOMEPAGE_SETTINGS)}
            >
              <RotateCcw size={13} />
              Reset Homepage to Defaults
            </button>
          </aside>
        </div>
      )}
    </div>
  );
};
