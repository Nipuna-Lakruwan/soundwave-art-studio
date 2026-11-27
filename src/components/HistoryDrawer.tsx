/*
 * File: src/components/HistoryDrawer.tsx
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Slide-over Snapshot History tray backed by localStorage so users can save,
 *              compare, restore, or delete multiple Soundwave Art Studio design iterations.
 */

import React from 'react';
import { Clock, RotateCcw, Trash2, X } from 'lucide-react';
import type { SavedSnapshot } from '../types/soundwave';

interface HistoryDrawerProps {
  open: boolean;
  snapshots: SavedSnapshot[];
  onClose: () => void;
  onRestore: (snapshot: SavedSnapshot) => void;
  onDelete: (id: string) => void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  open,
  snapshots,
  onClose,
  onRestore,
  onDelete,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141418]/30 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-sm flex-col border-l border-black/10 bg-[#f8f7fb] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-black/8 px-5 py-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#5a5768]" />
            <h2 className="font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#141418]">
              Saved Snapshots ({snapshots.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close snapshot history"
            className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="thin-scrollbar flex-1 overflow-y-auto p-4">
          {snapshots.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center text-xs text-[#6d6a7c]">
              <Clock className="mb-3 h-7 w-7 opacity-35" />
              <p className="font-medium text-[#2c2a35]">No snapshots saved yet</p>
              <p className="mt-1 leading-relaxed">
                Click Save Snapshot in the studio header to archive print variations locally and restore them anytime.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-black/8 bg-white p-2 shadow-xs transition-all hover:shadow-md"
                >
                  <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-[#f1eef7]">
                    <img
                      src={snap.thumbnailDataUrl}
                      alt={snap.label}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="mt-2 truncate px-1 text-[11px] font-medium text-[#1b1b22]">
                    {snap.label}
                  </div>
                  <div className="px-1 font-mono-tech text-[10px] text-[#7a7788]">
                    {new Date(snap.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRestore(snap)}
                      className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#141418] py-1.5 font-mono-tech text-[10px] font-medium text-white transition-colors hover:bg-[#2c2c36]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(snap.id)}
                      aria-label="Delete snapshot"
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#f3f0f8] text-[#6d6a7c] transition-colors hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
