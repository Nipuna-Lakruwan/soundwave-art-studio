/*
 * File: src/components/PlaybackBar.tsx
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Minimalist floating Swiss studio audio playback transport bar synchronized to
 *              the live playhead sweeping across the artwork. Features Play/Pause, click/drag
 *              waveform scrubber rail, loop toggle, and tabular monospace timecode display.
 */

import React, { useRef } from 'react';
import { Pause, Play, Repeat, Volume2, VolumeX } from 'lucide-react';
import { formatDuration } from '../engine/dsp';

interface PlaybackBarProps {
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  bars: number[];
  loop: boolean;
  muted: boolean;
  trackLabel: string;
  onTogglePlay: () => void;
  onSeek: (ratio: number) => void;
  onToggleLoop: () => void;
  onToggleMute: () => void;
}

export const PlaybackBar: React.FC<PlaybackBarProps> = ({
  isPlaying,
  currentTimeSec,
  durationSec,
  bars,
  loop,
  muted,
  trackLabel,
  onTogglePlay,
  onSeek,
  onToggleLoop,
  onToggleMute,
}) => {
  const railRef = useRef<HTMLDivElement>(null);
  const progress = durationSec > 0 ? Math.max(0, Math.min(1, currentTimeSec / durationSec)) : 0;

  // Downsample preview bars to 48 compact tactile ticks for the scrubber strip
  const miniBars = (() => {
    const target = 48;
    if (bars.length <= target) return bars;
    const out: number[] = [];
    for (let i = 0; i < target; i++) {
      const idx = Math.floor((i / target) * bars.length);
      out.push(bars[idx]);
    }
    return out;
  })();

  const seekFromPointer = (clientX: number) => {
    const el = railRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio);
  };

  return (
    <div className="flex w-full max-w-[540px] items-center gap-3 rounded-2xl border border-black/8 bg-white/92 px-3.5 py-2.5 shadow-sm backdrop-blur-md">
      {/* Crisp Dark Pill Play/Pause Button */}
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? 'Pause audio playback' : 'Play audio playback'}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#141418] text-white transition-transform hover:bg-[#2a2a34] active:scale-95"
      >
        {isPlaying ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="ml-0.5 h-4 w-4 fill-current" />
        )}
      </button>

      {/* Interactive Mini-Waveform Scrubber */}
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center justify-between">
          <span className="truncate text-[11px] font-medium text-[#1b1b22]">{trackLabel}</span>
          <span className="ml-2 shrink-0 font-mono-tech text-[10px] text-[#6d6a7c]">
            {formatDuration(currentTimeSec)} / {formatDuration(durationSec)}
          </span>
        </div>

        <div
          ref={railRef}
          role="slider"
          tabIndex={0}
          aria-label="Audio playback scrubber"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            seekFromPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            seekFromPointer(e.clientX);
          }}
          className="relative flex h-6 cursor-pointer items-center gap-[2px] select-none"
        >
          {miniBars.map((amp, i) => {
            const barRatio = i / Math.max(1, miniBars.length - 1);
            const active = barRatio <= progress;
            return (
              <span
                key={i}
                className={`flex-1 rounded-full transition-colors ${
                  active ? 'bg-[#141418]' : 'bg-[#d9d6e4]'
                }`}
                style={{ height: `${Math.max(18, Math.round(amp * 100))}%` }}
              />
            );
          })}

          {/* Crisp playhead cursor needle */}
          <span
            className="pointer-events-none absolute inset-y-0 w-[2px] rounded-full bg-[#d9483b]"
            style={{ left: `calc(${progress * 100}% - 1px)` }}
          />
        </div>
      </div>

      {/* Loop & Mute utility controls */}
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onToggleLoop}
          title={loop ? 'Loop enabled' : 'Loop disabled'}
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
            loop
              ? 'bg-[#141418] text-white'
              : 'text-[#6a6778] hover:bg-black/5 hover:text-[#141418]'
          }`}
        >
          <Repeat className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Unmute audio' : 'Mute audio'}
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
            muted
              ? 'bg-[#ece9f2] text-[#d9483b]'
              : 'text-[#6a6778] hover:bg-black/5 hover:text-[#141418]'
          }`}
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
};
