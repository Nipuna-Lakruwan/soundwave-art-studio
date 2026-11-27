/*
 * File: src/engine/presetCodec.ts
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: UTF-8 safe base64url encoder and decoder for shareable #preset=... URL links,
 *              preserving visual engine, frame style, procedural track, DSP sliders, color
 *              theme, custom palette, and editorial typography settings.
 */

import {
  DEFAULT_PALETTE_SETTINGS,
  DEFAULT_SIGNAL_SETTINGS,
  DEFAULT_STUDIO_CONFIG,
  DEFAULT_TYPOGRAPHY_SETTINGS,
  EDITORIAL_THEMES,
  FRAME_STYLES,
  PROCEDURAL_TRACKS,
  VISUAL_ENGINES,
  type ExportScale,
  type FrameStyle,
  type ProceduralTrackId,
  type StudioConfig,
  type ThemeId,
  type VisualEngine,
} from '../types/soundwave';

/**
 * Encodes a UTF-8 string into URL-safe base64 without padding, working identically in
 * Node.js (Vitest) and browser runtimes.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function utf8ToBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Decodes a URL-safe base64 string back into UTF-8 text.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function base64UrlToUtf8(encoded: string): string {
  const padded = encoded
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(encoded.length / 4) * 4, '=');

  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf-8');
}

function clamp(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, val));
}

/**
 * Serializes a StudioConfig into a compact base64url token suitable for `#preset=<token>`.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function encodeShareablePreset(config: StudioConfig): string {
  const payload = {
    v: 1,
    e: config.engine,
    f: config.frame,
    t: config.trackId,
    s: config.signal,
    p: config.palette,
    y: config.typography,
    x: config.exportScale,
  };
  return utf8ToBase64Url(JSON.stringify(payload));
}

/**
 * Safely parses and validates a `#preset=` token back into a sanitized StudioConfig.
 * Returns null if the token is corrupted or invalid.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function decodeShareablePreset(token: string): StudioConfig | null {
  if (!token || typeof token !== 'string' || token.length > 8192) {
    return null;
  }

  try {
    const raw = JSON.parse(base64UrlToUtf8(token.trim())) as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') {
      return null;
    }

    const validEngines = new Set<string>(VISUAL_ENGINES.map((item) => item.id));
    const validFrames = new Set<string>(FRAME_STYLES.map((item) => item.id));
    const validTracks = new Set<string>(PROCEDURAL_TRACKS.map((item) => item.id));
    const validThemes = new Set<string>(EDITORIAL_THEMES.map((item) => item.id));
    const validScales = new Set<number>([1, 2, 4, 6]);

    const engine: VisualEngine =
      typeof raw.e === 'string' && validEngines.has(raw.e)
        ? (raw.e as VisualEngine)
        : DEFAULT_STUDIO_CONFIG.engine;

    const frame: FrameStyle =
      typeof raw.f === 'string' && validFrames.has(raw.f)
        ? (raw.f as FrameStyle)
        : DEFAULT_STUDIO_CONFIG.frame;

    const trackId: ProceduralTrackId =
      typeof raw.t === 'string' && validTracks.has(raw.t)
        ? (raw.t as ProceduralTrackId)
        : DEFAULT_STUDIO_CONFIG.trackId;

    const exportScale: ExportScale =
      typeof raw.x === 'number' && validScales.has(raw.x)
        ? (raw.x as ExportScale)
        : DEFAULT_STUDIO_CONFIG.exportScale;

    const s = (raw.s ?? {}) as Record<string, unknown>;
    const p = (raw.p ?? {}) as Record<string, unknown>;
    const y = (raw.y ?? {}) as Record<string, unknown>;

    const themeId: ThemeId =
      typeof p.themeId === 'string' && validThemes.has(p.themeId)
        ? (p.themeId as ThemeId)
        : DEFAULT_PALETTE_SETTINGS.themeId;

    return {
      engine,
      frame,
      trackId,
      exportScale,
      signal: {
        barDensity: Math.round(clamp(s.barDensity, DEFAULT_SIGNAL_SETTINGS.barDensity, 24, 180)),
        peakSmoothing: Math.round(clamp(s.peakSmoothing, DEFAULT_SIGNAL_SETTINGS.peakSmoothing, 0, 8)),
        amplitudeGain: clamp(s.amplitudeGain, DEFAULT_SIGNAL_SETTINGS.amplitudeGain, 0.4, 2.5),
        silenceTrim: clamp(s.silenceTrim, DEFAULT_SIGNAL_SETTINGS.silenceTrim, 0, 0.25),
        lineThickness: clamp(s.lineThickness, DEFAULT_SIGNAL_SETTINGS.lineThickness, 0.4, 2.2),
        mirrorSymmetry: clamp(s.mirrorSymmetry, DEFAULT_SIGNAL_SETTINGS.mirrorSymmetry, 0, 1),
      },
      palette: {
        themeId,
        useCustomColors: Boolean(p.useCustomColors),
        inkColor:
          typeof p.inkColor === 'string' ? p.inkColor : DEFAULT_PALETTE_SETTINGS.inkColor,
        accentColor:
          typeof p.accentColor === 'string' ? p.accentColor : DEFAULT_PALETTE_SETTINGS.accentColor,
        paperColor:
          typeof p.paperColor === 'string' ? p.paperColor : DEFAULT_PALETTE_SETTINGS.paperColor,
      },
      typography: {
        title: typeof y.title === 'string' ? y.title.slice(0, 80) : DEFAULT_TYPOGRAPHY_SETTINGS.title,
        subtitle:
          typeof y.subtitle === 'string'
            ? y.subtitle.slice(0, 80)
            : DEFAULT_TYPOGRAPHY_SETTINGS.subtitle,
        timestamp:
          typeof y.timestamp === 'string'
            ? y.timestamp.slice(0, 24)
            : DEFAULT_TYPOGRAPHY_SETTINGS.timestamp,
        autoTimestamp:
          typeof y.autoTimestamp === 'boolean'
            ? y.autoTimestamp
            : DEFAULT_TYPOGRAPHY_SETTINGS.autoTimestamp,
        showMetadata:
          typeof y.showMetadata === 'boolean'
            ? y.showMetadata
            : DEFAULT_TYPOGRAPHY_SETTINGS.showMetadata,
        embedQr:
          typeof y.embedQr === 'boolean' ? y.embedQr : DEFAULT_TYPOGRAPHY_SETTINGS.embedQr,
        qrUrl:
          typeof y.qrUrl === 'string' ? y.qrUrl.slice(0, 240) : DEFAULT_TYPOGRAPHY_SETTINGS.qrUrl,
        qrCaption:
          typeof y.qrCaption === 'string'
            ? y.qrCaption.slice(0, 32)
            : DEFAULT_TYPOGRAPHY_SETTINGS.qrCaption,
      },
    };
  } catch {
    return null;
  }
}
