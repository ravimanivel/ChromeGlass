import fs from 'fs';
import os from 'os';
import path from 'path';
import { app, BrowserWindow, BrowserWindowConstructorOptions, WebContents, WebContentsView } from 'electron';
import {
  BrowserSettings,
  TransparencyDiagnostics,
  TransparencyMode,
  TransparencySettings,
} from '../../shared/types';
import { isGoogleAuthUrl } from './PopupManager';

function isWindows11Build(): boolean {
  if (process.platform !== 'win32') return false;
  const parts = os.release().split('.');
  const major = Number(parts[0] || 0);
  const build = Number(parts[2] || 0);
  return major >= 10 && build >= 22000;
}

export class TransparencyEngine {
  private injectedCssKeys = new WeakMap<WebContents, string>();
  private activeMode: TransparencyMode = 'true-alpha';
  private hardwareAccelerationEnabled = true;

  public setHardwareAccelerationState(enabled: boolean): void {
    this.hardwareAccelerationEnabled = enabled;
  }

  public getActiveMode(): TransparencyMode {
    return this.activeMode;
  }

  public getWindowOptions(
    settings: BrowserSettings,
    preloadPath: string,
    bounds?: { x?: number; y?: number; width: number; height: number }
  ): BrowserWindowConstructorOptions {
    const mode = settings.transparency.mode;
    this.activeMode = mode;
    const isWin11 = isWindows11Build();

    const iconCandidates = [
      path.join(app.getAppPath(), 'build', 'icon.ico'),
      path.join(app.getAppPath(), 'build', 'icon.png'),
      path.join(app.getAppPath(), 'dist', 'icon.png'),
    ];
    const resolvedIcon = iconCandidates.find((p) => fs.existsSync(p));

    const base: BrowserWindowConstructorOptions = {
      width: bounds?.width ?? 1320,
      height: bounds?.height ?? 860,
      x: bounds?.x,
      y: bounds?.y,
      minWidth: 720,
      minHeight: 480,
      icon: resolvedIcon,
      frame: false,
      show: false,
      resizable: true,
      maximizable: true,
      minimizable: true,
      fullscreenable: true,
      roundedCorners: true,
      autoHideMenuBar: true,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        devTools: true,
      },
    };

    if (mode === 'true-alpha') {
      return {
        ...base,
        transparent: true,
        backgroundColor: '#00000000',
        hasShadow: false,
      };
    }

    if ((mode === 'dwm-acrylic' || mode === 'dwm-mica') && isWin11) {
      return {
        ...base,
        transparent: false,
        backgroundColor: '#00000000',
        backgroundMaterial: mode === 'dwm-acrylic' ? 'acrylic' : 'mica',
      };
    }

    // Fallback glass mode (or non-Win11 fallback for DWM materials)
    return {
      ...base,
      transparent: false,
      backgroundColor: settings.theme === 'light' ? '#eef2f7' : '#0f131a',
    };
  }

  public attachWindowLifecycleGuards(win: BrowserWindow, getSettings: () => BrowserSettings): void {
    const reapplyMaterial = () => {
      if (win.isDestroyed()) return;
      const mode = getSettings().transparency.mode;
      if (isWindows11Build() && (mode === 'dwm-acrylic' || mode === 'dwm-mica')) {
        try {
          win.setBackgroundMaterial(mode === 'dwm-acrylic' ? 'acrylic' : 'mica');
        } catch {
          // Ignore if unsupported
        }
      }
    };

    win.on('maximize', reapplyMaterial);
    win.on('unmaximize', reapplyMaterial);
    win.on('restore', reapplyMaterial);
    win.on('show', () => {
      this.applyWindowOpacity(win, getSettings().transparency);
      reapplyMaterial();
    });
  }

  public applyWindowOpacity(win: BrowserWindow, transparency: TransparencySettings): void {
    if (win.isDestroyed()) return;
    const clamped = Math.max(0.4, Math.min(1.0, transparency.windowOpacity));
    try {
      win.setOpacity(clamped);
    } catch (err) {
      console.error('[TransparencyEngine] Failed to set window opacity:', err);
    }
  }

  public configureWebContentsView(view: WebContentsView, settings?: BrowserSettings): void {
    // LAYER 3 SEPARATION & CLEARTYPE SHARPNESS:
    // When webpage transparency is disabled OR readabilityMode is active, use an OPAQUE
    // backing surface (#ffffffff) so Chromium/Skia enables full native Windows ClearType
    // LCD subpixel font rendering and zero wallpaper bleeds through Gmail/ERP/tables.
    // Only use alpha-transparent (#00000000) when webpage transparency is explicitly enabled.
    const enableAlphaSurface = Boolean(
      settings?.transparency.webpageTransparency && !settings?.transparency.readabilityMode
    );
    try {
      view.setBackgroundColor(enableAlphaSurface ? '#00000000' : '#ffffffff');
    } catch (err) {
      console.error('[TransparencyEngine] Failed to set WebContentsView background:', err);
    }
  }

  public async applyWebpageTransparency(
    webContents: WebContents,
    settings: BrowserSettings
  ): Promise<void> {
    if (webContents.isDestroyed()) return;
    const { transparency, theme } = settings;

    // Remove previously injected CSS cleanly
    const existingKey = this.injectedCssKeys.get(webContents);
    if (existingKey) {
      try {
        await webContents.removeInsertedCSS(existingKey);
      } catch {
        // Ignore if page navigated away
      }
      this.injectedCssKeys.delete(webContents);
    }

    // Cleanup any dynamic inline overrides when webpage transparency is OFF, Readability Mode is ON,
    // or on Google Authentication pages (must always render with native opaque readability).
    const currentUrl = webContents.getURL();
    const shouldApplyWebpageGlass =
      !isGoogleAuthUrl(currentUrl) &&
      transparency.webpageTransparency &&
      !transparency.readabilityMode &&
      transparency.webpageGlassMode !== 'native-only';

    if (!shouldApplyWebpageGlass) {
      try {
        await webContents.executeJavaScript(`
          (() => {
            if (window.__chromeGlassCleanup) {
              window.__chromeGlassCleanup();
            }
          })();
        `);
      } catch {
        // Page may not be ready
      }
      return;
    }

    const alpha = Math.max(0.15, Math.min(0.96, transparency.webpageOpacity));
    const isLight = theme === 'light';
    const isAggressive = transparency.webpageGlassMode === 'aggressive';
    const tintRgb = isLight ? '250, 252, 255' : '16, 20, 30';
    const contrastFloor = transparency.textContrastEnhancement ? 0.72 : 0.35;
    const surfaceAlpha = isAggressive
      ? Math.max(0.18, alpha)
      : Math.min(0.96, Math.max(contrastFloor, alpha + 0.14));
    const blurPx = Math.max(0, Math.min(24, transparency.webpageGlassBlur || 0));

    // IMPORTANT: Never inject text-shadow on body (causes doubled/blurry fonts),
    // never apply opacity to text containers, and never apply backdrop-filter to inputs/tables/text.
    const css = `
      html {
        background: transparent !important;
        background-color: transparent !important;
      }
      body {
        background-color: rgba(${tintRgb}, ${alpha.toFixed(3)}) !important;
        ${blurPx > 0 ? `backdrop-filter: blur(${blurPx}px);` : ''}
      }
      /* Keep media, canvases, SVGs, tables, and form controls crisp and readable */
      img, video, canvas, picture, svg, iframe {
        opacity: 1 !important;
      }
    `;

    try {
      const key = await webContents.insertCSS(css, { cssOrigin: 'user' });
      this.injectedCssKeys.set(webContents, key);
    } catch {
      // Ignore if navigation is mid-flight
    }

    // Smart DOM background glassifier: gently converts only top-level neutral shell wrappers
    // while strictly protecting tables, forms, inputs, buttons, dialogs, and text readability.
    const helperScript = `
      (() => {
        const CONFIG = {
          alpha: ${alpha.toFixed(3)},
          surfaceAlpha: ${surfaceAlpha.toFixed(3)},
          aggressive: ${isAggressive ? 'true' : 'false'},
        };

        const ATTR = 'data-cg-glass';
        const ORIG = 'data-cg-orig-bg';

        function parseRgba(str) {
          if (!str || str === 'transparent' || str === 'rgba(0, 0, 0, 0)') return null;
          const m = str.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
          if (!m) return null;
          return {
            r: Number(m[1]),
            g: Number(m[2]),
            b: Number(m[3]),
            a: m[4] === undefined ? 1 : Number(m[4]),
          };
        }

        function isNeutralSurface(c) {
          const max = Math.max(c.r, c.g, c.b);
          const min = Math.min(c.r, c.g, c.b);
          return (max - min) <= 24;
        }

        function shouldProcess(el) {
          if (!el || el.nodeType !== 1) return false;
          const tag = el.tagName;
          if (
            tag === 'IMG' || tag === 'VIDEO' || tag === 'CANVAS' || tag === 'SVG' ||
            tag === 'PICTURE' || tag === 'IFRAME' || tag === 'BUTTON' || tag === 'INPUT' ||
            tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'SCRIPT' || tag === 'STYLE' ||
            tag === 'TABLE' || tag === 'THEAD' || tag === 'TBODY' || tag === 'TR' ||
            tag === 'TD' || tag === 'TH' || tag === 'FORM'
          ) {
            return false;
          }
          const role = el.getAttribute('role');
          if (role === 'table' || role === 'grid' || role === 'dialog' || role === 'menu' || role === 'listbox') {
            return false;
          }
          return true;
        }

        function processElement(el) {
          if (!shouldProcess(el)) return;
          const style = window.getComputedStyle(el);
          if (style.backgroundImage && style.backgroundImage !== 'none') return;
          const parsed = parseRgba(style.backgroundColor);
          if (!parsed || parsed.a < 0.9) return;

          const rect = el.getBoundingClientRect();
          const vw = window.innerWidth || 1280;
          const isLargeWrapper = rect.width >= vw * 0.6 && rect.height >= 120;

          if (!CONFIG.aggressive && !isLargeWrapper) return;
          if (!CONFIG.aggressive && !isNeutralSurface(parsed)) return;

          if (!el.hasAttribute(ORIG)) {
            el.setAttribute(ORIG, el.style.backgroundColor || '');
          }
          const targetAlpha = isLargeWrapper ? CONFIG.alpha : CONFIG.surfaceAlpha;
          el.style.setProperty(
            'background-color',
            'rgba(' + parsed.r + ',' + parsed.g + ',' + parsed.b + ',' + targetAlpha + ')',
            'important'
          );
          el.setAttribute(ATTR, '1');
        }

        function scan() {
          if (!document.body) return;
          const candidates = document.querySelectorAll(
            CONFIG.aggressive
              ? 'body > div, main, section, article, header, nav, footer, aside, [role="main"], [role="contentinfo"]'
              : 'body > div, body > main, body > section, footer, [role="contentinfo"], .L3eUgb, .o3j99, .c93Gbe, #searchform, #cnt, #appbar, #top_nav, #content, #main, .mw-page-container'
          );
          const limit = Math.min(candidates.length, CONFIG.aggressive ? 160 : 80);
          for (let i = 0; i < limit; i++) {
            processElement(candidates[i]);
          }
        }

        if (window.__chromeGlassCleanup) {
          window.__chromeGlassCleanup();
        }

        scan();
        let rafId = null;
        const observer = new MutationObserver(() => {
          if (rafId) return;
          rafId = requestAnimationFrame(() => {
            rafId = null;
            scan();
          });
        });

        if (document.body) {
          observer.observe(document.body, { childList: true, subtree: true });
        }

        window.__chromeGlassCleanup = () => {
          observer.disconnect();
          if (rafId) cancelAnimationFrame(rafId);
          document.querySelectorAll('[' + ATTR + ']').forEach((el) => {
            const orig = el.getAttribute(ORIG);
            if (orig) {
              el.style.backgroundColor = orig;
            } else {
              el.style.removeProperty('background-color');
            }
            el.removeAttribute(ATTR);
            el.removeAttribute(ORIG);
          });
        };
      })();
    `;

    try {
      await webContents.executeJavaScript(helperScript, true);
    } catch {
      // Ignore execution errors on restricted/unloaded frames
    }
  }

  public getDiagnostics(win: BrowserWindow | null): TransparencyDiagnostics {
    const isWin11 = isWindows11Build();
    const isTrueAlpha = this.activeMode === 'true-alpha';
    const backgroundMaterialActive =
      isWin11 && (this.activeMode === 'dwm-acrylic' || this.activeMode === 'dwm-mica')
        ? this.activeMode.replace('dwm-', '')
        : 'none';

    return {
      platform: process.platform,
      osRelease: os.release(),
      isWindows11: isWin11,
      electronVersion: process.versions.electron || 'unknown',
      chromiumVersion: process.versions.chrome || 'unknown',
      activeMode: this.activeMode,
      hardwareAccelerationEnabled: this.hardwareAccelerationEnabled,
      windowTransparentFlag: isTrueAlpha && !!win && !win.isDestroyed(),
      backgroundMaterialActive,
      webContentsViewAlphaSupported: isTrueAlpha || backgroundMaterialActive !== 'none',
    };
  }
}
