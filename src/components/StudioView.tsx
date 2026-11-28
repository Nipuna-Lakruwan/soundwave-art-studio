/*
 * File: src/components/StudioView.tsx
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Primary Swiss editorial workspace for Soundwave Art Studio. Coordinates
 *              real-time Web Audio playback synchronized with the sweeping canvas playhead,
 *              three audio input sources, five visual waveform engines, four editorial frames,
 *              six tactile DSP sliders, eight color themes + custom colors, scannable QR
 *              poster controls, snapshot history, shareable #preset= URLs, and PNG/SVG/WebM export.
 * Change (2026-11-29 by Nipuna Lakruwan): The header export button said "Export 2x PNG" at every
 *              width, which pushed the header 9px past a 375px phone screen and made the whole
 *              page scroll sideways. The "PNG" word is now hidden below the sm breakpoint, the header
 *              buttons use slightly tighter padding and gaps on phones, and the export label no longer wraps.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  BookmarkPlus,
  Check,
  ChevronDown,
  Clock,
  Disc3,
  Download,
  FileCode2,
  Film,
  Frame,
  Link2,
  Mountain,
  Palette,
  QrCode,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Type,
} from 'lucide-react';
import {
  BASE_CANVAS_HEIGHT,
  BASE_CANVAS_WIDTH,
  DEFAULT_SIGNAL_SETTINGS,
  EDITORIAL_THEMES,
  EXPORT_SCALES,
  FRAME_STYLES,
  PROCEDURAL_TRACKS,
  VISUAL_ENGINES,
  resolveThemeColors,
  type AudioInputMode,
  type AudioSourceMeta,
  type ExportScale,
  type FrameStyle,
  type ProceduralTrackId,
  type SavedSnapshot,
  type StudioConfig,
  type VisualEngine,
} from '../types/soundwave';
import { formatDuration, mixAudioBufferToMono, processAudioEnvelope } from '../engine/dsp';
import {
  PROCEDURAL_SAMPLE_RATE,
  createAudioBufferFromSamples,
  synthesizeProceduralSamples,
} from '../engine/proceduralAudio';
import { buildSoundwaveSVG, renderSoundwaveToCanvas } from '../engine/artRenderer';
import { encodeShareablePreset } from '../engine/presetCodec';
import { exportAnimatedReelWebm } from '../engine/videoExporter';
import { TactileSlider } from './TactileSlider';
import { AudioInputPanel } from './AudioInputPanel';
import { PlaybackBar } from './PlaybackBar';
import { HistoryDrawer } from './HistoryDrawer';

interface StudioViewProps {
  config: StudioConfig;
  onChangeConfig: React.Dispatch<React.SetStateAction<StudioConfig>>;
}

const SNAPSHOT_STORAGE_KEY = 'soundwave_art_studio_snapshots_v1';

/**
 * Triggers a clean browser file download for any Blob without leaking object URLs.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Sanitizes a user track title into a clean hyphenated filename slug.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function slugifyTitle(title: string): string {
  const clean = (title || 'soundwave-art')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'soundwave-art';
}

export const StudioView: React.FC<StudioViewProps> = ({ config, onChangeConfig }) => {
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  // Web Audio playback refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const playbackStartCtxTimeRef = useRef<number>(0);
  const playbackOffsetRef = useRef<number>(0);
  const playRafRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);

  // Initial procedural track PCM synthesis (zero network latency, immediate art on boot)
  const initialSynth = useMemo(
    () => synthesizeProceduralSamples(config.trackId, PROCEDURAL_SAMPLE_RATE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const initialTrackMeta =
    PROCEDURAL_TRACKS.find((t) => t.id === config.trackId) ?? PROCEDURAL_TRACKS[0];

  const [pcmSamples, setPcmSamples] = useState<Float32Array>(initialSynth.samples);
  const [sampleRate, setSampleRate] = useState<number>(initialSynth.sampleRate);
  const [inputMode, setInputMode] = useState<AudioInputMode>('procedural');
  const [sourceMeta, setSourceMeta] = useState<AudioSourceMeta>({
    mode: 'procedural',
    label: initialTrackMeta.name,
    detail: initialTrackMeta.genre,
    durationSec: initialSynth.durationSec,
    sampleRate: initialSynth.sampleRate,
    channels: 1,
  });

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [muted, setMuted] = useState(false);

  // UI accordion & drawers
  const [openSections, setOpenSections] = useState({
    audio: true,
    engine: true,
    signal: true,
    palette: false,
    typography: false,
  });
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [reelProgress, setReelProgress] = useState<number | null>(null);
  const [exportBusy, setExportBusy] = useState<'png' | 'svg' | 'webm' | null>(null);

  const [snapshots, setSnapshots] = useState<SavedSnapshot[]>(() => {
    try {
      const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedSnapshot[]) : [];
    } catch {
      return [];
    }
  });

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2600);
  }, []);

  // Process raw PCM samples into bars + Joyplot topographic ridges whenever audio or DSP settings change
  const processedAudio = useMemo(
    () => processAudioEnvelope(pcmSamples, sampleRate, config.signal),
    [pcmSamples, sampleRate, config.signal]
  );

  // Lazily create or retrieve the shared AudioContext
  const ensureAudioContext = useCallback((): AudioContext => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext();
    }
    return audioCtxRef.current;
  }, []);

  const stopPlayback = useCallback((resetOffset = false) => {
    cancelAnimationFrame(playRafRef.current);
    isPlayingRef.current = false;
    setIsPlaying(false);
    if (sourceNodeRef.current) {
      sourceNodeRef.current.onended = null;
      try {
        sourceNodeRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      sourceNodeRef.current.disconnect();
      sourceNodeRef.current = null;
    }
    if (resetOffset) {
      playbackOffsetRef.current = 0;
      setCurrentTimeSec(0);
    }
  }, []);

  // Cleanup Web Audio context on unmount
  useEffect(() => {
    return () => {
      stopPlayback(false);
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
    };
  }, [stopPlayback]);

  // Synchronize mute gain node dynamically
  useEffect(() => {
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = muted ? 0 : 0.88;
    }
  }, [muted]);

  // Starts playback from a specified second offset
  const startPlaybackFrom = useCallback(
    (offsetSec: number) => {
      const ctx = ensureAudioContext();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      // Build playable AudioBuffer on demand if we switched tracks or booted fresh
      if (!audioBufferRef.current) {
        audioBufferRef.current = createAudioBufferFromSamples(ctx, pcmSamples, sampleRate);
      }

      const buffer = audioBufferRef.current;
      const duration = buffer.duration;
      const clampedOffset = Math.max(0, Math.min(duration - 0.02, offsetSec));

      // Tear down any existing node before spawning a new one
      if (sourceNodeRef.current) {
        sourceNodeRef.current.onended = null;
        try {
          sourceNodeRef.current.stop();
        } catch {
          // ignore
        }
        sourceNodeRef.current.disconnect();
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loopEnabled;

      const gainNode = ctx.createGain();
      gainNode.gain.value = muted ? 0 : 0.88;
      source.connect(gainNode);
      gainNode.connect(ctx.destination);

      sourceNodeRef.current = source;
      gainNodeRef.current = gainNode;
      playbackStartCtxTimeRef.current = ctx.currentTime;
      playbackOffsetRef.current = clampedOffset;
      isPlayingRef.current = true;
      setIsPlaying(true);

      source.onended = () => {
        if (!source.loop && isPlayingRef.current) {
          stopPlayback(true);
        }
      };

      source.start(0, clampedOffset);

      const updateLoop = () => {
        if (!isPlayingRef.current || !audioCtxRef.current) return;
        const elapsed = audioCtxRef.current.currentTime - playbackStartCtxTimeRef.current;
        const rawPos = playbackOffsetRef.current + elapsed;
        const pos = loopEnabled ? rawPos % duration : Math.min(duration, rawPos);
        setCurrentTimeSec(pos);
        playRafRef.current = requestAnimationFrame(updateLoop);
      };
      cancelAnimationFrame(playRafRef.current);
      playRafRef.current = requestAnimationFrame(updateLoop);
    },
    [ensureAudioContext, loopEnabled, muted, pcmSamples, sampleRate, stopPlayback]
  );

  // Sync loop property on active source node when toggled mid-playback
  useEffect(() => {
    if (sourceNodeRef.current) {
      sourceNodeRef.current.loop = loopEnabled;
    }
  }, [loopEnabled]);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      // Save current time before stopping
      if (audioCtxRef.current && audioBufferRef.current) {
        const elapsed = audioCtxRef.current.currentTime - playbackStartCtxTimeRef.current;
        const rawPos = playbackOffsetRef.current + elapsed;
        const duration = audioBufferRef.current.duration;
        const pausedAt = loopEnabled ? rawPos % duration : Math.min(duration, rawPos);
        playbackOffsetRef.current = pausedAt;
        setCurrentTimeSec(pausedAt);
      }
      stopPlayback(false);
    } else {
      startPlaybackFrom(playbackOffsetRef.current);
    }
  }, [isPlaying, loopEnabled, startPlaybackFrom, stopPlayback]);

  const handleSeek = useCallback(
    (ratio: number) => {
      const targetSec = Math.max(0, Math.min(processedAudio.durationSec, ratio * processedAudio.durationSec));
      playbackOffsetRef.current = targetSec;
      setCurrentTimeSec(targetSec);
      if (isPlayingRef.current) {
        startPlaybackFrom(targetSec);
      }
    },
    [processedAudio.durationSec, startPlaybackFrom]
  );

  // Switch between the 6 built-in procedural tracks
  const handleSelectProceduralTrack = useCallback(
    (trackId: ProceduralTrackId) => {
      stopPlayback(true);
      audioBufferRef.current = null;
      const synth = synthesizeProceduralSamples(trackId, PROCEDURAL_SAMPLE_RATE);
      const meta = PROCEDURAL_TRACKS.find((t) => t.id === trackId) ?? PROCEDURAL_TRACKS[0];

      setPcmSamples(synth.samples);
      setSampleRate(synth.sampleRate);
      setInputMode('procedural');
      setSourceMeta({
        mode: 'procedural',
        label: meta.name,
        detail: meta.genre,
        durationSec: synth.durationSec,
        sampleRate: synth.sampleRate,
        channels: 1,
      });

      onChangeConfig((prev) => ({
        ...prev,
        trackId,
        typography: {
          ...prev.typography,
          title: meta.name,
          subtitle: meta.artist,
          timestamp: formatDuration(synth.durationSec),
          qrUrl: `https://soundwave.studio/track/${trackId}`,
        },
      }));
      showToast(`Loaded procedural track: ${meta.name}`);
    },
    [onChangeConfig, showToast, stopPlayback]
  );

  // Decode uploaded audio file or live microphone MediaRecorder blob via Web Audio API
  const handleDecodeAudioBlob = useCallback(
    async (blob: Blob, label: string, mode: 'upload' | 'microphone') => {
      stopPlayback(true);
      const ctx = ensureAudioContext();
      const arrayBuf = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      const mono = mixAudioBufferToMono(decoded);

      audioBufferRef.current = decoded;
      setPcmSamples(mono);
      setSampleRate(decoded.sampleRate);
      setInputMode(mode);

      const cleanTitle = label.replace(/\.[^/.]+$/, '').slice(0, 42);
      setSourceMeta({
        mode,
        label: cleanTitle,
        detail: mode === 'microphone' ? 'Live Voice Capture' : 'Uploaded Audio',
        durationSec: decoded.duration,
        sampleRate: decoded.sampleRate,
        channels: decoded.numberOfChannels,
      });

      onChangeConfig((prev) => ({
        ...prev,
        typography: {
          ...prev.typography,
          title: cleanTitle,
          subtitle: mode === 'microphone' ? 'LIVE MICROPHONE RECORDING' : 'IMPORTED AUDIO FILE',
          timestamp: formatDuration(decoded.duration),
        },
      }));
      showToast(
        mode === 'microphone'
          ? `Captured voice note (${formatDuration(decoded.duration)})`
          : `Decoded ${cleanTitle}`
      );
    },
    [ensureAudioContext, onChangeConfig, showToast, stopPlayback]
  );

  // Render preview canvas whenever artwork config, processed audio, or playhead changes
  const activePlayhead =
    isPlaying || currentTimeSec > 0.01
      ? Math.max(0, Math.min(1, currentTimeSec / Math.max(0.01, processedAudio.durationSec)))
      : null;

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    renderSoundwaveToCanvas(canvas, processedAudio, config, {
      playhead: activePlayhead,
      scale: dpr,
    });
  }, [activePlayhead, config, processedAudio]);

  // Export High-Resolution PNG (1x / 2x / 4x / 6x)
  const handleExportPng = useCallback(() => {
    setExportBusy('png');
    try {
      const exportCanvas = document.createElement('canvas');
      renderSoundwaveToCanvas(exportCanvas, processedAudio, config, {
        playhead: null,
        scale: config.exportScale,
      });
      exportCanvas.toBlob((blob) => {
        if (blob) {
          triggerBlobDownload(
            blob,
            `${slugifyTitle(config.typography.title)}-${config.engine}-${config.exportScale}x.png`
          );
          showToast(
            `Exported ${BASE_CANVAS_WIDTH * config.exportScale} x ${BASE_CANVAS_HEIGHT * config.exportScale} px PNG`
          );
        }
        setExportBusy(null);
      }, 'image/png');
    } catch {
      setExportBusy(null);
      showToast('Failed to export PNG.');
    }
  }, [config, processedAudio, showToast]);

  // Export Resolution-Independent Vector SVG
  const handleExportSvg = useCallback(() => {
    setExportBusy('svg');
    try {
      const svgText = buildSoundwaveSVG(processedAudio, config);
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      triggerBlobDownload(
        blob,
        `${slugifyTitle(config.typography.title)}-${config.engine}.svg`
      );
      showToast('Exported resolution-independent Vector SVG');
    } catch {
      showToast('Failed to build SVG.');
    } finally {
      setExportBusy(null);
    }
  }, [config, processedAudio, showToast]);

  // Export Animated Playing Reel WebM Video
  const handleExportWebm = useCallback(async () => {
    if (exportBusy) return;
    stopPlayback(false);
    setExportBusy('webm');
    setReelProgress(0);
    try {
      const ctx = ensureAudioContext();
      if (!audioBufferRef.current) {
        audioBufferRef.current = createAudioBufferFromSamples(ctx, pcmSamples, sampleRate);
      }
      const result = await exportAnimatedReelWebm(
        processedAudio,
        config,
        audioBufferRef.current,
        (ratio) => setReelProgress(ratio)
      );
      triggerBlobDownload(
        result.blob,
        `${slugifyTitle(config.typography.title)}-${config.engine}-reel.webm`
      );
      showToast(`Exported ${result.durationSec.toFixed(0)}s animated WebM reel`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'WebM export is unsupported in this browser.');
    } finally {
      setReelProgress(null);
      setExportBusy(null);
    }
  }, [config, ensureAudioContext, exportBusy, pcmSamples, processedAudio, sampleRate, showToast, stopPlayback]);

  // Save Snapshot to localStorage History Drawer
  const handleSaveSnapshot = useCallback(() => {
    const thumbCanvas = document.createElement('canvas');
    renderSoundwaveToCanvas(thumbCanvas, processedAudio, config, {
      playhead: null,
      scale: 0.35,
    });
    const newSnap: SavedSnapshot = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: `${config.typography.title || 'Soundwave'} (${config.engine})`,
      createdAt: Date.now(),
      thumbnailDataUrl: thumbCanvas.toDataURL('image/png'),
      config: JSON.parse(JSON.stringify(config)) as StudioConfig,
    };

    setSnapshots((prev) => {
      const updated = [newSnap, ...prev].slice(0, 24);
      try {
        localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota overflow gracefully
      }
      return updated;
    });
    showToast('Saved snapshot to history');
  }, [config, processedAudio, showToast]);

  const handleRestoreSnapshot = useCallback(
    (snap: SavedSnapshot) => {
      onChangeConfig(snap.config);
      if (snap.config.trackId !== config.trackId && inputMode === 'procedural') {
        const synth = synthesizeProceduralSamples(snap.config.trackId, PROCEDURAL_SAMPLE_RATE);
        audioBufferRef.current = null;
        setPcmSamples(synth.samples);
        setSampleRate(synth.sampleRate);
      }
      setHistoryOpen(false);
      showToast(`Restored "${snap.label}"`);
    },
    [config.trackId, inputMode, onChangeConfig, showToast]
  );

  const handleDeleteSnapshot = useCallback((id: string) => {
    setSnapshots((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  }, []);

  // Copy Shareable #preset=... Link
  const handleCopyPresetLink = useCallback(async () => {
    const token = encodeShareablePreset(config);
    const shareUrl = `${window.location.origin}${window.location.pathname}#preset=${token}`;
    window.history.replaceState(null, '', `#preset=${token}`);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      showToast('Shareable #preset link copied to clipboard');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast('Preset hash updated in address bar');
    }
  }, [config, showToast]);

  const activeTheme = resolveThemeColors(config.palette);

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const engineIcons: Record<VisualEngine, React.FC<{ className?: string }>> = {
    linear: AudioWaveform,
    mandala: Radio,
    ridges: Mountain,
    vinyl: Disc3,
    soundcard: QrCode,
  };

  return (
    <div className="studio-backdrop flex min-h-screen flex-col text-[#141418]">
      {/* Top Swiss Editorial Studio Header */}
      <header className="sticky top-0 z-30 border-b border-black/8 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-2 px-4 sm:gap-3 lg:px-6">
          {/* Left Brand Lockup */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#141418] text-white shadow-xs">
              <AudioWaveform className="h-4 w-4" />
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-[#141418]">
                Soundwave Art <span className="font-editorial text-lg font-normal italic">Studio</span>
              </h1>
              <span className="hidden rounded-full border border-black/10 bg-[#f4f2f9] px-2 py-0.5 font-mono-tech text-[10px] font-medium text-[#5c596b] sm:inline-block">
                AUDIO PRINT LAB
              </span>
            </div>
          </div>

          {/* Center Live DSP Telemetry Pill */}
          <div className="hidden items-center gap-3 rounded-full border border-black/8 bg-[#f5f3fa] px-3.5 py-1 font-mono-tech text-[10.5px] text-[#4c495a] xl:flex">
            <span className="flex items-center gap-1.5">
              <Activity className="h-3 w-3 text-[#d9483b]" />
              PEAK {processedAudio.peakDb.toFixed(1)} dB
            </span>
            <span className="h-3 w-px bg-black/12" />
            <span>RMS {processedAudio.rmsDb.toFixed(1)} dB</span>
            <span className="h-3 w-px bg-black/12" />
            <span>BINS {processedAudio.bars.length}</span>
            {processedAudio.trimmedRatio > 0.005 && (
              <>
                <span className="h-3 w-px bg-black/12" />
                <span>TRIM {(processedAudio.trimmedRatio * 100).toFixed(0)}%</span>
              </>
            )}
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleSaveSnapshot}
              className="flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-2.5 py-1.5 sm:px-3 text-xs font-medium text-[#1b1b22] transition-colors hover:bg-[#f2f0f8]"
              title="Save current variation to snapshot history"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Snapshot</span>
            </button>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-2.5 py-1.5 sm:px-3 text-xs font-medium text-[#1b1b22] transition-colors hover:bg-[#f2f0f8]"
              title="Open saved snapshots"
            >
              <Clock className="h-3.5 w-3.5" />
              <span className="font-mono-tech text-[11px]">{snapshots.length}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyPresetLink()}
              className="flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-2.5 py-1.5 sm:px-3 text-xs font-medium text-[#1b1b22] transition-colors hover:bg-[#f2f0f8]"
              title="Copy shareable #preset= URL"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{copiedLink ? 'Copied' : 'Share'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportPng}
              disabled={exportBusy !== null}
              className="flex items-center gap-1.5 rounded-full bg-[#141418] px-3 py-1.5 whitespace-nowrap sm:px-3.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#2a2a34] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export {config.exportScale}x<span className="hidden sm:inline"> PNG</span></span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Swiss Studio Stage */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-5 p-4 lg:flex-row lg:p-6">
        {/* Left / Center Artwork Preview Stage */}
        <section className="flex min-w-0 flex-1 flex-col items-center justify-between gap-4">
          {/* Quick Engine & Frame Strip above Canvas */}
          <div className="flex w-full max-w-[660px] flex-wrap items-center justify-center gap-2">
            <div className="flex flex-wrap items-center justify-center gap-1 rounded-full border border-black/8 bg-white/85 p-1 shadow-xs backdrop-blur-md">
              {VISUAL_ENGINES.map((eng) => {
                const Icon = engineIcons[eng.id];
                const active = config.engine === eng.id;
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        engine: eng.id,
                        typography:
                          eng.id === 'soundcard'
                            ? { ...prev.typography, embedQr: true }
                            : prev.typography,
                      }))
                    }
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-all ${
                      active
                        ? 'bg-[#141418] text-white shadow-xs'
                        : 'text-[#555264] hover:bg-black/5 hover:text-[#141418]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{eng.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Museum Artwork Canvas Container */}
          <div className="relative flex w-full flex-1 items-center justify-center py-1">
            <div className="relative w-full max-w-[490px] transition-transform duration-300">
              <canvas
                ref={previewCanvasRef}
                aria-label="Soundwave Art Studio live artwork preview"
                className="block h-auto w-full rounded-2xl shadow-[0_24px_60px_-20px_rgba(20,20,30,0.22)]"
              />
            </div>

            {toast && (
              <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-[#141418]/92 px-4 py-1.5 font-mono-tech text-[11px] text-white shadow-lg backdrop-blur-xs">
                {toast}
              </div>
            )}
          </div>

          {/* Floating Synchronized Playback Transport Bar */}
          <PlaybackBar
            isPlaying={isPlaying}
            currentTimeSec={currentTimeSec}
            durationSec={processedAudio.durationSec}
            bars={processedAudio.bars}
            loop={loopEnabled}
            muted={muted}
            trackLabel={`${sourceMeta.label} (${sourceMeta.detail})`}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onToggleLoop={() => setLoopEnabled((v) => !v)}
            onToggleMute={() => setMuted((v) => !v)}
          />
        </section>

        {/* Right Floating White Swiss Inspector Sidebar */}
        <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-3xl border border-black/8 bg-white/95 shadow-[0_12px_36px_-16px_rgba(20,20,30,0.14)] backdrop-blur-md lg:h-[calc(100vh-6.5rem)] lg:w-[392px]">
          <div className="thin-scrollbar flex-1 divide-y divide-black/7 overflow-y-auto px-4 py-2">
            {/* Section 1: Audio Source (3 Inputs) */}
            <div className="py-3">
              <button
                type="button"
                onClick={() => toggleSection('audio')}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#141418]">
                  <Sparkles className="h-3.5 w-3.5 text-[#5c596b]" />
                  01. Audio Input Source
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#6c697a] transition-transform ${
                    openSections.audio ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openSections.audio && (
                <div className="mt-3">
                  <AudioInputPanel
                    activeMode={inputMode}
                    activeTrackId={config.trackId}
                    sourceMeta={sourceMeta}
                    onSelectMode={setInputMode}
                    onSelectProceduralTrack={handleSelectProceduralTrack}
                    onDecodeAudioBlob={handleDecodeAudioBlob}
                  />
                </div>
              )}
            </div>

            {/* Section 2: Visual Engine & Editorial Frame */}
            <div className="py-3">
              <button
                type="button"
                onClick={() => toggleSection('engine')}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#141418]">
                  <Frame className="h-3.5 w-3.5 text-[#5c596b]" />
                  02. Visual Engine & Frame
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#6c697a] transition-transform ${
                    openSections.engine ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openSections.engine && (
                <div className="mt-3 space-y-3">
                  <div className="space-y-1.5">
                    {VISUAL_ENGINES.map((eng) => {
                      const Icon = engineIcons[eng.id];
                      const selected = config.engine === eng.id;
                      return (
                        <button
                          key={eng.id}
                          type="button"
                          onClick={() =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              engine: eng.id,
                              typography:
                                eng.id === 'soundcard'
                                  ? { ...prev.typography, embedQr: true }
                                  : prev.typography,
                            }))
                          }
                          className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-all ${
                            selected
                              ? 'border-[#141418] bg-[#141418] text-white'
                              : 'border-black/8 bg-[#f7f6fb] text-[#1a1a22] hover:border-black/20 hover:bg-white'
                          }`}
                        >
                          <Icon
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              selected ? 'text-white' : 'text-[#555264]'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">{eng.name}</div>
                            <div
                              className={`text-[10.5px] leading-snug ${
                                selected ? 'text-white/75' : 'text-[#6c687c]'
                              }`}
                            >
                              {eng.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* 4 Editorial Frames */}
                  <div>
                    <div className="mb-1.5 font-mono-tech text-[10px] font-medium uppercase tracking-wider text-[#6e6b7c]">
                      Editorial Print Frame
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {FRAME_STYLES.map((frame) => {
                        const selected = config.frame === frame.id;
                        return (
                          <button
                            key={frame.id}
                            type="button"
                            onClick={() =>
                              onChangeConfig((prev) => ({ ...prev, frame: frame.id as FrameStyle }))
                            }
                            className={`rounded-xl border px-2.5 py-2 text-left transition-all ${
                              selected
                                ? 'border-[#141418] bg-[#141418] text-white'
                                : 'border-black/8 bg-[#f7f6fb] text-[#1c1b22] hover:border-black/20 hover:bg-white'
                            }`}
                          >
                            <div className="text-[11px] font-semibold">{frame.name}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Section 3: Signal Processing Sliders */}
            <div className="py-3">
              <button
                type="button"
                onClick={() => toggleSection('signal')}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#141418]">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#5c596b]" />
                  03. Signal Processing
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#6c697a] transition-transform ${
                    openSections.signal ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openSections.signal && (
                <div className="mt-3 space-y-2">
                  <TactileSlider
                    label="Bar Density"
                    value={config.signal.barDensity}
                    defaultValue={DEFAULT_SIGNAL_SETTINGS.barDensity}
                    min={24}
                    max={180}
                    step={2}
                    formatValue={(v) => `${Math.round(v)} bins`}
                    onChange={(v) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        signal: { ...prev.signal, barDensity: Math.round(v) },
                      }))
                    }
                  />
                  <TactileSlider
                    label="Peak Smoothing"
                    value={config.signal.peakSmoothing}
                    defaultValue={DEFAULT_SIGNAL_SETTINGS.peakSmoothing}
                    min={0}
                    max={8}
                    step={1}
                    formatValue={(v) => (v === 0 ? 'Raw' : `±${Math.round(v)} avg`)}
                    onChange={(v) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        signal: { ...prev.signal, peakSmoothing: Math.round(v) },
                      }))
                    }
                  />
                  <TactileSlider
                    label="Amplitude Gain"
                    value={config.signal.amplitudeGain}
                    defaultValue={DEFAULT_SIGNAL_SETTINGS.amplitudeGain}
                    min={0.4}
                    max={2.4}
                    step={0.05}
                    formatValue={(v) => `${v.toFixed(2)}x`}
                    onChange={(v) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        signal: { ...prev.signal, amplitudeGain: v },
                      }))
                    }
                  />
                  <TactileSlider
                    label="Silence Trim"
                    value={config.signal.silenceTrim}
                    defaultValue={DEFAULT_SIGNAL_SETTINGS.silenceTrim}
                    min={0}
                    max={0.22}
                    step={0.005}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        signal: { ...prev.signal, silenceTrim: v },
                      }))
                    }
                  />
                  <TactileSlider
                    label="Line Thickness"
                    value={config.signal.lineThickness}
                    defaultValue={DEFAULT_SIGNAL_SETTINGS.lineThickness}
                    min={0.45}
                    max={2.0}
                    step={0.05}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        signal: { ...prev.signal, lineThickness: v },
                      }))
                    }
                  />
                  <TactileSlider
                    label="Mirror Symmetry"
                    value={config.signal.mirrorSymmetry}
                    defaultValue={DEFAULT_SIGNAL_SETTINGS.mirrorSymmetry}
                    min={0}
                    max={1}
                    step={0.05}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        signal: { ...prev.signal, mirrorSymmetry: v },
                      }))
                    }
                  />

                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          signal: { ...DEFAULT_SIGNAL_SETTINGS },
                        }))
                      }
                      className="flex items-center gap-1 rounded-lg px-2 py-1 font-mono-tech text-[10px] text-[#6a6779] transition-colors hover:bg-black/5 hover:text-[#141418]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset DSP Defaults
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Section 4: 8 Editorial Color Themes + Custom Palette */}
            <div className="py-3">
              <button
                type="button"
                onClick={() => toggleSection('palette')}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#141418]">
                  <Palette className="h-3.5 w-3.5 text-[#5c596b]" />
                  04. Color Theme & Paper
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#6c697a] transition-transform ${
                    openSections.palette ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openSections.palette && (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-1.5">
                    {EDITORIAL_THEMES.map((theme) => {
                      const selected =
                        !config.palette.useCustomColors && config.palette.themeId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              palette: {
                                themeId: theme.id,
                                useCustomColors: false,
                                inkColor: theme.ink,
                                accentColor: theme.accent,
                                paperColor: theme.paper,
                              },
                            }))
                          }
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all ${
                            selected
                              ? 'border-[#141418] bg-[#141418] text-white'
                              : 'border-black/8 bg-[#f7f6fb] text-[#1a1a22] hover:border-black/20 hover:bg-white'
                          }`}
                        >
                          <div className="flex shrink-0 -space-x-1">
                            <span
                              className="h-4 w-4 rounded-full border border-black/15"
                              style={{ backgroundColor: theme.paper }}
                            />
                            <span
                              className="h-4 w-4 rounded-full border border-black/15"
                              style={{ backgroundColor: theme.ink }}
                            />
                            <span
                              className="h-4 w-4 rounded-full border border-black/15"
                              style={{ backgroundColor: theme.accent }}
                            />
                          </div>
                          <span className="truncate text-[11px] font-medium">{theme.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Ink / Accent / Paper Color Pickers */}
                  <div className="rounded-xl border border-black/8 bg-[#f7f6fb] p-3">
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#555264]">
                        Custom Ink / Accent / Paper
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            palette: {
                              ...prev.palette,
                              useCustomColors: !prev.palette.useCustomColors,
                              inkColor: activeTheme.ink,
                              accentColor: activeTheme.accent,
                              paperColor: activeTheme.paper,
                            },
                          }))
                        }
                        className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-medium transition-colors ${
                          config.palette.useCustomColors
                            ? 'bg-[#141418] text-white'
                            : 'bg-white text-[#555264] border border-black/10'
                        }`}
                      >
                        {config.palette.useCustomColors ? 'Custom On' : 'Override'}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { label: 'Ink', key: 'inkColor' },
                          { label: 'Accent', key: 'accentColor' },
                          { label: 'Paper', key: 'paperColor' },
                        ] as const
                      ).map((swatch) => (
                        <label
                          key={swatch.key}
                          className="flex cursor-pointer flex-col items-center gap-1 rounded-lg bg-white p-1.5 border border-black/8"
                        >
                          <input
                            type="color"
                            value={config.palette[swatch.key]}
                            onChange={(e) =>
                              onChangeConfig((prev) => ({
                                ...prev,
                                palette: {
                                  ...prev.palette,
                                  useCustomColors: true,
                                  [swatch.key]: e.target.value,
                                },
                              }))
                            }
                            className="h-6 w-full cursor-pointer rounded border-0 bg-transparent p-0"
                          />
                          <span className="font-mono-tech text-[9.5px] text-[#5c596b]">
                            {swatch.label}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Section 5: Typography & Scannable QR Code */}
            <div className="py-3">
              <button
                type="button"
                onClick={() => toggleSection('typography')}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#141418]">
                  <Type className="h-3.5 w-3.5 text-[#5c596b]" />
                  05. Typography & QR Link
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#6c697a] transition-transform ${
                    openSections.typography ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openSections.typography && (
                <div className="mt-3 space-y-2.5">
                  <div>
                    <label className="mb-1 block font-mono-tech text-[10px] uppercase text-[#666376]">
                      Track Title
                    </label>
                    <input
                      type="text"
                      value={config.typography.title}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          typography: { ...prev.typography, title: e.target.value },
                        }))
                      }
                      placeholder="Enter track or memory title"
                      className="w-full rounded-xl border border-black/10 bg-[#f7f6fb] px-3 py-2 text-xs text-[#141418] focus:border-[#141418] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-mono-tech text-[10px] uppercase text-[#666376]">
                      Artist / Subtitle
                    </label>
                    <input
                      type="text"
                      value={config.typography.subtitle}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          typography: { ...prev.typography, subtitle: e.target.value },
                        }))
                      }
                      placeholder="Artist name, date, or dedication"
                      className="w-full rounded-xl border border-black/10 bg-[#f7f6fb] px-3 py-2 text-xs text-[#141418] focus:border-[#141418] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block font-mono-tech text-[10px] uppercase text-[#666376]">
                        Timestamp
                      </label>
                      <input
                        type="text"
                        value={
                          config.typography.autoTimestamp
                            ? formatDuration(processedAudio.durationSec)
                            : config.typography.timestamp
                        }
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            typography: {
                              ...prev.typography,
                              autoTimestamp: false,
                              timestamp: e.target.value,
                            },
                          }))
                        }
                        className="w-full rounded-xl border border-black/10 bg-[#f7f6fb] px-3 py-2 font-mono-tech text-xs text-[#141418] focus:border-[#141418] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            typography: {
                              ...prev.typography,
                              showMetadata: !prev.typography.showMetadata,
                            },
                          }))
                        }
                        className={`h-[34px] rounded-xl border text-[11px] font-medium transition-colors ${
                          config.typography.showMetadata
                            ? 'border-[#141418] bg-[#141418] text-white'
                            : 'border-black/10 bg-[#f7f6fb] text-[#555264]'
                        }`}
                      >
                        {config.typography.showMetadata ? 'Labels Visible' : 'Labels Hidden'}
                      </button>
                    </div>
                  </div>

                  {/* Scannable QR Code Embed Box */}
                  <div className="rounded-xl border border-black/8 bg-[#f7f6fb] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#141418]">
                        <QrCode className="h-3.5 w-3.5" />
                        Scannable QR Code
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            typography: {
                              ...prev.typography,
                              embedQr: !prev.typography.embedQr,
                            },
                          }))
                        }
                        className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-medium transition-colors ${
                          config.engine === 'soundcard' || config.typography.embedQr
                            ? 'bg-[#141418] text-white'
                            : 'bg-white text-[#555264] border border-black/10'
                        }`}
                      >
                        {config.engine === 'soundcard'
                          ? 'Active in Card'
                          : config.typography.embedQr
                            ? 'Enabled'
                            : 'Off'}
                      </button>
                    </div>
                    <input
                      type="url"
                      value={config.typography.qrUrl}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          typography: { ...prev.typography, qrUrl: e.target.value },
                        }))
                      }
                      placeholder="https://open.spotify.com/track/..."
                      className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 font-mono-tech text-[11px] text-[#141418] focus:border-[#141418] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={config.typography.qrCaption}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          typography: { ...prev.typography, qrCaption: e.target.value },
                        }))
                      }
                      placeholder="SCAN TO LISTEN"
                      className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 font-mono-tech text-[10.5px] uppercase text-[#141418] focus:border-[#141418] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sticky Bottom Export Suite Dock */}
          <div className="border-t border-black/8 bg-[#faf9fd] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#5d5a6d]">
                Print Resolution
              </span>
              <span className="font-mono-tech text-[10px] text-[#757184]">
                {BASE_CANVAS_WIDTH * config.exportScale} x {BASE_CANVAS_HEIGHT * config.exportScale} px
              </span>
            </div>

            {/* 1x / 2x / 4x / 6x Scale Selector */}
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#eceaf3] p-1">
              {EXPORT_SCALES.map((sc) => {
                const active = config.exportScale === sc;
                return (
                  <button
                    key={sc}
                    type="button"
                    onClick={() =>
                      onChangeConfig((prev) => ({ ...prev, exportScale: sc as ExportScale }))
                    }
                    className={`rounded-lg py-1 font-mono-tech text-[11px] font-semibold transition-all ${
                      active
                        ? 'bg-[#141418] text-white shadow-xs'
                        : 'text-[#5b586b] hover:text-[#141418]'
                    }`}
                  >
                    {sc}x
                  </button>
                );
              })}
            </div>

            {/* PNG / Vector SVG / Animated WebM Reel Action Buttons */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={handleExportPng}
                disabled={exportBusy !== null}
                className="flex items-center justify-center gap-1.5 rounded-full bg-[#141418] py-2 text-[11px] font-medium text-white transition-colors hover:bg-[#2a2a35] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                PNG
              </button>

              <button
                type="button"
                onClick={handleExportSvg}
                disabled={exportBusy !== null}
                className="flex items-center justify-center gap-1.5 rounded-full border border-black/12 bg-white py-2 text-[11px] font-medium text-[#141418] transition-colors hover:bg-[#f0eef7] disabled:opacity-50"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                SVG
              </button>

              <button
                type="button"
                onClick={() => void handleExportWebm()}
                disabled={exportBusy !== null}
                className="flex items-center justify-center gap-1.5 rounded-full border border-black/12 bg-white py-2 text-[11px] font-medium text-[#141418] transition-colors hover:bg-[#f0eef7] disabled:opacity-50"
                title="Record animated playhead WebM reel"
              >
                <Film className="h-3.5 w-3.5" />
                {reelProgress !== null ? `${Math.round(reelProgress * 100)}%` : 'WebM'}
              </button>
            </div>
          </div>
        </aside>
      </main>

      {/* Slide-Over Snapshot History Drawer */}
      <HistoryDrawer
        open={historyOpen}
        snapshots={snapshots}
        onClose={() => setHistoryOpen(false)}
        onRestore={handleRestoreSnapshot}
        onDelete={handleDeleteSnapshot}
      />
    </div>
  );
};
