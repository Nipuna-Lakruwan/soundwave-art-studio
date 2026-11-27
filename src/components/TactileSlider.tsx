/*
 * File: src/components/TactileSlider.tsx
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Tactile full-width scrubbable fill-bar slider inspired by minimalist Swiss
 *              studio hardware. Supports pointer drag scrubbing, keyboard accessibility,
 *              bottom scale ticks, JetBrains Mono readouts, and one-click reset to default.
 */

import React, { useCallback, useRef } from 'react';
import { RotateCcw } from 'lucide-react';

interface TactileSliderProps {
  label: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step?: number;
  formatValue: (val: number) => string;
  onChange: (val: number) => void;
}

export const TactileSlider: React.FC<TactileSliderProps> = ({
  label,
  value,
  defaultValue,
  min,
  max,
  step = 0.01,
  formatValue,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const ratio = Math.max(0, Math.min(1, (value - min) / Math.max(0.0001, max - min)));
  const isModified = Math.abs(value - defaultValue) > step * 0.5;

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const rawRatio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const rawValue = min + rawRatio * (max - min);
      const snapped = Math.round(rawValue / step) * step;
      const clamped = Math.max(min, Math.min(max, Number(snapped.toFixed(4))));
      onChange(clamped);
    },
    [max, min, onChange, step]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button[data-reset="true"]')) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateFromClientX(e.clientX);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const delta = e.shiftKey ? step * 10 : step;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(max, Number((value + delta).toFixed(4))));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(min, Number((value - delta).toFixed(4))));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onKeyDown={handleKeyDown}
      className="group relative h-9 w-full select-none overflow-hidden rounded-lg bg-[#eceaf2] transition-colors hover:bg-[#e5e2ee] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#141418]/40 cursor-ew-resize"
    >
      {/* Active fill bar */}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 bg-[#d8d4e3] transition-[background-color] group-hover:bg-[#cfc9dd]"
        style={{ width: `${ratio * 100}%` }}
      />

      {/* Hairline thumb marker */}
      <div
        className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-[#141418]/75"
        style={{ left: `calc(${ratio * 100}% - 0.75px)` }}
      />

      {/* Architectural scale tick marks */}
      <div className="pointer-events-none absolute inset-x-3 bottom-0 flex justify-between opacity-30">
        {Array.from({ length: 9 }).map((_, idx) => (
          <span
            key={idx}
            className={`w-px bg-[#141418] ${idx === 4 ? 'h-2' : 'h-1'}`}
          />
        ))}
      </div>

      {/* Label, monospace readout, and reset button */}
      <div className="relative z-10 flex h-full items-center justify-between px-3 text-xs">
        <span className="font-medium text-[#1b1b22]">{label}</span>
        <div className="flex items-center gap-1.5">
          <span className="font-mono-tech text-[11px] font-medium text-[#3b3b47]">
            {formatValue(value)}
          </span>
          {isModified && (
            <button
              type="button"
              data-reset="true"
              title={`Reset ${label}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange(defaultValue);
              }}
              className="flex h-5 w-5 items-center justify-center rounded-md text-[#4a4a59] transition-colors hover:bg-black/10 hover:text-[#141418]"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
