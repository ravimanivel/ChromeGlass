import crypto from 'crypto';
import { safeStorage, WebContents } from 'electron';
import {
  PasswordEntry,
  PasswordPromptPayload,
  PasswordSaveInput,
} from '../../shared/types';
import { DataStore, StoredPasswordRecord } from '../store/DataStore';
import { isGoogleAuthUrl } from './PopupManager';

function normalizeOriginAndSite(rawUrl: string, fallbackSiteName?: string): {
  origin: string;
  url: string;
  siteName: string;
} {
  let normalizedUrl = rawUrl.trim();
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }
  try {
    const parsed = new URL(normalizedUrl);
    const host = parsed.hostname.replace(/^www\./i, '');
    return {
      origin: parsed.origin,
      url: parsed.href,
      siteName: fallbackSiteName?.trim() || host || parsed.origin,
    };
  } catch {
    return {
      origin: normalizedUrl,
      url: normalizedUrl,
      siteName: fallbackSiteName?.trim() || normalizedUrl,
    };
  }
}

function evaluateStrength(password: string): 'weak' | 'fair' | 'strong' {
  if (!password || password.length < 8) return 'weak';
  let score = 0;
  if (password.length >= 12) score += 2;
  else if (password.length >= 8) score += 1;
  if (/[a-z]/.test(password)) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;
  if (score >= 5) return 'strong';
  if (score >= 3) return 'fair';
  return 'weak';
}

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

export class PasswordManager {
  private store: DataStore;
  private onPasswordsChanged: () => void;
  private sessionCaptureToken: string;

  constructor(store: DataStore, onPasswordsChanged: () => void) {
    this.store = store;
    this.onPasswordsChanged = onPasswordsChanged;
    this.sessionCaptureToken = `__CG_PWM_${crypto.randomBytes(12).toString('hex')}__`;
  }

  private encryptPassword(plain: string): string {
    try {
      if (safeStorage.isEncryptionAvailable()) {
        return `dpapi:${safeStorage.encryptString(plain).toString('base64')}`;
      }
    } catch (err) {
      console.error('[PasswordManager] safeStorage encrypt failed, using fallback:', err);
    }
    return `b64:${Buffer.from(plain, 'utf-8').toString('base64')}`;
  }

  private decryptPassword(cipher: string): string {
    try {
      if (cipher.startsWith('dpapi:')) {
        const buf = Buffer.from(cipher.slice(6), 'base64');
        return safeStorage.decryptString(buf);
      }
      if (cipher.startsWith('b64:')) {
        return Buffer.from(cipher.slice(4), 'base64').toString('utf-8');
      }
    } catch (err) {
      console.error('[PasswordManager] Failed to decrypt password:', err);
    }
    return '';
  }

  private toPublicEntries(records: StoredPasswordRecord[]): PasswordEntry[] {
    // Detect reused passwords across different entries
    const counts = new Map<string, number>();
    const decryptedMap = new Map<string, string>();
    for (const rec of records) {
      const plain = this.decryptPassword(rec.passwordCipher);
      decryptedMap.set(rec.id, plain);
      if (plain) {
        counts.set(plain, (counts.get(plain) ?? 0) + 1);
      }
    }

    return records.map((rec) => {
      const plain = decryptedMap.get(rec.id) ?? '';
      return {
        id: rec.id,
        origin: rec.origin,
        url: rec.url,
        siteName: rec.siteName,
        username: rec.username,
        note: rec.note,
        favicon: rec.favicon ?? null,
        passwordLength: plain.length || rec.passwordLength,
        strength: evaluateStrength(plain),
        reused: plain.length > 0 && (counts.get(plain) ?? 0) > 1,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
      };
    });
  }

  public list(query?: string): PasswordEntry[] {
    const all = this.toPublicEntries(this.store.getRawPasswords());
    if (!query || !query.trim()) return all;
    const q = query.trim().toLowerCase();
    return all.filter(
      (p) =>
        p.siteName.toLowerCase().includes(q) ||
        p.url.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        (p.note && p.note.toLowerCase().includes(q))
    );
  }

  public listForUrl(rawUrl: string): PasswordEntry[] {
    if (!rawUrl || rawUrl.startsWith('chrome-glass://')) return [];
    let targetHost = '';
    let targetOrigin = '';
    try {
      const parsed = new URL(rawUrl);
      targetOrigin = parsed.origin;
      targetHost = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      return [];
    }

    const matching = this.store.getRawPasswords().filter((rec) => {
      if (rec.origin === targetOrigin) return true;
      try {
        const recHost = new URL(rec.url).hostname.replace(/^www\./i, '').toLowerCase();
        return recHost === targetHost;
      } catch {
        return false;
      }
    });

    return this.toPublicEntries(matching);
  }

  public reveal(id: string): string | null {
    const found = this.store.getRawPasswords().find((p) => p.id === id);
    if (!found) return null;
    return this.decryptPassword(found.passwordCipher);
  }

  public save(input: PasswordSaveInput): PasswordEntry {
    const { origin, url, siteName } = normalizeOriginAndSite(input.url, input.siteName);
    const username = input.username.trim();
    const password = input.password;
    const now = Date.now();

    const existingList = this.store.getRawPasswords();
    const existing = input.id
      ? existingList.find((p) => p.id === input.id)
      : existingList.find(
          (p) =>
            p.origin === origin && p.username.toLowerCase() === username.toLowerCase()
        );

    const record: StoredPasswordRecord = {
      id: existing?.id ?? `pwd-${now}-${crypto.randomBytes(4).toString('hex')}`,
      origin,
      url,
      siteName: input.siteName?.trim() || existing?.siteName || siteName,
      username,
      passwordCipher: this.encryptPassword(password),
      passwordLength: password.length,
      note: input.note !== undefined ? input.note.trim() : existing?.note,
      favicon: input.favicon !== undefined ? input.favicon : existing?.favicon ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    this.store.upsertRawPassword(record);
    this.onPasswordsChanged();
    return this.toPublicEntries(this.store.getRawPasswords()).find((p) => p.id === record.id)!;
  }

  public delete(id: string): void {
    this.store.deleteRawPassword(id);
    this.onPasswordsChanged();
  }

  public clearAll(): void {
    this.store.clearRawPasswords();
    this.onPasswordsChanged();
  }

  public generatePassword(length = 16): string {
    const safeLen = Math.max(8, Math.min(64, Math.round(length)));
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const digits = '23456789';
    const symbols = '!@#$%^&*()-_=+[]{}';
    const all = lower + upper + digits + symbols;

    const pick = (charset: string) => charset[crypto.randomInt(0, charset.length)];
    const chars = [pick(lower), pick(upper), pick(digits), pick(symbols)];
    while (chars.length < safeLen) {
      chars.push(pick(all));
    }
    // Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  }

  public exportCsv(): string {
    const header = 'name,url,username,password,note';
    const rows = this.store.getRawPasswords().map((rec) => {
      const plain = this.decryptPassword(rec.passwordCipher);
      return [
        escapeCsvField(rec.siteName),
        escapeCsvField(rec.url),
        escapeCsvField(rec.username),
        escapeCsvField(plain),
        escapeCsvField(rec.note || ''),
      ].join(',');
    });
    return [header, ...rows].join('\n');
  }

  public importCsv(csvText: string): { imported: number; skipped: number } {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return { imported: 0, skipped: 0 };

    const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
    const idxName = headers.indexOf('name');
    const idxUrl = headers.indexOf('url');
    const idxUser = headers.indexOf('username');
    const idxPass = headers.indexOf('password');
    const idxNote = headers.indexOf('note');

    if (idxUrl === -1 || idxPass === -1) {
      return { imported: 0, skipped: lines.length - 1 };
    }

    let imported = 0;
    let skipped = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const url = (cols[idxUrl] || '').trim();
      const password = cols[idxPass] || '';
      const username = idxUser >= 0 ? (cols[idxUser] || '').trim() : '';
      const siteName = idxName >= 0 ? (cols[idxName] || '').trim() : '';
      const note = idxNote >= 0 ? (cols[idxNote] || '').trim() : '';

      if (!url || !password) {
        skipped++;
        continue;
      }

      this.save({ url, siteName, username, password, note });
      imported++;
    }

    return { imported, skipped };
  }

  public async autofillInWebContents(webContents: WebContents, id: string): Promise<boolean> {
    if (webContents.isDestroyed()) return false;
    const rec = this.store.getRawPasswords().find((p) => p.id === id);
    if (!rec) return false;
    const password = this.decryptPassword(rec.passwordCipher);
    const username = rec.username;

    const script = `
      (() => {
        const username = ${JSON.stringify(username)};
        const password = ${JSON.stringify(password)};

        function setNativeValue(el, value) {
          if (!el) return false;
          const proto = Object.getPrototypeOf(el);
          const desc = Object.getOwnPropertyDescriptor(proto, 'value')
            || Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          if (desc && desc.set) {
            desc.set.call(el, value);
          } else {
            el.value = value;
          }
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }

        function isVisible(el) {
          if (!el) return false;
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
        }

        const pwInputs = Array.from(document.querySelectorAll('input[type="password"]')).filter(isVisible);
        const pwInput = pwInputs[0] || document.querySelector('input[type="password"]');

        let userInput = null;
        const container = (pwInput && pwInput.form) || document;
        const userCandidates = Array.from(
          container.querySelectorAll(
            'input[type="email"], input[type="text"], input[name*="user" i], input[name*="email" i], input[name*="login" i], input[autocomplete="username"], input:not([type])'
          )
        ).filter((el) => isVisible(el) && el !== pwInput && !el.disabled && !el.readOnly);

        if (pwInput && userCandidates.length > 0) {
          // Prefer the visible username/email input immediately preceding the password field
          const allInputs = Array.from(container.querySelectorAll('input')).filter(isVisible);
          const pwIdx = allInputs.indexOf(pwInput);
          for (let i = pwIdx - 1; i >= 0; i--) {
            if (userCandidates.includes(allInputs[i])) {
              userInput = allInputs[i];
              break;
            }
          }
        }
        if (!userInput && userCandidates.length > 0) {
          userInput = userCandidates[0];
        }

        let filled = false;
        if (userInput && username) {
          setNativeValue(userInput, username);
          filled = true;
        }
        if (pwInput && password) {
          setNativeValue(pwInput, password);
          filled = true;
        }
        return filled;
      })();
    `;

    try {
      const filled = await webContents.executeJavaScript(script, true);
      return Boolean(filled);
    } catch {
      return false;
    }
  }

  public async fillGeneratedPasswordInWebContents(
    webContents: WebContents,
    generated: string
  ): Promise<boolean> {
    if (webContents.isDestroyed()) return false;
    const script = `
      (() => {
        const value = ${JSON.stringify(generated)};
        const active = document.activeElement;
        let target = active && active.tagName === 'INPUT' ? active : document.querySelector('input[type="password"]');
        if (!target) return false;
        const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        if (desc && desc.set) desc.set.call(target, value);
        else target.value = value;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })();
    `;
    try {
      return Boolean(await webContents.executeJavaScript(script, true));
    } catch {
      return false;
    }
  }

  public attachLoginCapture(
    webContents: WebContents,
    isIncognito: boolean,
    getFavicon: () => string | null,
    onPrompt: (payload: PasswordPromptPayload) => void
  ): void {
    if (isIncognito) return;

    const token = this.sessionCaptureToken;

    webContents.on('console-message', (_event, _level, message) => {
      if (!message.startsWith(token)) return;
      const settings = this.store.getSettings();
      if (!settings.offerToSavePasswords) return;

      try {
        const raw = JSON.parse(message.slice(token.length)) as {
          url?: string;
          username?: string;
          password?: string;
        };
        if (!raw.url || !raw.password || raw.password.length < 2) return;

        const { origin, url, siteName } = normalizeOriginAndSite(raw.url);
        const username = (raw.username || '').trim();
        const password = raw.password;

        // Check if already saved with exact same credentials
        const existingList = this.store.getRawPasswords();
        const existing = existingList.find(
          (p) =>
            p.origin === origin && p.username.toLowerCase() === username.toLowerCase()
        );

        if (existing) {
          const existingPlain = this.decryptPassword(existing.passwordCipher);
          if (existingPlain === password) {
            return; // Already saved identically
          }
          onPrompt({
            origin,
            url,
            siteName: existing.siteName || siteName,
            username,
            password,
            favicon: getFavicon(),
            isUpdate: true,
            existingId: existing.id,
          });
          return;
        }

        onPrompt({
          origin,
          url,
          siteName,
          username,
          password,
          favicon: getFavicon(),
          isUpdate: false,
        });
      } catch {
        // Ignore malformed capture
      }
    });

    const injectDetector = async () => {
      if (webContents.isDestroyed()) return;
      const currentUrl = webContents.getURL();
      // Never intercept or capture credentials on Google authentication pages
      if (!currentUrl || !/^https?:\/\//i.test(currentUrl) || isGoogleAuthUrl(currentUrl)) return;

      const script = `
        (() => {
          if (window.__cgPwdDetectorInstalled) return;
          window.__cgPwdDetectorInstalled = true;
          const TOKEN = ${JSON.stringify(token)};
          let lastSent = '';

          function findCredentials(root) {
            const scope = root && root.querySelectorAll ? root : document;
            const pwInputs = Array.from(scope.querySelectorAll('input[type="password"]'))
              .filter((el) => el.value && el.value.length > 0);
            if (pwInputs.length === 0) return null;
            const pwEl = pwInputs[0];
            const form = pwEl.form || scope;
            const candidates = Array.from(
              form.querySelectorAll(
                'input[type="email"], input[type="text"], input[name*="user" i], input[name*="email" i], input[name*="login" i], input[autocomplete="username"], input:not([type])'
              )
            ).filter((el) => el !== pwEl && el.value && el.value.trim().length > 0);

            const username = candidates.length > 0 ? candidates[0].value.trim() : '';
            return {
              url: window.location.href,
              username,
              password: pwEl.value,
            };
          }

          function emitCapture(root) {
            const creds = findCredentials(root);
            if (!creds || !creds.password) return;
            const sig = creds.url + '|' + creds.username + '|' + creds.password;
            if (sig === lastSent) return;
            lastSent = sig;
            console.debug(TOKEN + JSON.stringify(creds));
          }

          document.addEventListener('submit', (e) => {
            emitCapture(e.target);
          }, true);

          document.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') {
              const t = e.target;
              if (t.type === 'password') {
                emitCapture(t.form || document);
              }
            }
          }, true);

          document.addEventListener('click', (e) => {
            const btn = e.target && e.target.closest ? e.target.closest('button, input[type="submit"], [role="button"]') : null;
            if (!btn) return;
            const scope = btn.form || document;
            if (scope.querySelector && scope.querySelector('input[type="password"]')) {
              emitCapture(scope);
            }
          }, true);
        })();
      `;

      try {
        await webContents.executeJavaScript(script, true);
      } catch {
        // Ignore on restricted frames
      }

      // Optional auto-fill when enabled and single matching credential exists
      if (this.store.getSettings().autoFillPasswords) {
        const matches = this.listForUrl(currentUrl);
        if (matches.length === 1) {
          setTimeout(() => {
            if (!webContents.isDestroyed()) {
              this.autofillInWebContents(webContents, matches[0].id);
            }
          }, 400);
        }
      }
    };

    webContents.on('did-finish-load', injectDetector);
  }
}
