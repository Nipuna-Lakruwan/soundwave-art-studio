/*
 * File: src/engine/engine.test.ts
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Comprehensive Vitest unit test suite verifying Soundwave Art Studio's DSP
 *              pipeline (RMS peak extraction, silence trimming, moving-average smoothing,
 *              normalization & gain clamping, Joyplot ridge slicing), deterministic procedural
 *              audio synthesis, shareable #preset= URL codec, and Vector SVG + QR output.
 */

import { describe, expect, it } from 'vitest';
import {
  extractRmsPeaks,
  extractSpectralSlices,
  formatDuration,
  normalizeAndGain,
  processAudioEnvelope,
  smoothPeaks,
  trimSilence,
} from './dsp';
import { synthesizeProceduralSamples } from './proceduralAudio';
import { decodeShareablePreset, encodeShareablePreset } from './presetCodec';
import { buildSoundwaveSVG } from './artRenderer';
import {
  DEFAULT_SIGNAL_SETTINGS,
  DEFAULT_STUDIO_CONFIG,
  PROCEDURAL_TRACKS,
  VISUAL_ENGINES,
  type StudioConfig,
} from '../types/soundwave';

describe('Soundwave Art Studio DSP & Core Engine', () => {
  it('extracts accurate RMS + transient peaks with exact requested bin count', () => {
    // First half quiet (0.1), second half loud (0.8)
    const samples = new Float32Array(2000);
    for (let i = 0; i < 1000; i++) samples[i] = 0.1;
    for (let i = 1000; i < 2000; i++) samples[i] = 0.8;

    const bins = extractRmsPeaks(samples, 20);
    expect(bins).toHaveLength(20);
    expect(bins[0]).toBeCloseTo(0.1, 3);
    expect(bins[15]).toBeCloseTo(0.8, 3);
    expect(bins[19]).toBeGreaterThan(bins[2] * 5);
  });

  it('trims leading and trailing silence while preserving the active audio core', () => {
    const samples = new Float32Array(1000);
    // 250 silent samples, 500 active samples, 250 silent samples
    for (let i = 250; i < 750; i++) {
      samples[i] = Math.sin(i * 0.2) * 0.65;
    }

    const result = trimSilence(samples, 0.05);
    expect(result.startIndex).toBeGreaterThanOrEqual(250);
    expect(result.endIndex).toBeLessThanOrEqual(750);
    expect(result.trimmed.length).toBeLessThanOrEqual(500);
    expect(result.trimmed.length).toBeGreaterThan(450);
    expect(result.trimmedRatio).toBeGreaterThan(0.45);
  });

  it('safely falls back to the original buffer when the entire signal is below silence threshold', () => {
    const silent = new Float32Array(512).fill(0.002);
    const result = trimSilence(silent, 0.1);
    expect(result.trimmed.length).toBe(512);
    expect(result.trimmedRatio).toBe(0);
  });

  it('smooths jagged peak spikes via symmetric moving-average filter without changing length', () => {
    const spiky = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    const smoothed = smoothPeaks(spiky, 2);

    expect(smoothed).toHaveLength(spiky.length);
    // Peak height softens and distributes energy into neighbors
    expect(smoothed[3]).toBeLessThan(1);
    expect(smoothed[2]).toBeGreaterThan(0);
    expect(smoothed[4]).toBeGreaterThan(0);

    // Radius 0 returns an identical copy
    expect(smoothPeaks(spiky, 0)).toEqual(spiky);
  });

  it('normalizes peaks, applies amplitude gain, and strictly clamps values within [floor, 1]', () => {
    const raw = [0.02, 0.2, 0.4, 0.1];
    const normLowGain = normalizeAndGain(raw, 1.0, 0.05);
    const normHighGain = normalizeAndGain(raw, 2.2, 0.05);

    expect(normLowGain).toHaveLength(4);
    expect(Math.max(...normLowGain)).toBeLessThanOrEqual(1);
    expect(Math.min(...normLowGain)).toBeGreaterThanOrEqual(0.05);
    // Max element should hit 1.0 at gain >= 1
    expect(normLowGain[2]).toBeCloseTo(1, 4);
    // Higher gain boosts mid-levels while clamping top at 1.0
    expect(normHighGain[1]).toBeGreaterThan(normLowGain[1]);
    expect(normHighGain[2]).toBe(1);
  });

  it('extracts tapered topographic ridge slices with centered acoustic elevation', () => {
    const synth = synthesizeProceduralSamples('ocean-swell', 16000);
    const ridges = extractSpectralSlices(synth.samples, 20, 48, 2, 1.2);

    expect(ridges).toHaveLength(20);
    expect(ridges[0]).toHaveLength(48);
    // Edge points should be naturally lower than interior mountain peaks
    const avgEdge =
      ridges.reduce((acc, row) => acc + row[0] + row[row.length - 1], 0) / (ridges.length * 2);
    const avgCenter =
      ridges.reduce((acc, row) => acc + row[Math.floor(row.length / 2)], 0) / ridges.length;
    expect(avgCenter).toBeGreaterThan(avgEdge);
  });

  it('runs the full processAudioEnvelope pipeline and formats durations cleanly', () => {
    const synth = synthesizeProceduralSamples('midnight-synth', 22050);
    const processed = processAudioEnvelope(synth.samples, synth.sampleRate, {
      ...DEFAULT_SIGNAL_SETTINGS,
      barDensity: 64,
    });

    expect(processed.bars).toHaveLength(64);
    expect(processed.ridges.length).toBeGreaterThanOrEqual(16);
    expect(processed.durationSec).toBeCloseTo(12, 1);
    expect(processed.peakDb).toBeGreaterThan(-12);
    expect(processed.rmsDb).toBeLessThan(processed.peakDb);
    expect(formatDuration(75)).toBe('01:15');
    expect(formatDuration(0)).toBe('00:00');
  });

  it('deterministically synthesizes all 6 built-in procedural audio tracks with audible dynamics', () => {
    for (const track of PROCEDURAL_TRACKS) {
      const a = synthesizeProceduralSamples(track.id, 11025);
      const b = synthesizeProceduralSamples(track.id, 11025);

      expect(a.samples.length).toBeGreaterThan(10000);
      // Determinism check
      expect(a.samples[500]).toBe(b.samples[500]);
      // Audible amplitude check
      let maxAbs = 0;
      for (let i = 0; i < a.samples.length; i += 20) {
        const v = Math.abs(a.samples[i]);
        if (v > maxAbs) maxAbs = v;
      }
      expect(maxAbs).toBeGreaterThan(0.25);
    }
  });

  it('round-trips StudioConfig accurately through the shareable #preset= URL codec', () => {
    const customConfig: StudioConfig = {
      ...DEFAULT_STUDIO_CONFIG,
      engine: 'vinyl',
      frame: 'stamp',
      trackId: 'bass-drop',
      exportScale: 4,
      signal: {
        barDensity: 128,
        peakSmoothing: 4,
        amplitudeGain: 1.55,
        silenceTrim: 0.08,
        lineThickness: 1.35,
        mirrorSymmetry: 0.65,
      },
      palette: {
        themeId: 'cyber-neon',
        useCustomColors: true,
        inkColor: '#f5f5f5',
        accentColor: '#20e3d6',
        paperColor: '#0e1118',
      },
      typography: {
        title: 'Late Night Vows & Vinyl',
        subtitle: 'NIPUNA ARCHIVE 2026',
        timestamp: '03:42',
        autoTimestamp: false,
        showMetadata: true,
        embedQr: true,
        qrUrl: 'https://soundwave.studio/listen/vows-2026',
        qrCaption: 'SCAN MEMORY',
      },
    };

    const token = encodeShareablePreset(customConfig);
    expect(token.length).toBeGreaterThan(20);
    // URL-safe base64 must not contain +, /, or =
    expect(token).not.toMatch(/[+/=]/);

    const decoded = decodeShareablePreset(token);
    expect(decoded).toEqual(customConfig);
  });

  it('rejects corrupted or invalid preset tokens gracefully without throwing', () => {
    expect(decodeShareablePreset('')).toBeNull();
    expect(decodeShareablePreset('!!!not-valid-base64!!!')).toBeNull();
    expect(decodeShareablePreset('e30')).not.toBeNull(); // "{}" falls back cleanly to safe defaults
  });

  it('builds valid standalone Vector SVG documents for all 5 visual engines including QR modules', () => {
    const synth = synthesizeProceduralSamples('heartfelt-voice', 11025);
    const processed = processAudioEnvelope(synth.samples, synth.sampleRate, DEFAULT_SIGNAL_SETTINGS);

    for (const eng of VISUAL_ENGINES) {
      const cfg: StudioConfig = {
        ...DEFAULT_STUDIO_CONFIG,
        engine: eng.id,
        typography: {
          ...DEFAULT_STUDIO_CONFIG.typography,
          title: 'Echoes & Light',
          embedQr: eng.id === 'soundcard' || eng.id === 'linear',
          qrUrl: 'https://soundwave.studio/track/echoes',
        },
      };

      const svg = buildSoundwaveSVG(processed, cfg);
      expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
      expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
      expect(svg).toContain('Echoes &amp; Light');
      expect(svg.endsWith('</svg>')).toBe(true);

      if (eng.id === 'soundcard' || eng.id === 'linear') {
        expect(svg).toContain('class="qr-code-badge"');
      }
    }
  });
});
