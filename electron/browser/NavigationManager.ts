import { INTERNAL_URLS, SEARCH_ENGINES, SearchEngineId, SecurityState } from '../../shared/types';

const INTERNAL_URL_SET = new Set<string>(Object.values(INTERNAL_URLS));

export class NavigationManager {
  public isInternalUrl(url: string): boolean {
    if (!url) return true;
    return url.startsWith('chrome-glass://') || INTERNAL_URL_SET.has(url);
  }

  public resolveInput(rawInput: string, searchEngine: SearchEngineId): string {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return INTERNAL_URLS.NEWTAB;
    }

    if (trimmed.startsWith('chrome-glass://')) {
      return trimmed;
    }

    // Support chrome:// internal page aliases (e.g., chrome://history, chrome://settings)
    if (trimmed.startsWith('chrome://')) {
      const page = trimmed.slice('chrome://'.length).split(/[/?#]/)[0].toLowerCase();
      switch (page) {
        case 'history':
          return INTERNAL_URLS.HISTORY;
        case 'bookmarks':
          return INTERNAL_URLS.BOOKMARKS;
        case 'downloads':
          return INTERNAL_URLS.DOWNLOADS;
        case 'passwords':
          return INTERNAL_URLS.PASSWORDS;
        case 'extensions':
          return INTERNAL_URLS.EXTENSIONS;
        case 'settings':
          return INTERNAL_URLS.SETTINGS;
        case 'newtab':
          return INTERNAL_URLS.NEWTAB;
      }
    }

    // Already has a protocol
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
      return trimmed;
    }

    // localhost or IP with optional port
    if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/.*)?$/i.test(trimmed)) {
      return `http://${trimmed}`;
    }

    // Looks like a domain name (no spaces, contains a dot, valid TLD-ish suffix)
    if (!/\s/.test(trimmed) && /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(\/.*)?$/.test(trimmed)) {
      return `https://${trimmed}`;
    }

    // Otherwise treat as search query
    const engine = SEARCH_ENGINES[searchEngine] || SEARCH_ENGINES.google;
    return engine.searchUrl.replace('%s', encodeURIComponent(trimmed));
  }

  public getSecurityState(url: string): SecurityState {
    if (!url || this.isInternalUrl(url)) return 'internal';
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:') return 'secure';
      if (
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '::1'
      ) {
        return 'local';
      }
      return 'insecure';
    } catch {
      return 'insecure';
    }
  }

  public getInternalTitle(url: string): string {
    switch (url) {
      case INTERNAL_URLS.NEWTAB:
        return 'New Tab';
      case INTERNAL_URLS.HISTORY:
        return 'History';
      case INTERNAL_URLS.BOOKMARKS:
        return 'Bookmarks';
      case INTERNAL_URLS.DOWNLOADS:
        return 'Downloads';
      case INTERNAL_URLS.PASSWORDS:
        return 'Password Manager';
      case INTERNAL_URLS.EXTENSIONS:
        return 'Extensions';
      case INTERNAL_URLS.SETTINGS:
        return 'Settings';
      default:
        return 'Chrome Glass';
    }
  }
}
