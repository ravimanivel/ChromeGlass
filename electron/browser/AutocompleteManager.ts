import { net } from 'electron';
import {
  OmniboxSuggestion,
  SEARCH_ENGINES,
  SearchEngineId,
  TabInfo,
} from '../../shared/types';
import { DataStore } from '../store/DataStore';

function looksLikeDomainOrUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (/^(https?:\/\/|chrome:\/\/|chrome-glass:\/\/)/i.test(trimmed)) return true;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(trimmed)) return true;
  return /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(\/.*)?$/.test(trimmed);
}

function normalizeUrlPreview(input: string): string {
  const trimmed = input.trim();
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) return trimmed;
  if (/^(localhost|127\.0\.0\.1)/i.test(trimmed)) return `http://${trimmed}`;
  return `https://${trimmed}`;
}

function hasSensitivePattern(input: string): boolean {
  // Never send URLs with embedded credentials or local file paths to remote suggest endpoints
  if (/^file:\/\//i.test(input)) return true;
  if (/^chrome(-glass)?:\/\//i.test(input)) return true;
  if (/https?:\/\/[^/\s]+:[^/\s]+@/i.test(input)) return true;
  return false;
}

function buildSuggestUrl(engine: SearchEngineId, query: string): string {
  const encoded = encodeURIComponent(query);
  switch (engine) {
    case 'bing':
      return `https://api.bing.com/osjson.aspx?query=${encoded}`;
    case 'duckduckgo':
      return `https://duckduckgo.com/ac/?q=${encoded}&type=list`;
    case 'brave':
      return `https://search.brave.com/api/suggest?q=${encoded}`;
    case 'google':
    default:
      return `https://suggestqueries.google.com/complete/search?client=firefox&q=${encoded}`;
  }
}

export class AutocompleteManager {
  private store: DataStore;
  private getOpenTabs: () => TabInfo[];
  private activeAbort: AbortController | null = null;

  constructor(store: DataStore, getOpenTabs: () => TabInfo[]) {
    this.store = store;
    this.getOpenTabs = getOpenTabs;
  }

  public async getSuggestions(
    rawQuery: string,
    engineOverride?: SearchEngineId,
    isIncognito = false
  ): Promise<OmniboxSuggestion[]> {
    const query = rawQuery.trim();
    if (!query) return [];

    // Cancel any in-flight remote autocomplete request
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }

    const qLower = query.toLowerCase();
    const engine: SearchEngineId = engineOverride || this.store.getSettings().searchEngine || 'google';
    const engineName = SEARCH_ENGINES[engine]?.name ?? 'Google';

    const results: OmniboxSuggestion[] = [];
    const seenKeys = new Set<string>();

    const addUnique = (item: OmniboxSuggestion, key: string) => {
      const norm = key.toLowerCase();
      if (seenKeys.has(norm)) return;
      seenKeys.add(norm);
      results.push(item);
    };

    // 1. Direct URL match
    if (looksLikeDomainOrUrl(query)) {
      const fullUrl = normalizeUrlPreview(query);
      addUnique(
        {
          id: `url-${fullUrl}`,
          kind: 'url',
          title: fullUrl,
          subtitle: 'Go to website',
          url: fullUrl,
        },
        `url:${fullUrl}`
      );
    }

    // 2. Open tabs match (non-incognito or same incognito context)
    const openTabs = this.getOpenTabs().filter(
      (t) =>
        !t.isInternal &&
        t.isIncognito === isIncognito &&
        ((t.title || '').toLowerCase().includes(qLower) || (t.url || '').toLowerCase().includes(qLower))
    );
    for (const tab of openTabs.slice(0, 2)) {
      addUnique(
        {
          id: `tab-${tab.id}`,
          kind: 'tab',
          title: tab.title || tab.url,
          subtitle: `Switch to tab • ${tab.url}`,
          url: tab.url,
          tabId: tab.id,
          favicon: tab.favicon,
        },
        `url:${tab.url}`
      );
    }

    // 3. Bookmarks match
    const bookmarks = this.store
      .getBookmarks()
      .filter(
        (b) =>
          b.title.toLowerCase().includes(qLower) || b.url.toLowerCase().includes(qLower)
      )
      .slice(0, 3);
    for (const bm of bookmarks) {
      addUnique(
        {
          id: `bm-${bm.id}`,
          kind: 'bookmark',
          title: bm.title,
          subtitle: bm.url,
          url: bm.url,
          favicon: bm.favicon,
        },
        `url:${bm.url}`
      );
    }

    // 4. Browsing History & Frequently Visited (skip in incognito for privacy)
    if (!isIncognito) {
      const historyMatches = this.store.getHistory(query);
      // Rank by frequency + recency
      const freq = new Map<string, number>();
      for (const h of historyMatches) {
        freq.set(h.url, (freq.get(h.url) ?? 0) + 1);
      }
      const uniqueHistory: typeof historyMatches = [];
      const seenHistUrl = new Set<string>();
      for (const h of historyMatches) {
        if (seenHistUrl.has(h.url)) continue;
        seenHistUrl.add(h.url);
        uniqueHistory.push(h);
      }
      uniqueHistory.sort((a, b) => {
        const aHost = a.url.replace(/^https?:\/\/(www\.)?/i, '').toLowerCase();
        const bHost = b.url.replace(/^https?:\/\/(www\.)?/i, '').toLowerCase();
        const aStarts = aHost.startsWith(qLower) ? 1 : 0;
        const bStarts = bHost.startsWith(qLower) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
        return (freq.get(b.url) ?? 0) - (freq.get(a.url) ?? 0) || b.visitedAt - a.visitedAt;
      });

      for (const h of uniqueHistory.slice(0, 3)) {
        addUnique(
          {
            id: `hist-${h.id}`,
            kind: 'history',
            title: h.title || h.url,
            subtitle: h.url,
            url: h.url,
            favicon: h.favicon,
          },
          `url:${h.url}`
        );
      }
    }

    // 5. Live Search Engine Autocomplete (skipped for sensitive URLs / incognito privacy)
    if (!isIncognito && !hasSensitivePattern(query) && query.length <= 180) {
      const controller = new AbortController();
      this.activeAbort = controller;
      const timeout = setTimeout(() => controller.abort(), 2200);

      try {
        const endpoint = buildSuggestUrl(engine, query);
        const response = await net.fetch(endpoint, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
          },
        });
        if (response.ok) {
          const payload = (await response.json()) as unknown;
          if (Array.isArray(payload) && Array.isArray(payload[1])) {
            const suggestions = (payload[1] as unknown[])
              .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
              .slice(0, 6);

            for (const text of suggestions) {
              addUnique(
                {
                  id: `search-${engine}-${text}`,
                  kind: 'search',
                  title: text,
                  subtitle: `${engineName} Search`,
                  query: text,
                },
                `search:${text}`
              );
            }
          }
        }
      } catch {
        // Offline, aborted, or endpoint error — gracefully fall back to local + direct search
      } finally {
        clearTimeout(timeout);
        if (this.activeAbort === controller) {
          this.activeAbort = null;
        }
      }
    }

    // Ensure at least a direct search action is always available
    if (!looksLikeDomainOrUrl(query)) {
      addUnique(
        {
          id: `search-direct-${query}`,
          kind: 'search',
          title: query,
          subtitle: `Search ${engineName}`,
          query,
        },
        `search:${query}`
      );
    }

    return results.slice(0, 9);
  }
}
