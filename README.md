<p align="center">
  <img src="./public/brand/sangeet-banner.png" alt="Sangeet v3.0 — Free Open-Source Music Studio" width="100%" />
</p>

<h1 align="center">Sangeet v3.0</h1>

<p align="center">
  <strong>Free, open-source, local-first music studio across Web, Android, and Rust Windows.</strong><br />
  Zero ads · Synced White &amp; Red Lyrics · YouTube-style Double-Tap ±5s · Listen Together Jam · 5-Band EQ &amp; 8D Spatial Audio
</p>

<p align="center">
  <a href="https://sangeet.shasant.xyz"><img src="https://img.shields.io/badge/Live_App-sangeet.shasant.xyz-FF0000?style=for-the-badge&logo=youtube-music&logoColor=white" alt="Live App" /></a>
  <a href="https://github.com/shasantx/sangeet/releases"><img src="https://img.shields.io/badge/Version-3.0.0-181818?style=for-the-badge" alt="Version 3.0.0" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-181818?style=for-the-badge" alt="MIT License" /></a>
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-15-0F0F0F?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 15" /></a>
  <a href="https://v2.tauri.app/"><img src="https://img.shields.io/badge/Windows-Rust_Tauri_v2-0F0F0F?style=for-the-badge&logo=rust&logoColor=white" alt="Rust Tauri v2" /></a>
  <a href="https://developer.android.com/media/media3"><img src="https://img.shields.io/badge/Android-Media3_ExoPlayer-0F0F0F?style=for-the-badge&logo=android&logoColor=white" alt="Android Media3" /></a>
</p>

---

## Screenshots

<table>
  <tr>
    <td width="74%" valign="top">
      <p align="center"><strong>Windows Desktop (Rust · Tauri v2)</strong></p>
      <img src="./public/screenshots/windows-desktop.png" alt="Sangeet Windows Desktop Interface" width="100%" />
    </td>
    <td width="26%" valign="top">
      <p align="center"><strong>Android (Media3 ExoPlayer)</strong></p>
      <img src="./public/screenshots/android-mobile.png" alt="Sangeet Android Interface" width="100%" />
    </td>
  </tr>
</table>

---

## What's New in v3.0

- **Unified Sangeet Brand & Official YouTube Dark/Light Palette**: Obsidian `#0F0F0F` / Surface `#181818` / Vibrant Red `#FF0000`, crisp `Plus Jakarta Sans` Latin typography, and strict **Aakriti** Nepali/Devanagari font support.
- **Platform-Adaptive Navigation**:
  - **Desktop / Windows**: Translucent Liquid Glass top bar with segmented `Home · Explore · My Library · Jam` pill, detached Spotlight Search (`Ctrl+K`), resizable Library sidebar, and curved frameless Rust Tauri window controls (including 420px mini-player mode).
  - **Android / Mobile**: Static, ultra-clean 120Hz bottom dock with vibrant YouTube Red active pill, curved-screen / waterfall safe-area insets, and a crisp frosted mini-player.
- **Upgraded Cinema & Mobile Players**:
  - **YouTube-style Double-Tap / Double-Click Seek**: Double-tap or double-click the left/right side of the artwork for instant **`-5s` / `+5s`** seeking with visual feedback.
  - **Swipe-Up for Queue & Swipe-Down to Dismiss**: Fluid gesture controls with stuck-drag protection across mouse and touch.
  - **Animated White & Red Synced Lyrics**: Line-by-line [LRCLIB](https://lrclib.net/) lyrics with click-to-seek and shareable PNG lyric cards.
- **Chained Song Radio & Zero-Delay Jam**:
  - Repeatedly tapping **Song Radio** chains from unseeded tracks in your queue to continuously discover fresh music.
  - **Listen Together Jam** rooms over Supabase Realtime with host-authoritative state verification and smooth drift correction.
- **Audio Studio & Offline Vault**:
  - **5-Band Graphic Equalizer + 8D Spatial Audio** on both Web Audio and native Android `AudioProcessor` (`DhunAudioEffects`).
  - **1-Click Native Offline Downloads** (AAC / MP3 / FLAC) with smart local folder scanning and automatic ID3 cover extraction.
  - **SponsorBlock Auto-Skip** & **Sleep Timer** popover built directly into the player bar.

---

## Downloads

| Platform | Runtime | Download |
| :--- | :--- | :--- |
| **Web Studio** | Next.js 15 PWA | [sangeet.shasant.xyz](https://sangeet.shasant.xyz) |
| **Android** | Native Java · AndroidX Media3 ExoPlayer | [Download `sangeet-android.apk`](https://github.com/shasantx/sangeet/releases) |
| **Windows** | Native Rust · Tauri v2 (~3 MB portable) | [Download `Sangeet.exe`](https://github.com/shasantx/sangeet/releases) |

---

## Architecture

| Platform | Stack | Highlights |
| :--- | :--- | :--- |
| **Web** | Next.js 15, React 19, TypeScript 5, Tailwind CSS 3.4, Zustand, GSAP | Instant streaming, playlists, drag-to-reorder queue, synced lyrics, 5-band EQ & 8D spatial, IndexedDB offline storage |
| **Android** | Java, AndroidX Media3 (ExoPlayer), MediaSessionService | Foreground background audio, lock-screen & Bluetooth controls, curved-screen safe insets, native InnerTube extractor, MediaStore scanner |
| **Windows** | Rust, Tauri v2, WebView2 | ~3 MB portable binary, frameless curved window controls, system tray playback & mini-player toggle, single-instance windowing |

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure optional environment variables (never commit .env.local)
cp .env.example .env.local

# 3. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Sangeet works out of the box in **Guest Mode** and **Local Profile Mode** with zero database setup.

```bash
# Type-check & run automated tests (35/35)
npm run typecheck && npm test
```

---

## Security, Rights & License

- **Security**: Strict CSP, HSTS, API rate limiting, SSRF host/redirect validation on media endpoints, host-authoritative Jam rooms, and HMAC-signed OAuth state cookies. See [SECURITY.md](./SECURITY.md).
- **Rights**: Web playback uses YouTube's official IFrame Player API; synchronized lyrics are provided by [LRCLIB](https://lrclib.net/). Sangeet is an independent open-source project.
- **License**: Released under the [MIT License](./LICENSE) by [Shasant (@shasantx)](https://github.com/shasantx).
