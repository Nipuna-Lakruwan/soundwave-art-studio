/*
 * File: src/types/soundwave.ts
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Core TypeScript domain types, constants, default configurations, 8 editorial
 *              color themes, 4 frames, 5 visual waveform art engines, and 6 procedural tracks
 *              for Soundwave Art Studio.
 */

export type VisualEngine = 'linear' | 'mandala' | 'ridges' | 'vinyl' | 'soundcard';

export type FrameStyle = 'card' | 'stamp' | 'polaroid' | 'poster';

export type AudioInputMode = 'procedural' | 'upload' | 'microphone';

export type ProceduralTrackId =
  | 'midnight-synth'
  | 'acoustic-pulse'
  | 'vinyl-lofi'
  | 'heartfelt-voice'
  | 'ocean-swell'
  | 'bass-drop';

export type ThemeId =
  | 'swiss-minimal'
  | 'midnight-gold'
  | 'rose-quartz'
  | 'cobalt-press'
  | 'forest-ink'
  | 'sunset-gradient'
  | 'cyber-neon'
  | 'warm-linen';

export type ExportScale = 1 | 2 | 4 | 6;

export const EXPORT_SCALES: ExportScale[] = [1, 2, 4, 6];

export const BASE_CANVAS_WIDTH = 900;
export const BASE_CANVAS_HEIGHT = 1120;

export interface EditorialTheme {
  id: ThemeId;
  name: string;
  tagline: string;
  paper: string;
  ink: string;
  accent: string;
  accentEnd?: string;
  muted: string;
  mat: string;
  isDark: boolean;
}

export interface SignalSettings {
  barDensity: number;
  peakSmoothing: number;
  amplitudeGain: number;
  silenceTrim: number;
  lineThickness: number;
  mirrorSymmetry: number;
}

export interface TypographySettings {
  title: string;
  subtitle: string;
  timestamp: string;
  autoTimestamp: boolean;
  showMetadata: boolean;
  embedQr: boolean;
  qrUrl: string;
  qrCaption: string;
}

export interface PaletteSettings {
  themeId: ThemeId;
  useCustomColors: boolean;
  inkColor: string;
  accentColor: string;
  paperColor: string;
}

export interface StudioConfig {
  engine: VisualEngine;
  frame: FrameStyle;
  trackId: ProceduralTrackId;
  signal: SignalSettings;
  palette: PaletteSettings;
  typography: TypographySettings;
  exportScale: ExportScale;
}

export interface AudioSourceMeta {
  mode: AudioInputMode;
  label: string;
  detail: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
}

export interface ProcessedAudioData {
  bars: number[];
  ridges: number[][];
  durationSec: number;
  peakDb: number;
  rmsDb: number;
  trimmedRatio: number;
}

export interface SavedSnapshot {
  id: string;
  label: string;
  createdAt: number;
  thumbnailDataUrl: string;
  config: StudioConfig;
}

export interface ProceduralTrackMeta {
  id: ProceduralTrackId;
  name: string;
  artist: string;
  genre: string;
  bpm: number;
  durationSec: number;
  description: string;
  recommendedEngine: VisualEngine;
  recommendedTheme: ThemeId;
}

/**
 * Six built-in procedural audio tracks synthesized deterministically via Web Audio math.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export const PROCEDURAL_TRACKS: ProceduralTrackMeta[] = [
  {
    id: 'midnight-synth',
    name: 'Midnight Synth',
    artist: 'STUDIO ARCHIVE 01',
    genre: 'Analog Arpeggio',
    bpm: 112,
    durationSec: 12,
    description: 'Detuned synth arpeggios, warm sub bass, and shimmering harmonic swell.',
    recommendedEngine: 'linear',
    recommendedTheme: 'swiss-minimal',
  },
  {
    id: 'acoustic-pulse',
    name: 'Acoustic Pulse',
    artist: 'CHAMBER SESSIONS',
    genre: 'Plucked Folk',
    bpm: 96,
    durationSec: 12,
    description: 'Crisp plucked acoustic guitar harmonics with organic percussive transients.',
    recommendedEngine: 'mandala',
    recommendedTheme: 'warm-linen',
  },
  {
    id: 'vinyl-lofi',
    name: 'Vinyl Lo-Fi',
    artist: 'LATE NIGHT PRESSING',
    genre: 'Chillhop Rhodes',
    bpm: 82,
    durationSec: 12,
    description: 'Warm Rhodes 7th chords layered over soft vinyl crackle and laid-back pulse.',
    recommendedEngine: 'vinyl',
    recommendedTheme: 'midnight-gold',
  },
  {
    id: 'heartfelt-voice',
    name: 'Heartfelt Voice',
    artist: 'SPOKEN ARCHIVE',
    genre: 'Vocal Cadence',
    bpm: 74,
    durationSec: 10,
    description: 'Expressive syllabic formant phrasing modeled on a spoken dedication.',
    recommendedEngine: 'soundcard',
    recommendedTheme: 'rose-quartz',
  },
  {
    id: 'ocean-swell',
    name: 'Ocean Swell',
    artist: 'FIELD RECORDING 05',
    genre: 'Ambient Surf',
    bpm: 60,
    durationSec: 14,
    description: 'Rolling pink-noise surf waves sculpted by slow coastal tidal envelopes.',
    recommendedEngine: 'ridges',
    recommendedTheme: 'cobalt-press',
  },
  {
    id: 'bass-drop',
    name: 'Bass Drop',
    artist: 'SUBSONIC LABS',
    genre: 'Electronic Impact',
    bpm: 128,
    durationSec: 12,
    description: 'Rising tension build, dramatic silence pocket, and punchy 808 drop.',
    recommendedEngine: 'ridges',
    recommendedTheme: 'cyber-neon',
  },
];

/**
 * Eight museum-grade Swiss editorial color themes with balanced ink, paper, and accent tokens.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export const EDITORIAL_THEMES: EditorialTheme[] = [
  {
    id: 'swiss-minimal',
    name: 'Swiss Minimal',
    tagline: 'Archival off-white & obsidian ink',
    paper: '#fbfaf7',
    ink: '#15151a',
    accent: '#d9483b',
    muted: '#7a7882',
    mat: '#f1efe8',
    isDark: false,
  },
  {
    id: 'midnight-gold',
    name: 'Midnight Gold',
    tagline: 'Obsidian velvet & brushed brass',
    paper: '#111218',
    ink: '#f3ede0',
    accent: '#d8b062',
    accentEnd: '#f0cf85',
    muted: '#8f8b82',
    mat: '#191b24',
    isDark: true,
  },
  {
    id: 'rose-quartz',
    name: 'Rose Quartz',
    tagline: 'Blush cotton & plum espresso',
    paper: '#faf1f2',
    ink: '#3a1d28',
    accent: '#c95c7a',
    accentEnd: '#e68aa2',
    muted: '#8f6c78',
    mat: '#f2e3e6',
    isDark: false,
  },
  {
    id: 'cobalt-press',
    name: 'Cobalt Press',
    tagline: 'Risograph blue on cool newsprint',
    paper: '#f4f7fc',
    ink: '#13389c',
    accent: '#2c68f2',
    accentEnd: '#5c95ff',
    muted: '#6679a8',
    mat: '#e8eef8',
    isDark: false,
  },
  {
    id: 'forest-ink',
    name: 'Forest Ink',
    tagline: 'Botanical pine on sage parchment',
    paper: '#f3f6f1',
    ink: '#153829',
    accent: '#3b7c5b',
    accentEnd: '#5ea07d',
    muted: '#697f73',
    mat: '#e6ece3',
    isDark: false,
  },
  {
    id: 'sunset-gradient',
    name: 'Sunset Gradient',
    tagline: 'Warm dusk paper & coral-violet spectrum',
    paper: '#fff7f2',
    ink: '#2d1c2e',
    accent: '#f05a3c',
    accentEnd: '#8b46d9',
    muted: '#8c6f7e',
    mat: '#f7eae2',
    isDark: false,
  },
  {
    id: 'cyber-neon',
    name: 'Cyber Neon',
    tagline: 'Deep carbon & electric cyan-magenta',
    paper: '#0d0f17',
    ink: '#e5f8ff',
    accent: '#20e3d6',
    accentEnd: '#ff42b3',
    muted: '#7a87a6',
    mat: '#151926',
    isDark: true,
  },
  {
    id: 'warm-linen',
    name: 'Warm Linen',
    tagline: 'Handmade cotton & terracotta ink',
    paper: '#f6efe4',
    ink: '#35261c',
    accent: '#b85c38',
    accentEnd: '#d98856',
    muted: '#8a7768',
    mat: '#ebe1d2',
    isDark: false,
  },
];

export interface VisualEngineMeta {
  id: VisualEngine;
  name: string;
  shortName: string;
  description: string;
}

export const VISUAL_ENGINES: VisualEngineMeta[] = [
  {
    id: 'linear',
    name: 'Linear Bars',
    shortName: 'Linear',
    description: 'Studio equalizer bars with rounded pill caps and adjustable mirror symmetry.',
  },
  {
    id: 'mandala',
    name: 'Circular Mandala',
    shortName: 'Mandala',
    description: '360-degree radial frequency sunburst surrounded by concentric guide rings.',
  },
  {
    id: 'ridges',
    name: 'Topographic Ridges',
    shortName: 'Ridges',
    description: 'Stacked 3D acoustic mountain slices inspired by classic joyplot prints.',
  },
  {
    id: 'vinyl',
    name: 'Vinyl Groove Spiral',
    shortName: 'Vinyl',
    description: 'Continuous Archimedean record groove modulated by live audio amplitude.',
  },
  {
    id: 'soundcard',
    name: 'Sound Card + QR',
    shortName: 'Sound Card',
    description: 'Minimalist framed track or podcast card paired with a scannable QR code.',
  },
];

export interface FrameStyleMeta {
  id: FrameStyle;
  name: string;
  description: string;
}

export const FRAME_STYLES: FrameStyleMeta[] = [
  { id: 'card', name: 'Card', description: 'Crisp Swiss studio card with clean hairline border.' },
  { id: 'stamp', name: 'Perforated Stamp', description: 'Archival postage stamp with scalloped edge.' },
  { id: 'polaroid', name: 'Polaroid', description: 'Weighted instant-film chin for printed captions.' },
  { id: 'poster', name: 'Gallery Poster', description: 'Museum mat border with exhibition colophon.' },
];

export const DEFAULT_SIGNAL_SETTINGS: SignalSettings = {
  barDensity: 96,
  peakSmoothing: 2,
  amplitudeGain: 1.15,
  silenceTrim: 0.03,
  lineThickness: 1.0,
  mirrorSymmetry: 1.0,
};

export const DEFAULT_PALETTE_SETTINGS: PaletteSettings = {
  themeId: 'swiss-minimal',
  useCustomColors: false,
  inkColor: '#15151a',
  accentColor: '#d9483b',
  paperColor: '#fbfaf7',
};

export const DEFAULT_TYPOGRAPHY_SETTINGS: TypographySettings = {
  title: 'Midnight Synth',
  subtitle: 'STUDIO ARCHIVE 01',
  timestamp: '00:12',
  autoTimestamp: true,
  showMetadata: true,
  embedQr: false,
  qrUrl: 'https://soundwave.studio/track/midnight-synth',
  qrCaption: 'SCAN TO LISTEN',
};

export const DEFAULT_STUDIO_CONFIG: StudioConfig = {
  engine: 'linear',
  frame: 'poster',
  trackId: 'midnight-synth',
  signal: DEFAULT_SIGNAL_SETTINGS,
  palette: DEFAULT_PALETTE_SETTINGS,
  typography: DEFAULT_TYPOGRAPHY_SETTINGS,
  exportScale: 2,
};

/**
 * Resolves the active ink, accent, paper, mat, and muted palette colors taking custom
 * overrides into account.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function resolveThemeColors(palette: PaletteSettings): EditorialTheme {
  const base = EDITORIAL_THEMES.find((t) => t.id === palette.themeId) ?? EDITORIAL_THEMES[0];
  if (!palette.useCustomColors) {
    return base;
  }
  return {
    ...base,
    ink: palette.inkColor,
    accent: palette.accentColor,
    accentEnd: undefined,
    paper: palette.paperColor,
  };
}
