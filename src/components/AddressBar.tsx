import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Globe,
  Lock,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  INTERNAL_URLS,
  OmniboxSuggestion,
  SEARCH_ENGINES,
  SearchEngineId,
  TabInfo,
} from '../../shared/types';

interface AddressBarProps {
  activeTab: TabInfo | null;
  isBookmarked: boolean;
  searchEngine: SearchEngineId;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onNavigate: (value: string) => void;
  onSwitchTab: (tabId: string) => void;
  onUpdateSearchEngine: (engine: SearchEngineId) => void;
  onToggleBookmark: () => void;
  onResetZoom: () => void;
  onDropdownOpenChange?: (open: boolean) => void;
}

function renderHighlighted(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <strong className="omnibox-match">{text.slice(idx, idx + q.length)}</strong>
      {text.slice(idx + q.length)}
    </>
  );
}

export const AddressBar: React.FC<AddressBarProps> = ({
  activeTab,
  isBookmarked,
  searchEngine,
  inputRef,
  onNavigate,
  onSwitchTab,
  onUpdateSearchEngine,
  onToggleBookmark,
  onResetZoom,
  onDropdownOpenChange,
}) => {
  const displayUrl =
    !activeTab || activeTab.url === INTERNAL_URLS.NEWTAB ? '' : activeTab.url;
  const [value, setValue] = useState(displayUrl);
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<OmniboxSuggestion[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [dropdownRect, setDropdownRect] = useState<{ left: number; top: number; width: number } | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const debounceRef = useRef<number | null>(null);
  const reqIdRef = useRef(0);
  const typedTextRef = useRef(value);

  const isDropdownOpen = focused && value.trim().length > 0 && suggestions.length > 0;

  useEffect(() => {
    if (!focused) {
      setValue(displayUrl);
      typedTextRef.current = displayUrl;
    }
  }, [displayUrl, focused]);

  // Measure address bar position whenever dropdown opens or window resizes
  const updateRect = useCallback(() => {
    const el = formRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setDropdownRect({
      left: Math.round(rect.left),
      top: Math.round(rect.bottom + 6),
      width: Math.round(rect.width),
    });
  }, []);

  useEffect(() => {
    onDropdownOpenChange?.(isDropdownOpen);
    if (isDropdownOpen) {
      updateRect();
      window.addEventListener('resize', updateRect);
      return () => window.removeEventListener('resize', updateRect);
    }
  }, [isDropdownOpen, onDropdownOpenChange, updateRect]);

  // Debounced live autocomplete fetching (180ms) with stale-response cancellation
  useEffect(() => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    const query = value.trim();
    if (!focused || !query) {
      setSuggestions([]);
      setSelectedIndex(-1);
      return;
    }

    const currentReqId = ++reqIdRef.current;
    debounceRef.current = window.setTimeout(async () => {
      try {
        const list = await window.chromeGlass.omniboxSuggest(
          query,
          searchEngine,
          Boolean(activeTab?.isIncognito)
        );
        if (reqIdRef.current === currentReqId) {
          setSuggestions(list);
          setSelectedIndex(-1);
        }
      } catch {
        if (reqIdRef.current === currentReqId) {
          setSuggestions([]);
        }
      }
    }, 180);

    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [value, focused, searchEngine, activeTab?.isIncognito]);

  const closeDropdown = useCallback(() => {
    setSuggestions([]);
    setSelectedIndex(-1);
    setFocused(false);
    inputRef.current?.blur();
  }, [inputRef]);

  const executeSuggestion = useCallback(
    (item: OmniboxSuggestion) => {
      closeDropdown();
      if (item.kind === 'tab' && item.tabId) {
        onSwitchTab(item.tabId);
        return;
      }
      if (item.url) {
        onNavigate(item.url);
      } else if (item.query) {
        onNavigate(item.query);
      }
    },
    [closeDropdown, onNavigate, onSwitchTab]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
      executeSuggestion(suggestions[selectedIndex]);
      return;
    }
    if (!value.trim()) return;
    closeDropdown();
    onNavigate(value.trim());
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (suggestions.length > 0) {
        e.preventDefault();
        setSuggestions([]);
        setSelectedIndex(-1);
        setValue(typedTextRef.current);
      } else {
        closeDropdown();
      }
      return;
    }

    if (suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = selectedIndex < suggestions.length - 1 ? selectedIndex + 1 : 0;
      setSelectedIndex(next);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = selectedIndex > 0 ? selectedIndex - 1 : suggestions.length - 1;
      setSelectedIndex(prev);
    } else if (e.key === 'Tab') {
      const target = selectedIndex >= 0 ? suggestions[selectedIndex] : suggestions[0];
      if (target) {
        e.preventDefault();
        const fill = target.url || target.query || target.title;
        setValue(fill);
        typedTextRef.current = fill;
      }
    }
  };

  const renderSuggestionIcon = (item: OmniboxSuggestion) => {
    if (item.favicon) {
      return (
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
      );
    }
    switch (item.kind) {
      case 'url':
        return <Globe size={14} style={{ color: 'var(--cg-accent)', flexShrink: 0 }} />;
      case 'tab':
        return <ArrowRight size={14} style={{ color: '#34d399', flexShrink: 0 }} />;
      case 'bookmark':
        return <Star size={14} style={{ color: '#fbbf24', flexShrink: 0 }} />;
      case 'history':
        return <Clock size={14} style={{ color: 'var(--cg-text-muted)', flexShrink: 0 }} />;
      case 'search':
      default:
        return <Search size={14} style={{ color: 'var(--cg-text-muted)', flexShrink: 0 }} />;
    }
  };

  const secState = activeTab?.securityState ?? 'internal';
  const zoomPercent = Math.round((activeTab?.zoomFactor ?? 1) * 100);
  const engineName = SEARCH_ENGINES[searchEngine]?.name ?? 'Google';

  return (
    <>
      <form ref={formRef} className="address-bar" onSubmit={handleSubmit}>
        <span
          className={`address-security ${secState}`}
          title={
            secState === 'secure'
              ? 'Connection is secure (HTTPS)'
              : secState === 'insecure'
              ? 'Connection is not secure (HTTP)'
              : secState === 'local'
              ? 'Localhost'
              : 'Chrome Glass Internal Page'
          }
        >
          {secState === 'secure' ? (
            <Lock size={13} />
          ) : secState === 'insecure' ? (
            <AlertTriangle size={13} />
          ) : activeTab?.isInternal ? (
            <Sparkles size={13} />
          ) : (
            <Search size={13} />
          )}
        </span>

        <input
          ref={inputRef}
          type="text"
          className="address-input"
          value={value}
          placeholder={`Search ${engineName} or enter URL…`}
          onFocus={(e) => {
            setFocused(true);
            updateRect();
            e.currentTarget.select();
          }}
          onBlur={() => {
            // Short delay so mouseDown/click on dropdown item completes before closing
            window.setTimeout(() => {
              setFocused(false);
              setSuggestions([]);
              setSelectedIndex(-1);
              setValue(displayUrl);
            }, 140);
          }}
          onChange={(e) => {
            setValue(e.target.value);
            typedTextRef.current = e.target.value;
          }}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoComplete="off"
        />

        <div className="address-actions">
          <select
            className="address-engine-select"
            value={searchEngine}
            title="Active Search Engine"
            aria-label="Search Engine"
            onChange={(e) => onUpdateSearchEngine(e.target.value as SearchEngineId)}
          >
            {(Object.keys(SEARCH_ENGINES) as SearchEngineId[]).map((id) => (
              <option key={id} value={id}>
                {SEARCH_ENGINES[id].name}
              </option>
            ))}
          </select>

          {zoomPercent !== 100 && (
            <button
              type="button"
              className="zoom-pill"
              title="Click to reset zoom to 100%"
              onClick={onResetZoom}
            >
              {zoomPercent}%
            </button>
          )}

          {activeTab && !activeTab.isInternal && (
            <button
              type="button"
              className={`icon-btn ${isBookmarked ? 'active' : ''}`}
              style={{ width: 24, height: 24 }}
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
              onClick={onToggleBookmark}
            >
              <Star size={13} fill={isBookmarked ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      </form>

      {/* Omnibox Autocomplete Dropdown (Fixed layer above WebContentsView) */}
      {isDropdownOpen && dropdownRect && (
        <div
          className="omnibox-dropdown"
          role="listbox"
          style={{
            left: dropdownRect.left,
            top: dropdownRect.top,
            width: Math.max(320, dropdownRect.width),
          }}
        >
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
                executeSuggestion(item);
              }}
            >
              {renderSuggestionIcon(item)}
              <span className="omnibox-item-title">
                {renderHighlighted(item.title, value)}
              </span>
              {item.subtitle && (
                <span className="omnibox-item-subtitle">{item.subtitle}</span>
              )}
              <span className="omnibox-item-tag">
                {item.kind === 'tab'
                  ? 'Tab'
                  : item.kind === 'bookmark'
                  ? 'Bookmark'
                  : item.kind === 'history'
                  ? 'History'
                  : item.kind === 'url'
                  ? 'URL'
                  : engineName}
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
};
