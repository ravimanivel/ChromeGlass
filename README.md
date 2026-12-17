# Chrome Glass — Transparent Chromium Browser for Windows 11

Chrome Glass is an independent Chromium-based desktop browser built with **Electron 35**, **React 19**, **TypeScript**, and **Vite**, engineered for **true Windows 11 full-window transparency** alongside everyday Chrome-class browsing capabilities.

---

## Key Features

### 1. Chrome Glass Transparency Engine
- **True Alpha (`true-alpha`)**: Uses a frameless `transparent: true` `BrowserWindow` combined with alpha-transparent `WebContentsView` (`#00000000`) and a live DOM background glassifier (`Smart`, `Aggressive`, `Native Alpha Only`) so your Windows 11 desktop wallpaper shows directly through both browser chrome and webpages while keeping text, images, and videos crisp.
- **Windows 11 DWM Acrylic & Mica (`dwm-acrylic`, `dwm-mica`)**: Uses native Windows 11 `backgroundMaterial` composition for real-time frosted blur of the desktop wallpaper behind the browser.
- **Fallback Glass (`fallback-glass`)**: Safe opaque/window-opacity fallback mode for systems with GPU driver artifacts.
- **Live Controls**: Inline toolbar **Transparency Quantity (0%–100%)** slider, slide-over **Transparency Studio**, and per-page **Body Blur & Transparency** controls on the New Tab page.

### 2. Complete Chrome-Class Browser Interface
- **Horizontal & Vertical Tabs**: Switch anytime (`Ctrl+Shift+V`), collapse/expand (`Ctrl+Shift+L`), auto-expand on hover, drag-and-drop reorder, **Pin tab**, **Mute site**, **Tab Groups**, and **Tab Search (`Ctrl+Shift+A`)**.
- **Tab Right-Click Menu & Chrome-Style App Menu (`⋮`)**: Full tab management, recent history flyout, zoom controls, DevTools (`F12`), and quick settings.
- **Bookmarks Bar (`Ctrl+Shift+B`) & Bookmark Manager**: Folders, editing, search, and **Chrome HTML Bookmark Import / Export**.
- **Customizable New Tab Homepage**: Desktop Glass / Gradient / Solid / Custom Image backgrounds, live body transparency & blur, clock/date/greeting customization, inline search engine switcher, and custom shortcuts.

### 3. Multi-Profile Architecture
- Create, switch, and delete isolated profiles with custom avatars & colors, plus **Guest Mode**.
- Each profile has its own persistent Chromium session partition (`persist:chrome-glass-profile-<id>`), isolating cookies, logins, history, bookmarks, downloads, passwords, extensions, and settings.

### 4. Password Manager (Windows DPAPI Encrypted)
- Accessible via the toolbar Key icon or `chrome-glass://passwords`.
- Encrypts passwords at rest using Electron `safeStorage` (**Windows DPAPI** — never stored in plaintext).
- Includes automatic **Save / Update password?** prompts, one-click **Autofill**, **Suggest Strong Password**, **Password Checkup** (weak & reused detection), and **Google Chrome CSV Import / Export**.

### 5. Extensions, History, Downloads & 13-Section Settings
- **Extensions (`chrome-glass://extensions`)**: Loads unpacked Manifest V3 / V2 Chromium extensions per profile via Electron 35's `session.extensions.loadExtension` API, with enable/disable, permissions display, and popup launch.
- **History (`Ctrl+H`)**: Date-grouped browsing history, search, and clear by time range (`Last hour`, `Last 24 hours`, `Last 7 days`, `All time`).
- **Downloads (`Ctrl+J`)**: Pause, resume, cancel, retry, live speed indicator, custom download folder, and Windows notifications.
- **13-Section Settings (`chrome-glass://settings`)**: You and Google, Autofill & Passwords, Privacy & Security (Clear History/Cookies/Cache/Site Permissions/DNT), Appearance & Glass, Search Engine, Default Browser, On Startup, Languages, Downloads, Accessibility, System (Hardware Acceleration & Launch at Windows Startup), Reset & Profile JSON Backup/Restore, and About Chrome Glass.

---

## Commands

```bash
# Install dependencies
npm install

# Run in development mode (Vite + Electron)
npm run dev

# Typecheck renderer and Electron main process
npm run typecheck

# Build production bundles
npm run build

# Package Windows x64 single-file Setup installer & Portable .exe
npm run dist
```

Packaged executables are written to `release/`:
- `Chrome Glass-Setup-1.0.0-x64.exe` — Single-file NSIS installer (Desktop + Start Menu shortcuts + Uninstaller)
- `Chrome Glass-Portable-1.0.0-x64.exe` — Single-file standalone portable executable

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+T` / `Ctrl+W` | New tab / Close tab |
| `Ctrl+Shift+T` | Reopen closed tab |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Next / Previous tab |
| `Ctrl+Shift+V` | Toggle Vertical / Horizontal tabs |
| `Ctrl+Shift+L` | Expand / Collapse vertical tabs |
| `Ctrl+Shift+A` | Search open tabs |
| `Ctrl+Shift+B` | Toggle Bookmarks Bar |
| `Ctrl+L` | Focus address bar |
| `Ctrl+D` / `Ctrl+Shift+D` | Bookmark current page / Bookmark all tabs |
| `Ctrl+H` / `Ctrl+J` | Open History / Downloads |
| `Ctrl+Shift+N` | New Incognito tab |
| `Ctrl+F` | Find in page |
| `F11` / `F12` | Fullscreen / Developer Tools |

---

## Known Limitations & Platform Notes

- **Google Services, Chrome Sync & Safe Browsing**:
  - Chrome Glass strips Electron/app tokens from the Chromium User-Agent so Google services (Gmail, Drive, Docs, Sheets, Meet, Calendar, Photos, YouTube, Maps) work with standard OAuth and multi-account sessions.
  - **Official Google Chrome Sync** and Google's proprietary **Safe Browsing** API keys are restricted by Google to official Chrome binaries and are intentionally not faked. Use **Settings → Reset & Backup** (JSON backup), **Bookmarks HTML**, and **Passwords CSV** for portable backups.
- **Chrome Web Store Extensions**:
  - Electron supports Manifest V3/V2 extensions via `session.extensions.loadExtension` (unpacked directories). Direct one-click `.crx` installation from the Chrome Web Store is restricted by Google to official Chrome builds.
- **Windows OS Compatibility**:
  - Electron 35 (Chromium 134) requires **Windows 10 (64-bit) or Windows 11**. DWM Acrylic/Mica modes require Windows 11; Windows 10 automatically uses True Alpha or Fallback Glass.
- **Troubleshooting GPU / Transparency**:
  - If you see flicker or black regions on specific GPU drivers, switch **Composition Mode** to `Fallback Mode (Opaque Safe)` in **Transparency Studio** or disable Hardware Acceleration in **Settings → System**.
