/*
 * File: src/engine/proceduralAudio.ts
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Synthesizes 6 distinct, musically structured procedural audio tracks purely
 *              using deterministic DSP math (no external audio files required). Produces both
 *              mono Float32Array PCM buffers for immediate visual rendering and playable Web
 *              Audio API AudioBuffers for synchronized studio playback.
 */

import { PROCEDURAL_TRACKS, type ProceduralTrackId } from '../types/soundwave';

export const PROCEDURAL_SAMPLE_RATE = 44100;

/**
 * Deterministic linear congruential PRNG so procedural tracks synthesize identically across
 * browser sessions, unit tests, and shareable preset links.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

/**
 * Converts a MIDI note number to frequency in Hz (A4 = 440Hz).
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Synthesizes raw mono PCM Float32Array samples for any of the 6 built-in procedural tracks.
 * Each track has intentionally rich macro dynamics so waveforms, mandalas, topographic ridges,
 * and vinyl spirals look artistically sculpted right out of the box.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function synthesizeProceduralSamples(
  trackId: ProceduralTrackId,
  sampleRate = PROCEDURAL_SAMPLE_RATE
): { samples: Float32Array; sampleRate: number; durationSec: number } {
  const meta = PROCEDURAL_TRACKS.find((t) => t.id === trackId) ?? PROCEDURAL_TRACKS[0];
  const durationSec = meta.durationSec;
  const totalSamples = Math.floor(durationSec * sampleRate);
  const out = new Float32Array(totalSamples);
  const rand = createSeededRandom(
    trackId.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7919)
  );

  // One-pole low-pass noise helper state for organic surf/vinyl textures
  let lpNoise1 = 0;
  let lpNoise2 = 0;

  if (trackId === 'midnight-synth') {
    // Detuned analog arpeggio (D minor 9) + pulsing warm sub + 4-on-the-floor kick
    const arpNotes = [62, 65, 69, 72, 76, 72, 69, 65, 60, 64, 67, 71, 74, 71, 67, 64];
    const beatDur = 60 / 112;
    const stepDur = beatDur / 2;

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const macroEnv = Math.sin((Math.PI * t) / durationSec) * 0.45 + 0.55;
      const stepIdx = Math.floor(t / stepDur);
      const stepLocal = t - stepIdx * stepDur;
      const noteFreq = midiToFreq(arpNotes[stepIdx % arpNotes.length]);

      // Detuned dual saw/triangle arp voice
      const arpEnv = Math.exp(-stepLocal * 7.5);
      const arp =
        (Math.sin(2 * Math.PI * noteFreq * t) * 0.6 +
          Math.sin(2 * Math.PI * noteFreq * 1.004 * t) * 0.25 +
          Math.sin(2 * Math.PI * noteFreq * 2 * t) * 0.15) *
        arpEnv *
        0.52;

      // Warm evolving pad swell
      const padFreq = t < durationSec * 0.5 ? midiToFreq(50) : midiToFreq(48);
      const padEnv = 0.35 + 0.65 * Math.pow(Math.sin(Math.PI * (t / durationSec) * 2), 2);
      const pad =
        (Math.sin(2 * Math.PI * padFreq * t) + 0.5 * Math.sin(2 * Math.PI * padFreq * 1.5 * t)) *
        0.16 *
        padEnv;

      // Punchy analog kick every beat
      const beatLocal = t % beatDur;
      const kickPitch = 52 + 95 * Math.exp(-beatLocal * 28);
      const kick = Math.sin(2 * Math.PI * kickPitch * beatLocal) * Math.exp(-beatLocal * 11) * 0.55;

      // Crisp off-beat hi-hat sparkle
      const hatLocal = (t + beatDur * 0.5) % beatDur;
      const hat = (rand() * 2 - 1) * Math.exp(-hatLocal * 42) * 0.16;

      out[i] = Math.tanh((arp + pad + kick + hat) * macroEnv * 1.15);
    }
  } else if (trackId === 'acoustic-pulse') {
    // Plucked acoustic guitar chord progression with rich overtones and gentle wood percussion
    const progression = [
      [55, 62, 67, 71], // G major
      [52, 59, 64, 67], // E minor
      [48, 55, 60, 64], // C major
      [50, 57, 62, 66], // D major
    ];
    const barDur = 3.0;
    const pluckSpacing = 0.375;

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const chordIdx = Math.floor(t / barDur) % progression.length;
      const chord = progression[chordIdx];
      const barLocal = t % barDur;
      let mix = 0;

      for (let s = 0; s < chord.length; s++) {
        const onset = s * 0.055;
        const strumLocal = barLocal - onset;
        if (strumLocal >= 0) {
          const f = midiToFreq(chord[s]);
          const decay = Math.exp(-strumLocal * (1.8 + s * 0.35));
          const harmonic =
            Math.sin(2 * Math.PI * f * strumLocal) * 0.55 +
            Math.sin(2 * Math.PI * f * 2 * strumLocal) * 0.28 * Math.exp(-strumLocal * 3.2) +
            Math.sin(2 * Math.PI * f * 3 * strumLocal) * 0.14 * Math.exp(-strumLocal * 5.5);
          mix += harmonic * decay * 0.32;
        }
      }

      // Rhythmic fingerpicked accent
      const pickIdx = Math.floor(t / pluckSpacing);
      const pickLocal = t - pickIdx * pluckSpacing;
      const accentFreq = midiToFreq(chord[pickIdx % chord.length] + 12);
      const pick =
        Math.sin(2 * Math.PI * accentFreq * pickLocal) * Math.exp(-pickLocal * 8.5) * 0.26;

      // Subtle cajon/wood tap on beats 2 & 4
      const tapLocal = (t + 0.75) % 1.5;
      const tap = (rand() * 2 - 1) * Math.exp(-tapLocal * 34) * 0.22;

      const phraseBreath = 0.65 + 0.35 * Math.sin((Math.PI * 2 * t) / 6.0);
      out[i] = Math.tanh((mix + pick + tap) * phraseBreath * 1.1);
    }
  } else if (trackId === 'vinyl-lofi') {
    // Warm Rhodes maj7 chords, soft boom-bap snare/kick, dusty vinyl crackle
    const chords = [
      [53, 57, 60, 64], // Fmaj7
      [52, 55, 59, 62], // Em7
      [50, 53, 57, 60], // Dm7
      [48, 52, 55, 59], // Cmaj7
    ];
    const beatDur = 60 / 82;
    const barDur = beatDur * 4;

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const chord = chords[Math.floor(t / barDur) % chords.length];
      const barLocal = t % barDur;

      // Rhodes electric piano with gentle tremolo & wow/flutter pitch drift
      const wow = 1 + 0.0025 * Math.sin(2 * Math.PI * 0.6 * t);
      const tremolo = 0.8 + 0.2 * Math.sin(2 * Math.PI * 3.8 * t);
      const chordEnv = (1 - Math.exp(-barLocal * 18)) * Math.exp(-barLocal * 0.55);
      let rhodes = 0;
      for (let k = 0; k < chord.length; k++) {
        const f = midiToFreq(chord[k]) * wow;
        rhodes +=
          (Math.sin(2 * Math.PI * f * t) * 0.75 +
            Math.sin(2 * Math.PI * f * 2 * t) * 0.18 * Math.exp(-barLocal * 2.5)) *
          0.16;
      }
      rhodes *= chordEnv * tremolo;

      // Boom-bap dusty kick & snare
      const beatInBar = barLocal / beatDur;
      const k1 = Math.min(Math.abs(beatInBar - 0), Math.abs(beatInBar - 2.5));
      const kick =
        k1 < 0.35 ? Math.sin(2 * Math.PI * 62 * k1 * beatDur) * Math.exp(-k1 * 14) * 0.48 : 0;

      const snareDist = Math.min(Math.abs(beatInBar - 1), Math.abs(beatInBar - 3));
      const snare =
        snareDist < 0.25 ? (rand() * 2 - 1) * Math.exp(-snareDist * 22) * 0.26 : 0;

      // Vinyl dust & warm surface crackle
      const white = rand() * 2 - 1;
      lpNoise1 = lpNoise1 * 0.92 + white * 0.08;
      const pop = rand() > 0.9992 ? (rand() * 2 - 1) * 0.35 : 0;

      out[i] = Math.tanh((rhodes + kick + snare + lpNoise1 * 0.08 + pop) * 1.15);
    }
  } else if (trackId === 'heartfelt-voice') {
    // Expressive spoken vocal cadence with syllabic formant envelopes and natural pauses
    const syllables: Array<{ start: number; dur: number; pitch: number; f1: number; f2: number; amp: number }> = [
      { start: 0.45, dur: 0.42, pitch: 158, f1: 520, f2: 1450, amp: 0.72 },
      { start: 0.95, dur: 0.65, pitch: 184, f1: 680, f2: 1220, amp: 0.95 },
      { start: 1.72, dur: 0.35, pitch: 168, f1: 420, f2: 1850, amp: 0.62 },
      { start: 2.15, dur: 0.58, pitch: 196, f1: 740, f2: 1180, amp: 0.88 },
      { start: 3.10, dur: 0.48, pitch: 172, f1: 480, f2: 1620, amp: 0.78 },
      { start: 3.68, dur: 0.82, pitch: 208, f1: 660, f2: 1320, amp: 1.0 },
      { start: 4.65, dur: 0.40, pitch: 164, f1: 390, f2: 1920, amp: 0.65 },
      { start: 5.55, dur: 0.52, pitch: 176, f1: 560, f2: 1410, amp: 0.84 },
      { start: 6.18, dur: 0.74, pitch: 198, f1: 710, f2: 1190, amp: 0.96 },
      { start: 7.05, dur: 0.46, pitch: 162, f1: 450, f2: 1680, amp: 0.74 },
      { start: 7.62, dur: 0.98, pitch: 148, f1: 520, f2: 1260, amp: 0.86 },
      { start: 8.85, dur: 0.55, pitch: 138, f1: 410, f2: 1120, amp: 0.52 },
    ];

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      let voice = 0;

      for (let s = 0; s < syllables.length; s++) {
        const syl = syllables[s];
        const local = t - syl.start;
        if (local >= 0 && local <= syl.dur) {
          const u = local / syl.dur;
          const env = Math.sin(Math.PI * u) * Math.pow(1 - u * 0.25, 0.6);
          const vibrato = 1 + 0.012 * Math.sin(2 * Math.PI * 5.2 * local);
          const pitchContour = syl.pitch * (1 + 0.08 * Math.sin(Math.PI * u)) * vibrato;

          // Glottal fundamental + resonant vocal formants
          const fund = Math.sin(2 * Math.PI * pitchContour * local);
          const form1 = Math.sin(2 * Math.PI * syl.f1 * local) * 0.45;
          const form2 = Math.sin(2 * Math.PI * syl.f2 * local) * 0.22;
          const breath = (rand() * 2 - 1) * 0.08 * (1 - Math.abs(u - 0.15));

          voice += (fund * 0.65 + form1 + form2 + breath) * env * syl.amp;
        }
      }

      // Soft warm acoustic room shimmer beneath voice
      const room = Math.sin(2 * Math.PI * 196 * t) * 0.035 * Math.sin((Math.PI * t) / durationSec);
      out[i] = Math.tanh((voice * 0.82 + room) * 1.1);
    }
  } else if (trackId === 'ocean-swell') {
    // Rolling coastal surf sculpted by dual tidal envelopes and warm open-5th drone
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const white = rand() * 2 - 1;
      // Two-stage filtered pink-ish surf noise
      lpNoise1 = lpNoise1 * 0.94 + white * 0.06;
      lpNoise2 = lpNoise2 * 0.985 + lpNoise1 * 0.015;

      const wave1 = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 0.19 * t - 0.8), 2.2);
      const wave2 = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 0.31 * t + 1.1), 3.0);
      const crestFoam = Math.pow(wave1, 4.0) * (white * 0.22);

      const surf = (lpNoise1 * 2.4 * wave1 + lpNoise2 * 4.5 * wave2 + crestFoam) * 0.62;
      const drone =
        (Math.sin(2 * Math.PI * 110 * t) * 0.14 +
          Math.sin(2 * Math.PI * 165 * t) * 0.09 +
          Math.sin(2 * Math.PI * 220 * t) * 0.06) *
        (0.45 + 0.55 * wave1);

      out[i] = Math.tanh((surf + drone) * 1.15);
    }
  } else {
    // 'bass-drop': Tight rising tension build (0..5.2s), dramatic breath pocket (5.2..5.85s), massive drop (5.85..12s)
    const beatDur = 60 / 128;

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      let sample = 0;

      if (t < 5.2) {
        // Accelerating snare roll + rising pitch sweep
        const progress = t / 5.2;
        const rollRate = 4 + Math.floor(progress * 12);
        const rollLocal = (t * rollRate) % 1;
        const snare = (rand() * 2 - 1) * Math.exp(-rollLocal * 7) * (0.18 + 0.42 * progress);
        const riserFreq = 120 + 680 * progress * progress;
        const riser = Math.sin(2 * Math.PI * riserFreq * t) * (0.1 + 0.32 * progress);
        sample = snare + riser;
      } else if (t < 5.85) {
        // Dramatic pre-drop silence pocket with subtle sub heartbeat
        const local = t - 5.2;
        sample = Math.sin(2 * Math.PI * 82 * local) * Math.exp(-local * 5.5) * 0.18;
      } else {
        // Full 808 drop + rhythmic wobbled saw bass + punchy kick
        const dropT = t - 5.85;
        const beatLocal = dropT % beatDur;
        const kickPitch = 46 + 110 * Math.exp(-beatLocal * 30);
        const kick = Math.sin(2 * Math.PI * kickPitch * beatLocal) * Math.exp(-beatLocal * 8.5) * 0.72;

        const barStep = Math.floor(dropT / (beatDur * 2)) % 4;
        const subNotes = [38, 38, 41, 36]; // D1, D1, F1, C1
        const subFreq = midiToFreq(subNotes[barStep]);
        const wobble = 0.55 + 0.45 * Math.sin(2 * Math.PI * (1 / beatDur) * 2 * dropT);
        const subBass =
          (Math.sin(2 * Math.PI * subFreq * dropT) * 0.7 +
            Math.sin(2 * Math.PI * subFreq * 2 * dropT) * 0.35 +
            Math.sin(2 * Math.PI * subFreq * 3 * dropT) * 0.22 * wobble) *
          0.62;

        const leadHit = Math.exp(-((dropT % (beatDur * 0.5)) * 12)) * 0.32;
        const lead = Math.sin(2 * Math.PI * midiToFreq(62 + (barStep === 2 ? 3 : 0)) * dropT) * leadHit;

        // Smooth outro fade in the last 0.8s
        const outro = t > durationSec - 0.8 ? Math.max(0, (durationSec - t) / 0.8) : 1;
        sample = (kick + subBass + lead) * outro;
      }

      out[i] = Math.tanh(sample * 1.2);
    }
  }

  // Apply gentle 15ms click-free fade-in and fade-out
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.015), Math.floor(totalSamples * 0.05));
  for (let i = 0; i < fadeSamples; i++) {
    const gain = i / fadeSamples;
    out[i] *= gain;
    out[totalSamples - 1 - i] *= gain;
  }

  return { samples: out, sampleRate, durationSec };
}

/**
 * Wraps a mono Float32Array PCM buffer inside a standard Web Audio API AudioBuffer for
 * synchronized real-time studio playback and timeline scrubbing.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function createAudioBufferFromSamples(
  ctx: AudioContext,
  samples: Float32Array,
  sampleRate = PROCEDURAL_SAMPLE_RATE
): AudioBuffer {
  const buffer = ctx.createBuffer(1, samples.length, sampleRate);
  buffer.getChannelData(0).set(samples);
  return buffer;
}
