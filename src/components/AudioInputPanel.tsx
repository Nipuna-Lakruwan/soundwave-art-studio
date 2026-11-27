/*
 * File: src/components/AudioInputPanel.tsx
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Three-source studio audio input module supporting:
 *              1. Six built-in deterministic procedural synth tracks
 *              2. Drag-and-drop MP3/WAV/OGG/M4A file decoding via AudioContext.decodeAudioData
 *              3. Live Microphone Voice Recorder using MediaRecorder + real-time FFT oscilloscope
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  FileAudio,
  Mic,
  Music2,
  Square,
  Upload,
} from 'lucide-react';
import {
  PROCEDURAL_TRACKS,
  type AudioInputMode,
  type AudioSourceMeta,
  type ProceduralTrackId,
} from '../types/soundwave';
import { formatDuration } from '../engine/dsp';

interface AudioInputPanelProps {
  activeMode: AudioInputMode;
  activeTrackId: ProceduralTrackId;
  sourceMeta: AudioSourceMeta;
  onSelectMode: (mode: AudioInputMode) => void;
  onSelectProceduralTrack: (trackId: ProceduralTrackId) => void;
  onDecodeAudioBlob: (blob: Blob, label: string, mode: 'upload' | 'microphone') => Promise<void>;
}

export const AudioInputPanel: React.FC<AudioInputPanelProps> = ({
  activeMode,
  activeTrackId,
  sourceMeta,
  onSelectMode,
  onSelectProceduralTrack,
  onDecodeAudioBlob,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scopeCanvasRef = useRef<HTMLCanvasElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const analyserCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const recTimerRef = useRef<number>(0);

  const [dragActive, setDragActive] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopLiveResources = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    window.clearInterval(recTimerRef.current);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (analyserCtxRef.current) {
      void analyserCtxRef.current.close();
      analyserCtxRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore cleanup stop errors
        }
      }
      stopLiveResources();
    };
  }, [stopLiveResources]);

  // Draw idle baseline in oscilloscope canvas when microphone mode is active and not recording
  useEffect(() => {
    if (activeMode !== 'microphone' || isRecording) return;
    const canvas = scopeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#141418';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LIVE FFT OSCILLOSCOPE READY', canvas.width / 2, canvas.height / 2 - 12);
  }, [activeMode, isRecording]);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setDecoding(true);
    try {
      await onDecodeAudioBlob(file, file.name, 'upload');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to decode this audio file. Try MP3, WAV, OGG, or M4A.'
      );
    } finally {
      setDecoding(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
  };

  const startMicrophoneRecording = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Microphone recording is unavailable in this browser context.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // Setup live Web Audio FFT + time-domain oscilloscope analyser
      const audioCtx = new AudioContext();
      analyserCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);

      const timeData = new Uint8Array(analyser.fftSize);
      const freqData = new Uint8Array(analyser.frequencyBinCount);

      const drawScope = () => {
        const canvas = scopeCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        analyser.getByteTimeDomainData(timeData);
        analyser.getByteFrequencyData(freqData);

        ctx.fillStyle = '#141418';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Background subtle FFT spectrum bars
        const barCount = 36;
        const barW = canvas.width / barCount;
        for (let i = 0; i < barCount; i++) {
          const val = freqData[i * 2] / 255;
          const h = val * canvas.height * 0.72;
          ctx.fillStyle = 'rgba(217, 72, 59, 0.25)';
          ctx.fillRect(i * barW + 1, canvas.height - h, barW - 2, h);
        }

        // Crisp live oscilloscope trace
        ctx.strokeStyle = '#f8f7fb';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        const sliceW = canvas.width / timeData.length;
        for (let i = 0; i < timeData.length; i++) {
          const v = timeData[i] / 128.0;
          const y = (v * canvas.height) / 2;
          if (i === 0) ctx.moveTo(0, y);
          else ctx.lineTo(i * sliceW, y);
        }
        ctx.stroke();

        rafRef.current = requestAnimationFrame(drawScope);
      };

      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stopLiveResources();
        setIsRecording(false);
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 256) {
          setErrorMsg('Recording was too short. Hold for at least one second.');
          return;
        }
        setDecoding(true);
        try {
          const stamp = new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });
          await onDecodeAudioBlob(blob, `Voice Note ${stamp}`, 'microphone');
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Could not decode microphone recording in this browser.'
          );
        } finally {
          setDecoding(false);
        }
      };

      recorder.start(100);
      setIsRecording(true);
      setRecordSeconds(0);
      const startedAt = Date.now();
      recTimerRef.current = window.setInterval(() => {
        setRecordSeconds((Date.now() - startedAt) / 1000);
      }, 100);
      drawScope();
    } catch (err) {
      stopLiveResources();
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Microphone permission was denied. Enable mic access and try again.'
      );
    }
  };

  const stopMicrophoneRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  return (
    <div className="space-y-3">
      {/* Segmented 3-Source Tab Bar */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#eeecf5] p-1">
        {(
          [
            { id: 'procedural', label: 'Synth Tracks', icon: Music2 },
            { id: 'upload', label: 'Audio File', icon: FileAudio },
            { id: 'microphone', label: 'Voice Mic', icon: Mic },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setErrorMsg(null);
                onSelectMode(tab.id);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition-all ${
                active
                  ? 'bg-white text-[#141418] shadow-xs'
                  : 'text-[#625f70] hover:text-[#141418]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Mode 1: 6 Built-In Procedural Audio Tracks */}
      {activeMode === 'procedural' && (
        <div className="grid grid-cols-2 gap-1.5">
          {PROCEDURAL_TRACKS.map((track) => {
            const selected = sourceMeta.mode === 'procedural' && activeTrackId === track.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => onSelectProceduralTrack(track.id)}
                className={`group flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-all ${
                  selected
                    ? 'border-[#141418] bg-[#141418] text-white shadow-xs'
                    : 'border-black/8 bg-[#f7f6fb] text-[#1c1b22] hover:border-black/20 hover:bg-white'
                }`}
              >
                <span className="text-[11px] font-semibold leading-tight">{track.name}</span>
                <span
                  className={`mt-0.5 font-mono-tech text-[9.5px] ${
                    selected ? 'text-white/70' : 'text-[#747084]'
                  }`}
                >
                  {track.genre} / {track.bpm} BPM
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Mode 2: Drag & Drop Audio File Upload */}
      {activeMode === 'upload' && (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.m4a"
            onChange={(e) => {
              void handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-5 text-center transition-all ${
              dragActive
                ? 'border-[#141418] bg-[#ece9f5]'
                : 'border-black/18 bg-[#f7f6fb] hover:border-black/35 hover:bg-white'
            }`}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-xs">
              <Upload className="h-4 w-4 text-[#141418]" />
            </div>
            <p className="mt-2.5 text-xs font-medium text-[#1a1a22]">
              {decoding ? 'Decoding audio waveform...' : 'Drop audio file or click to browse'}
            </p>
            <p className="mt-0.5 font-mono-tech text-[10px] text-[#757184]">
              MP3, WAV, OGG, M4A (100% local Web Audio)
            </p>
          </div>
        </div>
      )}

      {/* Mode 3: Live Microphone Voice Recorder + Live FFT Oscilloscope */}
      {activeMode === 'microphone' && (
        <div className="space-y-2.5">
          <div className="relative overflow-hidden rounded-xl border border-black/10 bg-[#141418]">
            <canvas
              ref={scopeCanvasRef}
              width={320}
              height={84}
              className="block h-[84px] w-full"
            />
            {isRecording && (
              <div className="absolute right-2.5 top-2 flex items-center gap-1.5 rounded-full bg-black/65 px-2 py-0.5 font-mono-tech text-[10px] text-white">
                <span className="h-2 w-2 rounded-full bg-[#e5484d] animate-rec-pulse" />
                REC {formatDuration(recordSeconds)}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={decoding}
            onClick={() => {
              if (isRecording) {
                stopMicrophoneRecording();
              } else {
                void startMicrophoneRecording();
              }
            }}
            className={`flex w-full items-center justify-center gap-2 rounded-full py-2 text-xs font-medium transition-all ${
              isRecording
                ? 'bg-[#d9483b] text-white hover:bg-[#c23b2f]'
                : 'bg-[#141418] text-white hover:bg-[#2a2a34]'
            } disabled:opacity-50`}
          >
            {isRecording ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop & Generate Artwork
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" />
                {decoding ? 'Processing Voice...' : 'Record Voice Note / Song'}
              </>
            )}
          </button>
        </div>
      )}

      {/* Active Source Readout Chip */}
      <div className="flex items-center justify-between rounded-lg bg-[#f2f0f8] px-2.5 py-1.5 font-mono-tech text-[10px] text-[#555264]">
        <span className="truncate font-medium text-[#1b1b22]">{sourceMeta.label}</span>
        <span className="ml-2 shrink-0">
          {formatDuration(sourceMeta.durationSec)} / {(sourceMeta.sampleRate / 1000).toFixed(1)} kHz
        </span>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};
