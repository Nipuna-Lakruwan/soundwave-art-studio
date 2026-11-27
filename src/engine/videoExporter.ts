/*
 * File: src/engine/videoExporter.ts
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Exports an Animated Playing Reel WebM video by rendering the sweeping playhead
 *              artwork onto an offscreen Canvas 2D captured via `canvas.captureStream(30)` and
 *              encoded through `MediaRecorder`, optionally muxing live Web Audio soundtrack.
 */

import {
  BASE_CANVAS_HEIGHT,
  BASE_CANVAS_WIDTH,
  type ProcessedAudioData,
  type StudioConfig,
} from '../types/soundwave';
import { renderSoundwaveToCanvas } from './artRenderer';

export interface ReelExportResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
}

/**
 * Selects the best supported WebM MediaRecorder MIME type across Chromium, Firefox, and Safari.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function pickWebmMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const candidate of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return 'video/webm';
}

/**
 * Records an animated WebM reel sweeping the playhead across the artwork in real time.
 * Caps reel length to 8 seconds by default (or full audio duration if shorter) so export
 * completes briskly and produces crisp, social-ready looping clips.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export async function exportAnimatedReelWebm(
  audioData: ProcessedAudioData,
  config: StudioConfig,
  audioBuffer: AudioBuffer | null,
  onProgress?: (ratio: number) => void
): Promise<ReelExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = BASE_CANVAS_WIDTH;
  canvas.height = BASE_CANVAS_HEIGHT;

  const reelDurationSec = Math.max(3, Math.min(8, audioData.durationSec || 6));
  const videoStream = canvas.captureStream(30);
  const combinedStream = new MediaStream();
  videoStream.getVideoTracks().forEach((track) => combinedStream.addTrack(track));

  // Optional audio muxing via Web Audio MediaStreamDestination
  let audioCtx: AudioContext | null = null;
  let sourceNode: AudioBufferSourceNode | null = null;

  if (audioBuffer && typeof AudioContext !== 'undefined') {
    try {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      sourceNode = audioCtx.createBufferSource();
      sourceNode.buffer = audioBuffer;
      sourceNode.connect(dest);
      dest.stream.getAudioTracks().forEach((track) => combinedStream.addTrack(track));
    } catch {
      // Fall back silently to video-only stream if audio capture fails
      if (audioCtx) {
        void audioCtx.close();
        audioCtx = null;
      }
      sourceNode = null;
    }
  }

  const mimeType = pickWebmMimeType();
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  return new Promise<ReelExportResult>((resolve, reject) => {
    let rafId = 0;

    recorder.onerror = () => {
      cancelAnimationFrame(rafId);
      if (sourceNode) {
        try {
          sourceNode.stop();
        } catch {
          // ignore
        }
      }
      if (audioCtx) void audioCtx.close();
      reject(new Error('Failed to encode animated WebM reel.'));
    };

    recorder.onstop = () => {
      cancelAnimationFrame(rafId);
      videoStream.getTracks().forEach((t) => t.stop());
      combinedStream.getTracks().forEach((t) => t.stop());
      if (sourceNode) {
        try {
          sourceNode.stop();
        } catch {
          // ignore
        }
      }
      if (audioCtx) void audioCtx.close();
      onProgress?.(1);
      resolve({
        blob: new Blob(chunks, { type: mimeType }),
        mimeType,
        durationSec: reelDurationSec,
      });
    };

    // Paint initial frame before starting MediaRecorder
    renderSoundwaveToCanvas(canvas, audioData, config, { playhead: 0, scale: 1 });
    recorder.start(100);
    if (sourceNode && audioCtx) {
      void audioCtx.resume();
      sourceNode.start(0, 0, reelDurationSec);
    }

    const startTime = performance.now();
    const totalMs = reelDurationSec * 1000;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const ratio = Math.max(0, Math.min(1, elapsed / totalMs));
      renderSoundwaveToCanvas(canvas, audioData, config, { playhead: ratio, scale: 1 });
      onProgress?.(ratio);

      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      }
    };

    rafId = requestAnimationFrame(tick);
  });
}
