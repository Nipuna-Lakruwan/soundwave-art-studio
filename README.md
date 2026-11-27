# Soundwave Art Studio

[![Live Demo](https://img.shields.io/badge/Live_Demo-Launch_App-10b981?style=for-the-badge&logo=githubpages&logoColor=white)](https://nipuna-lakruwan.github.io/soundwave-art-studio/)

**Live Demo:** https://nipuna-lakruwan.github.io/soundwave-art-studio/

**Turn any voice note, song, podcast clip, or procedural synth track into museum-grade Swiss editorial soundwave print art directly in your browser.**

![Soundwave Art Studio Hero](./docs/screenshots/hero.png)

Soundwave Art Studio is a 100% client-side, zero-backend creative audio visualization studio built with React 18, TypeScript, Vite 6, Tailwind CSS v4, and the Web Audio API. Every waveform, mandala, topographic ridge plot, vinyl groove spiral, and scannable QR sound card is computed locally in real time and exported at print-grade resolution.

---

## Visual Waveform Engines

![Soundwave Art Studio Visual Modes](./docs/screenshots/modes.png)

1. **Linear Bars**: Crisp studio equalizer bars with rounded pill caps, live playhead accent sweep, and adjustable mirror symmetry (from single-sided bars to full symmetric reflection).
2. **Circular Mandala**: 360-degree radial frequency sunburst framed by concentric technical guide rings, compass ticks, and a sweeping radial playhead arm.
3. **Topographic Ridges**: Joy-Division-inspired stacked 3D acoustic mountain slices with clean paper-colored occlusion fills so foreground ridges cleanly mask rear peaks.
4. **Vinyl Groove Spiral**: Continuous Archimedean record groove modulated along its normal vector by audio amplitude, paired with a center 33 RPM record label and stylus indicator.
5. **Sound Card + Scannable QR**: Minimalist framed song or podcast card combining a crisp waveform stage, progress rail, editorial title/artist lockup, and a **real scannable QR code** powered by `qrcode`.

---

## Key Features

### Three Real Audio Input Sources
- **Drag & Drop Audio File**: Drop `MP3`, `WAV`, `OGG`, or `M4A` files directly into the browser and decode them via `AudioContext.decodeAudioData` with full timeline playback and scrubbing.
- **Live Microphone Voice Recorder**: Record vows, voice notes, or song snippets directly with `MediaRecorder` while monitoring your voice on a live Web Audio FFT + time-domain oscilloscope.
- **Six Built-In Procedural Audio Tracks**: Deterministic Web Audio math synthesizers (`Midnight Synth`, `Acoustic Pulse`, `Vinyl Lo-Fi`, `Heartfelt Voice`, `Ocean Swell`, `Bass Drop`) provide immediately playable, visually sculpted soundwaves with zero external audio assets.

### Tactile Studio Controls & Editorial Print System
- **Signal Processing Sliders**: Full-width scrubbable hardware-inspired fill-bar sliders with one-click reset for `Bar Density`, `Peak Smoothing`, `Amplitude Gain`, `Silence Trim`, `Line Thickness`, and `Mirror Symmetry`.
- **Eight Editorial Color Themes + Custom Palette**: `Swiss Minimal`, `Midnight Gold`, `Rose Quartz`, `Cobalt Press`, `Forest Ink`, `Sunset Gradient`, `Cyber Neon`, and `Warm Linen`, plus custom `Ink`, `Accent`, and `Paper` color pickers.
- **Four Editorial Frames**: `Card`, `Perforated Stamp`, `Polaroid`, and `Gallery Poster` (with recessed archival mat border).
- **Optional Scannable QR Badge**: Embed a real scannable QR code pointing to any Spotify, Apple Podcasts, YouTube, or personal URL on any poster mode.
- **Synchronized Live Playback**: Play/Pause, loop, mute, and scrub across a mini waveform rail while the live playhead sweeps across the artwork.

### Export & Sharing Suite
- **Print-Grade PNG**: Export at `1x` (`900 x 1120 px`), `2x` (`1800 x 2240 px`), `4x` (`3600 x 4480 px`), or `6x` (`5400 x 6720 px`).
- **Resolution-Independent Vector SVG**: Standalone SVG output containing clean vector geometry and crisp vector QR `<rect>` modules for laser engraving, plotting, or large-format printing.
- **Animated Playing Reel WebM Video**: Captures the sweeping playhead artwork via `canvas.captureStream(30)` and `MediaRecorder` (with Web Audio soundtrack muxing when supported).
- **Snapshot History & Shareable Links**: Save design iterations locally in `localStorage` or copy a shareable `#preset=...` URL that restores your exact visual configuration.

---

## Quick Start

```bash
# Install dependencies
npm install

# Launch local development server
npm run dev

# Run Vitest unit tests
npm test

# Type-check and build production static bundle
npm run build
```

---

## Project Architecture

```text
soundwave-art-studio/
├── .github/workflows/deploy.yml   # CI/CD test, build, and GitHub Pages deploy
├── index.html                     # Editorial fonts (Inter, Instrument Serif, JetBrains Mono)
├── vite.config.ts                 # Vite 6 + Tailwind CSS v4 + relative base ('./')
└── src/
    ├── types/soundwave.ts         # Domain types, 8 themes, 4 frames, 5 engines, 6 tracks
    ├── engine/
    │   ├── dsp.ts                 # Silence trim, RMS peaks, smoothing, normalization, ridges
    │   ├── proceduralAudio.ts     # 6 deterministic procedural audio track synthesizers
    │   ├── qrHelper.ts            # Real scannable QR matrix builder via qrcode
    │   ├── artRenderer.ts         # Dual Canvas 2D & Vector SVG artwork renderer
    │   ├── presetCodec.ts         # UTF-8 safe base64url #preset= encoder/decoder
    │   ├── videoExporter.ts       # Animated WebM reel recorder (captureStream + MediaRecorder)
    │   └── engine.test.ts         # Vitest unit test suite
    └── components/
        ├── StudioView.tsx         # Main Swiss editorial studio workspace
        ├── AudioInputPanel.tsx    # Procedural tracks, file upload, live mic + oscilloscope
        ├── PlaybackBar.tsx        # Synchronized audio transport & waveform scrubber
        ├── TactileSlider.tsx      # Scrubbable fill-bar slider with reset controls
        └── HistoryDrawer.tsx      # Local snapshot history drawer
```

---

## Deployment

This repository includes `.github/workflows/deploy.yml` configured with `base: './'` in `vite.config.ts`. Pushing to `main` automatically runs `npm test`, compiles the production bundle via `npm run build`, and deploys `./dist` to GitHub Pages.

## License

MIT License (c) 2026 Nipuna Lakruwan. See [LICENSE](./LICENSE) for details.
