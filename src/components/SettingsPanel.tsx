import React from 'react';
import { AlertTriangle, Layers, Sparkles, X } from 'lucide-react';
import {
  BrowserSettings,
  GlassPreset,
  TransparencyDiagnostics,
  TransparencyMode,
  TransparencySettings,
  WebpageGlassMode,
} from '../../shared/types';

interface SettingsPanelProps {
  settings: BrowserSettings;
  diagnostics: TransparencyDiagnostics | null;
  transparencyQuantity: number;
  onChangeTransparencyQuantity: (quantity: number) => void;
  onUpdateTransparency: (partial: Partial<TransparencySettings>) => void;
  onSwitchMode: (mode: TransparencyMode) => void;
  onUpdateTheme: (theme: 'dark' | 'light') => void;
  onClose: () => void;
}

const PRESETS: Record<
  Exclude<GlassPreset, 'custom'>,
  { label: string; desc: string; values: Partial<TransparencySettings> }
> = {
  normal: {
    label: 'Normal Mode',
    desc: 'Opaque readable webpages, transparent glass browser frame',
    values: {
      preset: 'normal',
      windowOpacity: 1.0,
      toolbarOpacity: 0.42,
      glassBlur: 18,
      webpageTransparency: false,
      webpageOpacity: 0.85,
      webpageGlassBlur: 0,
      webpageGlassMode: 'smart',
      textContrastEnhancement: true,
      readabilityMode: true,
    },
  },
  glass: {
    label: 'Glass Mode',
    desc: 'Translucent toolbar & subtly translucent webpage shells',
    values: {
      preset: 'glass',
      windowOpacity: 1.0,
      toolbarOpacity: 0.32,
      glassBlur: 20,
      webpageTransparency: true,
      webpageOpacity: 0.38,
      webpageGlassBlur: 0,
      webpageGlassMode: 'smart',
      textContrastEnhancement: true,
      readabilityMode: false,
    },
  },
  'full-transparency': {
    label: 'Full Transparency',
    desc: 'Maximum transparency (may reduce webpage text contrast)',
    values: {
      preset: 'full-transparency',
      windowOpacity: 1.0,
      toolbarOpacity: 0.16,
      glassBlur: 12,
      webpageTransparency: true,
      webpageOpacity: 0.28,
      webpageGlassBlur: 0,
      webpageGlassMode: 'aggressive',
      textContrastEnhancement: false,
      readabilityMode: false,
    },
  },
  reading: {
    label: 'Reading Mode',
    desc: 'Maximum ClearType text sharpness & high contrast',
    values: {
      preset: 'reading',
      windowOpacity: 1.0,
      toolbarOpacity: 0.84,
      glassBlur: 0,
      webpageTransparency: false,
      webpageOpacity: 0.96,
      webpageGlassBlur: 0,
      webpageGlassMode: 'smart',
      textContrastEnhancement: true,
      readabilityMode: true,
    },
  },
};

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  diagnostics,
  transparencyQuantity,
  onChangeTransparencyQuantity,
  onUpdateTransparency,
  onSwitchMode,
  onUpdateTheme,
  onClose,
}) => {
  const t = settings.transparency;

  const applyPreset = (id: Exclude<GlassPreset, 'custom'>) => {
    onUpdateTransparency(PRESETS[id].values);
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel glass-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <h2 className="drawer-title">
            <Layers size={16} style={{ color: 'var(--cg-accent)' }} />
            Transparency Studio
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} title="Close panel">
            <X size={15} />
          </button>
        </div>

        {/* Presets */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="section-heading">Smart Readability Presets</span>
          <div className="preset-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
            {(Object.keys(PRESETS) as Array<Exclude<GlassPreset, 'custom'>>).map((key) => (
              <button
                key={key}
                type="button"
                className={`preset-btn ${t.preset === key ? 'active' : ''}`}
                title={PRESETS[key].desc}
                onClick={() => applyPreset(key)}
              >
                {PRESETS[key].label}
              </button>
            ))}
          </div>
          {t.preset === 'full-transparency' && (
            <div
              className="diag-item"
              style={{
                borderColor: 'rgba(251, 191, 36, 0.45)',
                color: '#fde68a',
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 8,
                padding: '8px 10px',
              }}
            >
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span style={{ fontSize: 11.5, lineHeight: 1.4 }}>
                Full Transparency Mode lets your desktop wallpaper show strongly behind webpages and may
                reduce text contrast on Gmail or ERP tables. Switch to <strong>Normal Mode</strong> or{' '}
                <strong>Reading Mode</strong> for crisp ClearType text.
              </span>
            </div>
          )}
        </div>

        {/* LAYER 1: Windows Browser Window */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="section-heading">Layer 1 — Browser Window</span>

          <div className="control-row">
            <div className="control-label">
              <span>Composition Engine</span>
              <span className="control-desc">Windows 11 DWM / Alpha mode</span>
            </div>
            <select
              className="cg-select"
              value={t.mode}
              onChange={(e) => onSwitchMode(e.target.value as TransparencyMode)}
            >
              <option value="true-alpha">True Alpha (Wallpaper)</option>
              <option value="dwm-acrylic">Win11 DWM Acrylic</option>
              <option value="dwm-mica">Win11 DWM Mica</option>
              <option value="fallback-glass">Fallback Glass</option>
            </select>
          </div>

          <div className="control-row">
            <div className="control-label">
              <span>Chrome Theme</span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`cg-btn ${settings.theme === 'dark' ? 'primary' : ''}`}
                onClick={() => onUpdateTheme('dark')}
              >
                Dark
              </button>
              <button
                type="button"
                className={`cg-btn ${settings.theme === 'light' ? 'primary' : ''}`}
                onClick={() => onUpdateTheme('light')}
              >
                Light
              </button>
            </div>
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span>1. Window Opacity</span>
              <span className="slider-value">{Math.round(t.windowOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              className="cg-slider"
              min={0.4}
              max={1}
              step={0.01}
              value={t.windowOpacity}
              onChange={(e) =>
                onUpdateTransparency({ windowOpacity: Number(e.target.value), preset: 'custom' })
              }
            />
          </div>
        </div>

        {/* LAYER 2: Browser Chrome */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="section-heading">Layer 2 — Browser Chrome & Toolbar</span>

          <div className="slider-block">
            <div className="slider-header">
              <span>2. Toolbar Transparency</span>
              <span className="slider-value">{transparencyQuantity}%</span>
            </div>
            <input
              type="range"
              className="cg-slider"
              min={0}
              max={100}
              step={1}
              value={transparencyQuantity}
              onChange={(e) => onChangeTransparencyQuantity(Number(e.target.value))}
            />
          </div>

          <div className="slider-block">
            <div className="slider-header">
              <span>3. Toolbar Glass Blur</span>
              <span className="slider-value">{t.glassBlur}px</span>
            </div>
            <input
              type="range"
              className="cg-slider"
              min={0}
              max={40}
              step={1}
              value={t.glassBlur}
              onChange={(e) =>
                onUpdateTransparency({ glassBlur: Number(e.target.value), preset: 'custom' })
              }
            />
          </div>
        </div>

        {/* LAYER 3: Webpage Content */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="section-heading">Layer 3 — Webpage Content & Readability</span>

          <div className="control-row">
            <div className="control-label">
              <span>8. Readability Mode (Sharp ClearType)</span>
              <span className="control-desc">
                Forces crisp opaque webpage surfaces for Gmail, ERP tables & forms
              </span>
            </div>
            <button
              type="button"
              className={`toggle-switch ${t.readabilityMode ? 'on' : ''}`}
              onClick={() =>
                onUpdateTransparency({
                  readabilityMode: !t.readabilityMode,
                  webpageTransparency: t.readabilityMode ? t.webpageTransparency : false,
                  preset: 'custom',
                })
              }
            >
              <span className="toggle-knob" />
            </button>
          </div>

          <div className="control-row">
            <div className="control-label">
              <span>4. Webpage Transparency</span>
              <span className="control-desc">Allow wallpaper behind webpage shells</span>
            </div>
            <button
              type="button"
              className={`toggle-switch ${t.webpageTransparency && !t.readabilityMode ? 'on' : ''}`}
              onClick={() =>
                onUpdateTransparency({
                  webpageTransparency: !(t.webpageTransparency && !t.readabilityMode),
                  readabilityMode: false,
                  preset: 'custom',
                })
              }
            >
              <span className="toggle-knob" />
            </button>
          </div>

          {t.webpageTransparency && !t.readabilityMode && (
            <>
              <div className="slider-block">
                <div className="slider-header">
                  <span>5. Webpage Background Opacity</span>
                  <span className="slider-value">{Math.round(t.webpageOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  className="cg-slider"
                  min={0.15}
                  max={0.96}
                  step={0.01}
                  value={t.webpageOpacity}
                  onChange={(e) =>
                    onUpdateTransparency({ webpageOpacity: Number(e.target.value), preset: 'custom' })
                  }
                />
              </div>

              <div className="slider-block">
                <div className="slider-header">
                  <span>6. Webpage Glass Blur</span>
                  <span className="slider-value">{t.webpageGlassBlur ?? 0}px</span>
                </div>
                <input
                  type="range"
                  className="cg-slider"
                  min={0}
                  max={24}
                  step={1}
                  value={t.webpageGlassBlur ?? 0}
                  onChange={(e) =>
                    onUpdateTransparency({ webpageGlassBlur: Number(e.target.value), preset: 'custom' })
                  }
                />
              </div>

              <div className="control-row">
                <div className="control-label">
                  <span>7. Text Contrast Enhancement</span>
                  <span className="control-desc">Protects inner panels & tables from wallpaper bleed</span>
                </div>
                <button
                  type="button"
                  className={`toggle-switch ${t.textContrastEnhancement ? 'on' : ''}`}
                  onClick={() =>
                    onUpdateTransparency({
                      textContrastEnhancement: !t.textContrastEnhancement,
                      preset: 'custom',
                    })
                  }
                >
                  <span className="toggle-knob" />
                </button>
              </div>

              <div className="control-row">
                <div className="control-label">
                  <span>Webpage Surface Strategy</span>
                </div>
                <select
                  className="cg-select"
                  value={t.webpageGlassMode}
                  onChange={(e) =>
                    onUpdateTransparency({
                      webpageGlassMode: e.target.value as WebpageGlassMode,
                      preset: 'custom',
                    })
                  }
                >
                  <option value="smart">Smart (Protects Tables & Forms)</option>
                  <option value="aggressive">Aggressive (Max Clear)</option>
                  <option value="native-only">Native Alpha Only</option>
                </select>
              </div>
            </>
          )}
        </div>

        {/* Live Diagnostics */}
        {diagnostics && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
            <span className="section-heading">
              <Sparkles size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />
              Compositor Diagnostics
            </span>
            <div className="diag-grid">
              <div className="diag-item">
                <span className="diag-key">Chromium</span>
                <span className="diag-val">{diagnostics.chromiumVersion}</span>
              </div>
              <div className="diag-item">
                <span className="diag-key">Windows 11</span>
                <span className="diag-val">{diagnostics.isWindows11 ? 'Yes' : 'No'}</span>
              </div>
              <div className="diag-item">
                <span className="diag-key">Webpage Surface</span>
                <span className="diag-val">
                  {t.webpageTransparency && !t.readabilityMode ? 'Translucent' : 'Opaque ClearType'}
                </span>
              </div>
              <div className="diag-item">
                <span className="diag-key">GPU Accel</span>
                <span className="diag-val">
                  {diagnostics.hardwareAccelerationEnabled ? 'On' : 'Off'}
                </span>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
