/*
 * File: src/engine/dsp.ts
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Pure TypeScript audio digital signal processing (DSP) pipeline for Soundwave
 *              Art Studio. Implements silence trimming, RMS + transient peak extraction,
 *              symmetric moving-average smoothing, perceptual normalization with gain scaling,
 *              and Joyplot topographic ridge slice extraction.
 */

import type { ProcessedAudioData, SignalSettings } from '../types/soundwave';

/**
 * Formats a duration in seconds as MM:SS for technical metadata readouts.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '00:00';
  }
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Mixes a multi-channel AudioBuffer down into a single mono Float32Array.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function mixAudioBufferToMono(buffer: AudioBuffer): Float32Array {
  const { numberOfChannels, length } = buffer;
  if (numberOfChannels <= 1) {
    return new Float32Array(buffer.getChannelData(0));
  }
  const mono = new Float32Array(length);
  const scale = 1 / numberOfChannels;
  for (let ch = 0; ch < numberOfChannels; ch++) {
    const channelData = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      mono[i] += channelData[i] * scale;
    }
  }
  return mono;
}

/**
 * Trims leading and trailing near-silent PCM samples whose absolute amplitude stays below
 * the specified linear threshold (0..0.35). Guarantees a safe minimum slice when an entire
 * buffer is below threshold so downstream renderers never receive empty arrays.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function trimSilence(
  samples: Float32Array,
  threshold: number,
  minKeepRatio = 0.08
): { trimmed: Float32Array; startIndex: number; endIndex: number; trimmedRatio: number } {
  const n = samples.length;
  if (n === 0 || threshold <= 0) {
    return { trimmed: samples, startIndex: 0, endIndex: n, trimmedRatio: 0 };
  }

  // Compute local peak in small windows so isolated zero-crossings do not confuse boundary detection
  const clampedThreshold = Math.min(0.45, Math.max(0, threshold));
  let start = 0;
  while (start < n && Math.abs(samples[start]) < clampedThreshold) {
    start++;
  }

  let end = n - 1;
  while (end > start && Math.abs(samples[end]) < clampedThreshold) {
    end--;
  }

  const keptLength = end - start + 1;
  const minLength = Math.max(1, Math.floor(n * minKeepRatio));

  // If the entire buffer is quiet or nearly empty after trimming, return original safely
  if (start >= end || keptLength < minLength) {
    return { trimmed: samples, startIndex: 0, endIndex: n, trimmedRatio: 0 };
  }

  const trimmed = samples.subarray(start, end + 1);
  const trimmedRatio = Math.max(0, Math.min(1, 1 - trimmed.length / n));
  return { trimmed, startIndex: start, endIndex: end + 1, trimmedRatio };
}

/**
 * Downsamples a PCM signal into `binCount` energy bars by computing RMS energy blended with
 * local peak amplitude (75% RMS + 25% peak) for crisp transient definition without losing body.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function extractRmsPeaks(samples: Float32Array, binCount: number): number[] {
  const safeBins = Math.max(8, Math.floor(binCount));
  const result = new Array<number>(safeBins).fill(0);
  const totalSamples = samples.length;
  if (totalSamples === 0) {
    return result;
  }

  const samplesPerBin = totalSamples / safeBins;

  for (let b = 0; b < safeBins; b++) {
    const start = Math.floor(b * samplesPerBin);
    const end = Math.min(totalSamples, Math.max(start + 1, Math.floor((b + 1) * samplesPerBin)));
    const count = end - start;

    let sumSq = 0;
    let peak = 0;
    // Stride large bins slightly for ultra-fast realtime responsiveness on long audio tracks
    const stride = count > 2048 ? Math.floor(count / 1024) : 1;
    let visited = 0;

    for (let i = start; i < end; i += stride) {
      const v = Math.abs(samples[i]);
      sumSq += v * v;
      if (v > peak) {
        peak = v;
      }
      visited++;
    }

    const rms = visited > 0 ? Math.sqrt(sumSq / visited) : 0;
    result[b] = rms * 0.75 + peak * 0.25;
  }

  return result;
}

/**
 * Applies a symmetric triangular-weighted moving-average filter across peak bins to smooth
 * jagged transients while preserving macro musical contours.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function smoothPeaks(peaks: number[], radius: number): number[] {
  const r = Math.max(0, Math.round(radius));
  if (r === 0 || peaks.length <= 2) {
    return peaks.slice();
  }

  const n = peaks.length;
  const smoothed = new Array<number>(n).fill(0);

  for (let i = 0; i < n; i++) {
    let weightedSum = 0;
    let weightTotal = 0;
    for (let offset = -r; offset <= r; offset++) {
      const idx = Math.max(0, Math.min(n - 1, i + offset));
      const weight = r + 1 - Math.abs(offset);
      weightedSum += peaks[idx] * weight;
      weightTotal += weight;
    }
    smoothed[i] = weightTotal > 0 ? weightedSum / weightTotal : peaks[i];
  }

  return smoothed;
}

/**
 * Normalizes an envelope array to [floor, 1.0], applying gentle perceptual dynamics shaping
 * and user-controlled amplitude gain while strictly clamping output to [0, 1].
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function normalizeAndGain(peaks: number[], gain: number, floor = 0.04): number[] {
  if (peaks.length === 0) {
    return [];
  }

  let maxVal = 0;
  for (let i = 0; i < peaks.length; i++) {
    if (peaks[i] > maxVal) {
      maxVal = peaks[i];
    }
  }

  if (maxVal <= 1e-7) {
    return peaks.map(() => floor);
  }

  const safeGain = Math.max(0.1, gain);
  const safeFloor = Math.max(0, Math.min(0.4, floor));

  return peaks.map((val) => {
    const norm = val / maxVal;
    // Slight gamma lift (0.85) enhances mid-level acoustic detail without clipping loud peaks
    const shaped = Math.pow(norm, 0.85) * safeGain;
    const bounded = Math.max(safeFloor, Math.min(1, shaped));
    return Number(bounded.toFixed(5));
  });
}

/**
 * Extracts stacked topographic ridge slices (rows x points) from the audio buffer for the
 * Joy-Division-inspired Topographic Ridges engine. Uses Hanning edge tapering so each
 * acoustic horizon rises dramatically in the center and settles cleanly at left/right margins.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function extractSpectralSlices(
  samples: Float32Array,
  sliceCount: number,
  pointsPerSlice: number,
  smoothingRadius: number,
  gain: number
): number[][] {
  const rows = Math.max(10, Math.min(48, Math.round(sliceCount)));
  const cols = Math.max(24, Math.min(128, Math.round(pointsPerSlice)));
  const total = samples.length;

  if (total === 0) {
    return Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  }

  const sliceLen = Math.max(1, Math.floor(total / rows));
  const rawSlices: number[][] = [];
  let globalMax = 1e-6;

  for (let r = 0; r < rows; r++) {
    const start = r * sliceLen;
    const end = r === rows - 1 ? total : Math.min(total, start + sliceLen);
    const segment = samples.subarray(start, end);
    const raw = extractRmsPeaks(segment, cols);
    const smoothed = smoothPeaks(raw, Math.max(1, smoothingRadius));

    for (let c = 0; c < cols; c++) {
      if (smoothed[c] > globalMax) {
        globalMax = smoothed[c];
      }
    }
    rawSlices.push(smoothed);
  }

  // Apply gentle centered Gaussian/Hanning envelope so ridges form iconic mountain silhouettes
  return rawSlices.map((row) =>
    row.map((val, c) => {
      const t = c / (cols - 1);
      const centerBell = Math.pow(Math.sin(Math.PI * t), 1.35);
      const normalized = Math.pow(val / globalMax, 0.82) * gain;
      const elevation = Math.min(1, normalized * (0.14 + 0.86 * centerBell));
      return Number(elevation.toFixed(5));
    })
  );
}

/**
 * Computes overall peak dBFS and RMS dBFS meters for technical studio telemetry.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function measureSignalLevels(samples: Float32Array): { peakDb: number; rmsDb: number } {
  if (samples.length === 0) {
    return { peakDb: -60, rmsDb: -60 };
  }
  let peak = 0;
  let sumSq = 0;
  const stride = samples.length > 65536 ? Math.floor(samples.length / 32768) : 1;
  let count = 0;

  for (let i = 0; i < samples.length; i += stride) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
    sumSq += abs * abs;
    count++;
  }

  const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
  const toDb = (lin: number) => (lin <= 1e-4 ? -60 : Math.max(-60, Math.min(0, 20 * Math.log10(lin))));

  return {
    peakDb: Number(toDb(peak).toFixed(1)),
    rmsDb: Number(toDb(rms).toFixed(1)),
  };
}

/**
 * Runs the complete DSP envelope pipeline on raw PCM samples given current studio settings.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function processAudioEnvelope(
  samples: Float32Array,
  sampleRate: number,
  settings: SignalSettings
): ProcessedAudioData {
  const safeRate = Math.max(8000, sampleRate || 44100);
  const { trimmed, trimmedRatio } = trimSilence(samples, settings.silenceTrim);
  const rawBars = extractRmsPeaks(trimmed, settings.barDensity);
  const smoothedBars = smoothPeaks(rawBars, settings.peakSmoothing);
  const bars = normalizeAndGain(smoothedBars, settings.amplitudeGain, 0.045);

  const ridgeRows = Math.max(16, Math.min(36, Math.round(settings.barDensity * 0.28)));
  const ridges = extractSpectralSlices(
    trimmed,
    ridgeRows,
    72,
    settings.peakSmoothing,
    settings.amplitudeGain
  );

  const { peakDb, rmsDb } = measureSignalLevels(trimmed);
  const durationSec = samples.length / safeRate;

  return {
    bars,
    ridges,
    durationSec,
    peakDb,
    rmsDb,
    trimmedRatio,
  };
}
