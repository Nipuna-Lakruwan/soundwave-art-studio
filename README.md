<!--
  File: README.md
  Author: Nipuna Lakruwan
  Date: 2026-11-28 (Modified: 2026-11-29)
  Action: Modified
  Previous: Feature-list README ("museum-grade Swiss editorial soundwave print art").
  Change (2026-11-29 by Nipuna Lakruwan): Rewrote the README in the style of my other portfolio
            projects, with a promo reel preview (docs/promo-preview.gif linking to
            docs/promo-reel.mp4), how it works with links to the code, what the tests and CI cover,
            and an honest limits section.
-->

# Soundwave Art Studio

**Turn a song, voice note or recording into a printable poster of its waveform.**

Live: **https://nipuna-lakruwan.github.io/soundwave-art-studio/**

<p align="center">
  <a href="docs/promo-reel.mp4"><img src="docs/promo-preview.gif" width="270" alt="Promo reel preview: audio turned into waveform posters"></a><br>
  <sub>8-second preview. <a href="docs/promo-reel.mp4">Watch the full reel (MP4, 22 s)</a></sub>
</p>

Load an audio file, record your voice, or use a built-in track. The app decodes the audio with the
Web Audio API, reduces it to a set of peaks, and draws it in one of five styles. A playhead moves
across the artwork while the audio plays. Audio never leaves the browser.

![Linear waveform poster](docs/screenshots/hero.png)

## What it does

- **Three audio sources:** drop an MP3, WAV, OGG or M4A file; record from the microphone with a live
  oscilloscope; or play one of 6 tracks synthesised in code.
- **Five styles:**
  1. **Linear bars** with optional mirror symmetry.
  2. **Circular mandala:** the same level bars arranged around a circle, with guide rings.
  3. **Topographic ridges:** stacked slices where front ridges hide the ones behind (the classic
     "Unknown Pleasures" look).
  4. **Vinyl groove:** an Archimedean spiral pushed in and out by the amplitude.
  5. **Sound card:** a waveform with title, artist and a scannable QR code (via
     [`qrcode`](https://github.com/soldair/node-qrcode)) that links to the song.
- **Signal controls:** bar density, peak smoothing, gain, silence trim, line thickness, mirror.
- **Design:** 8 colour themes plus custom colours, and 4 frames (card, stamp, polaroid, poster).
- **Exports:** PNG from 900 x 1120 up to 5400 x 6720 px, SVG, a WebM of the playhead moving,
  saved snapshots and shareable `#preset=` links.

![The five styles](docs/screenshots/modes.png)

## How it works

| Part | Code |
|---|---|
| Peaks and RMS per bin, silence trimming, moving-average smoothing, normalisation, ridge slices | [`dsp.ts`](src/engine/dsp.ts) |
| The six synthesised tracks | [`proceduralAudio.ts`](src/engine/proceduralAudio.ts) |
| Drawing the five styles to canvas and to SVG | [`artRenderer.ts`](src/engine/artRenderer.ts) |
| QR modules for the sound card | [`qrHelper.ts`](src/engine/qrHelper.ts) |
| Video export with `MediaRecorder` | [`videoExporter.ts`](src/engine/videoExporter.ts) |
| `#preset=` links | [`presetCodec.ts`](src/engine/presetCodec.ts) |

Stack: React 18, TypeScript (strict), Vite 6, Tailwind CSS v4, Web Audio API.

## Tests and CI

11 Vitest tests in [`engine.test.ts`](src/engine/engine.test.ts) cover peak and RMS extraction
with the exact bin count, silence trimming (and the all-silent fallback), smoothing that keeps the
length, gain and clamping, ridge slices, the full processing pipeline, that all 6 synthesised
tracks are deterministic and audible, preset round trips and rejection of bad tokens, and SVG
output for all 5 styles. The GitHub Actions workflow runs ESLint, the tests and the type-checked
build on every push to `main`, then deploys to GitHub Pages.

```bash
npm install
npm run dev     # local dev server
npm run lint    # ESLint
npm test        # Vitest
npm run build   # type-check and build to dist/
```

## Limits and known issues

- **The poster shows loudness, not pitch.** Bars come from peak and RMS levels over time. The
  mandala is also drawn from these levels, not from a full spectrum analysis.
- **Very long files are slow to decode** because the whole file is decoded in memory first.
- **Microphone recording needs permission** and HTTPS or localhost.
- **Video export is WebM** through `MediaRecorder`, which Safari supports only partly.
- **The QR code is checked by the library that makes it,** not by decoding the exported poster, so
  scan a print with your phone before framing it.

## Project layout

```text
src/engine/      DSP, synthesised audio, renderer, QR, video export, preset codec
src/components/  studio layout, audio input panel, playback bar, sliders, history drawer
src/types/       config, themes and engine types
docs/            screenshots, promo reel and preview
```

## License

MIT. See [LICENSE](LICENSE).
