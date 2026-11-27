/*
 * File: src/engine/artRenderer.ts
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Dual Canvas 2D and resolution-independent Vector SVG artwork engine for
 *              Soundwave Art Studio. Renders all 5 visual waveform engines (Linear Bars,
 *              Circular Mandala, Topographic Ridges, Vinyl Groove Spiral, Sound Card + QR),
 *              all 4 editorial frames (Card, Perforated Stamp, Polaroid, Gallery Poster),
 *              custom palettes, scannable QR matrices, and live synchronized playhead sweeps.
 */

import {
  BASE_CANVAS_HEIGHT,
  BASE_CANVAS_WIDTH,
  resolveThemeColors,
  type EditorialTheme,
  type FrameStyle,
  type ProcessedAudioData,
  type StudioConfig,
} from '../types/soundwave';
import { formatDuration } from './dsp';
import { buildQrMatrix, type QrMatrixData } from './qrHelper';

export interface RenderOptions {
  /** Normalized playhead progress in [0, 1], or null when stopped/exporting static print. */
  playhead: number | null;
  /** Pixel scale multiplier (1, 2, 4, 6) for crisp Retina preview or high-res PNG export. */
  scale?: number;
  /** Optional subtle ambient backdrop behind perforated stamp edges. */
  transparentOuter?: boolean;
}

interface FrameGeometry {
  outerX: number;
  outerY: number;
  outerW: number;
  outerH: number;
  artX: number;
  artY: number;
  artW: number;
  artH: number;
  footerY: number;
  footerH: number;
  cornerRadius: number;
}

/**
 * Escapes XML special characters so arbitrary user track titles and artist subtitles produce
 * strictly valid standalone SVG documents.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Interpolates between two hex colors (#rrggbb) at ratio t in [0, 1].
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function lerpHex(hexA: string, hexB: string, t: number): string {
  const cleanA = hexA.replace('#', '');
  const cleanB = hexB.replace('#', '');
  if (cleanA.length !== 6 || cleanB.length !== 6) return hexA;
  const rA = parseInt(cleanA.slice(0, 2), 16);
  const gA = parseInt(cleanA.slice(2, 4), 16);
  const bA = parseInt(cleanA.slice(4, 6), 16);
  const rB = parseInt(cleanB.slice(0, 2), 16);
  const gB = parseInt(cleanB.slice(2, 4), 16);
  const bB = parseInt(cleanB.slice(4, 6), 16);
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(rA + (rB - rA) * clamped);
  const g = Math.round(gA + (gB - gA) * clamped);
  const b = Math.round(bA + (bB - bA) * clamped);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Adds alpha transparency to a 6-digit hex color string.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/**
 * Computes consistent editorial layout metrics for each of the 4 frame styles on the
 * canonical 900 x 1120 artwork coordinate grid.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function getFrameGeometry(frame: FrameStyle, showMetadata: boolean): FrameGeometry {
  const W = BASE_CANVAS_WIDTH;
  const H = BASE_CANVAS_HEIGHT;

  if (frame === 'polaroid') {
    const outerX = 36;
    const outerY = 36;
    const outerW = W - 72;
    const outerH = H - 72;
    const pad = 48;
    const footerH = 236;
    return {
      outerX,
      outerY,
      outerW,
      outerH,
      artX: outerX + pad,
      artY: outerY + pad,
      artW: outerW - pad * 2,
      artH: outerH - pad - footerH - 22,
      footerY: outerY + outerH - footerH,
      footerH,
      cornerRadius: 10,
    };
  }

  if (frame === 'stamp') {
    const outerX = 44;
    const outerY = 44;
    const outerW = W - 88;
    const outerH = H - 88;
    const pad = 62;
    const footerH = showMetadata ? 176 : 48;
    return {
      outerX,
      outerY,
      outerW,
      outerH,
      artX: outerX + pad,
      artY: outerY + pad + 24,
      artW: outerW - pad * 2,
      artH: outerH - pad * 2 - footerH - 24,
      footerY: outerY + outerH - footerH - 28,
      footerH,
      cornerRadius: 4,
    };
  }

  if (frame === 'poster') {
    const outerX = 28;
    const outerY = 28;
    const outerW = W - 56;
    const outerH = H - 56;
    const matPad = 68;
    const footerH = showMetadata ? 186 : 44;
    return {
      outerX,
      outerY,
      outerW,
      outerH,
      artX: outerX + matPad,
      artY: outerY + matPad + 22,
      artW: outerW - matPad * 2,
      artH: outerH - matPad * 2 - footerH - 22,
      footerY: outerY + outerH - footerH - 36,
      footerH,
      cornerRadius: 8,
    };
  }

  // Default: 'card'
  const outerX = 24;
  const outerY = 24;
  const outerW = W - 48;
  const outerH = H - 48;
  const pad = 54;
  const footerH = showMetadata ? 176 : 36;
  return {
    outerX,
    outerY,
    outerW,
    outerH,
    artX: outerX + pad,
    artY: outerY + pad + 26,
    artW: outerW - pad * 2,
    artH: outerH - pad * 2 - footerH - 26,
    footerY: outerY + outerH - footerH - 26,
    footerH,
    cornerRadius: 28,
  };
}

/**
 * Generates scalloped perforation hole centers around a rectangular stamp boundary.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function getStampPerforations(geo: FrameGeometry): Array<{ x: number; y: number; r: number }> {
  const holes: Array<{ x: number; y: number; r: number }> = [];
  const spacing = 34;
  const radius = 10.5;
  const cols = Math.floor(geo.outerW / spacing);
  const stepX = geo.outerW / cols;
  const rows = Math.floor(geo.outerH / spacing);
  const stepY = geo.outerH / rows;

  for (let i = 0; i <= cols; i++) {
    const x = geo.outerX + i * stepX;
    holes.push({ x, y: geo.outerY, r: radius });
    holes.push({ x, y: geo.outerY + geo.outerH, r: radius });
  }
  for (let j = 1; j < rows; j++) {
    const y = geo.outerY + j * stepY;
    holes.push({ x: geo.outerX, y, r: radius });
    holes.push({ x: geo.outerX + geo.outerW, y, r: radius });
  }
  return holes;
}

/**
 * Helper to draw a rounded rectangle path on a Canvas 2D context.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Draws a crisp scannable QR code with a quiet zone onto Canvas 2D.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function drawQrOnCanvas(
  ctx: CanvasRenderingContext2D,
  qr: QrMatrixData,
  x: number,
  y: number,
  boxSize: number,
  theme: EditorialTheme,
  caption?: string
): void {
  const quietPadding = Math.max(8, Math.round(boxSize * 0.085));
  const moduleArea = boxSize - quietPadding * 2;
  const cell = moduleArea / qr.size;

  // High-contrast quiet zone plate ensures universal phone camera scanning on dark or light themes
  const plateBg = theme.isDark ? '#faf9f5' : '#ffffff';
  const moduleInk = theme.isDark ? '#121318' : theme.ink;

  ctx.save();
  traceRoundedRect(ctx, x, y, boxSize, boxSize, 10);
  ctx.fillStyle = plateBg;
  ctx.fill();
  ctx.strokeStyle = hexWithAlpha(theme.ink, theme.isDark ? 0.25 : 0.14);
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.fillStyle = moduleInk;
  const offsetX = x + quietPadding;
  const offsetY = y + quietPadding;

  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r * qr.size + c]) {
        const mx = offsetX + c * cell;
        const my = offsetY + r * cell;
        // Slight overlap (+0.25px) eliminates hairline subpixel seams between adjacent dark modules
        ctx.fillRect(mx, my, cell + 0.25, cell + 0.25);
      }
    }
  }

  if (caption) {
    ctx.fillStyle = theme.muted;
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(caption.toUpperCase().slice(0, 20), x + boxSize / 2, y + boxSize + 7);
  }
  ctx.restore();
}

/**
 * Computes bar color along the waveform index, highlighting played portions with theme accent
 * or dual-stop gradient when active.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function resolveBarColor(
  indexRatio: number,
  playhead: number | null,
  theme: EditorialTheme
): string {
  const gradColor = theme.accentEnd
    ? lerpHex(theme.accent, theme.accentEnd, indexRatio)
    : theme.accent;

  if (playhead !== null) {
    return indexRatio <= playhead ? gradColor : hexWithAlpha(theme.ink, 0.78);
  }
  return theme.accentEnd ? lerpHex(theme.ink, gradColor, 0.28 + 0.62 * indexRatio) : theme.ink;
}

/**
 * Renders the complete Soundwave Art Studio composition onto a Canvas 2D element at any
 * resolution multiplier (1x preview up to 6x print PNG).
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function renderSoundwaveToCanvas(
  canvas: HTMLCanvasElement,
  audioData: ProcessedAudioData,
  config: StudioConfig,
  options: RenderOptions = { playhead: null }
): void {
  const scale = options.scale ?? 1;
  const W = BASE_CANVAS_WIDTH;
  const H = BASE_CANVAS_HEIGHT;

  if (canvas.width !== Math.round(W * scale) || canvas.height !== Math.round(H * scale)) {
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = resolveThemeColors(config.palette);
  const geo = getFrameGeometry(config.frame, config.typography.showMetadata);
  const playhead = options.playhead;
  const showQr =
    (config.engine === 'soundcard' || config.typography.embedQr) &&
    config.typography.qrUrl.trim().length > 0;
  const qrMatrix = showQr ? buildQrMatrix(config.typography.qrUrl) : null;
  const displayTime = config.typography.autoTimestamp
    ? formatDuration(audioData.durationSec)
    : config.typography.timestamp || formatDuration(audioData.durationSec);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, W, H);

  // Outer stage backdrop (kept clean for stamp perforations and gallery poster shadows)
  const outerBackdrop = options.transparentOuter
    ? 'transparent'
    : theme.isDark
      ? '#1d1f29'
      : '#e7e4ef';

  if (outerBackdrop !== 'transparent') {
    ctx.fillStyle = outerBackdrop;
    ctx.fillRect(0, 0, W, H);
  }

  // 1. Frame Plate & Editorial Architecture
  ctx.save();
  if (config.frame === 'stamp') {
    // Draw main postage sheet then punch out scalloped border holes
    ctx.fillStyle = theme.paper;
    ctx.shadowColor = 'rgba(15, 15, 22, 0.14)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    ctx.fillRect(geo.outerX, geo.outerY, geo.outerW, geo.outerH);
    ctx.shadowColor = 'transparent';

    // Stamp perforation cutouts
    const holes = getStampPerforations(geo);
    ctx.fillStyle = outerBackdrop === 'transparent' ? '#e7e4ef' : outerBackdrop;
    for (let i = 0; i < holes.length; i++) {
      const h = holes[i];
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Inner postal hairline border
    ctx.strokeStyle = hexWithAlpha(theme.ink, 0.22);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(geo.outerX + 26, geo.outerY + 26, geo.outerW - 52, geo.outerH - 52);
  } else {
    traceRoundedRect(ctx, geo.outerX, geo.outerY, geo.outerW, geo.outerH, geo.cornerRadius);
    ctx.shadowColor = 'rgba(15, 15, 22, 0.13)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = config.frame === 'poster' ? theme.mat : theme.paper;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.strokeStyle = hexWithAlpha(theme.ink, theme.isDark ? 0.18 : 0.12);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (config.frame === 'poster') {
      // Recessed museum paper mat window
      const inset = 30;
      traceRoundedRect(
        ctx,
        geo.outerX + inset,
        geo.outerY + inset,
        geo.outerW - inset * 2,
        geo.outerH - inset * 2,
        4
      );
      ctx.fillStyle = theme.paper;
      ctx.fill();
      ctx.strokeStyle = hexWithAlpha(theme.ink, 0.15);
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    if (config.frame === 'polaroid') {
      // Crisp recessed instant-photo well
      ctx.fillStyle = theme.mat;
      ctx.fillRect(geo.artX - 10, geo.artY - 10, geo.artW + 20, geo.artH + 20);
      ctx.fillStyle = theme.paper;
      ctx.fillRect(geo.artX, geo.artY, geo.artW, geo.artH);
      ctx.strokeStyle = hexWithAlpha(theme.ink, 0.14);
      ctx.lineWidth = 1;
      ctx.strokeRect(geo.artX, geo.artY, geo.artW, geo.artH);
    }
  }
  ctx.restore();

  // 2. Top Archival Technical Header Strip
  if (config.frame !== 'polaroid') {
    const headerY = geo.artY - 22;
    ctx.save();
    ctx.fillStyle = theme.muted;
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const engineTag =
      config.engine === 'linear'
        ? '01 / LINEAR SPECTRUM'
        : config.engine === 'mandala'
          ? '02 / RADIAL MANDALA'
          : config.engine === 'ridges'
            ? '03 / TOPOGRAPHIC RIDGES'
            : config.engine === 'vinyl'
              ? '04 / ARCHIMEDEAN GROOVE'
              : '05 / SOUND CARD EDITION';
    ctx.fillText(engineTag, geo.artX, headerY);

    ctx.textAlign = 'right';
    ctx.fillText(
      `PEAK ${audioData.peakDb.toFixed(1)} dB   |   ${displayTime}`,
      geo.artX + geo.artW,
      headerY
    );

    ctx.strokeStyle = hexWithAlpha(theme.ink, 0.11);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(geo.artX, headerY + 13);
    ctx.lineTo(geo.artX + geo.artW, headerY + 13);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Render Active Visual Waveform Art Engine inside [artX, artY, artW, artH]
  if (config.engine === 'linear') {
    renderLinearBarsCanvas(ctx, audioData.bars, geo, config, theme, playhead);
  } else if (config.engine === 'mandala') {
    renderMandalaCanvas(ctx, audioData.bars, geo, config, theme, playhead);
  } else if (config.engine === 'ridges') {
    renderRidgesCanvas(ctx, audioData.ridges, geo, config, theme, playhead);
  } else if (config.engine === 'vinyl') {
    renderVinylCanvas(ctx, audioData.bars, geo, config, theme, playhead);
  } else {
    renderSoundCardCanvas(ctx, audioData.bars, geo, config, theme, playhead, qrMatrix, displayTime);
  }

  // 4. Editorial Footer Lockup (for non-soundcard engines; soundcard handles its own integrated card layout)
  if (config.engine !== 'soundcard' && config.typography.showMetadata) {
    renderEditorialFooterCanvas(ctx, geo, config, theme, qrMatrix, displayTime);
  }

  ctx.restore();
}

/**
 * Engine 1 (Canvas): Linear Bars with mirrored symmetry, rounded pill caps, and live playhead.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function renderLinearBarsCanvas(
  ctx: CanvasRenderingContext2D,
  bars: number[],
  geo: FrameGeometry,
  config: StudioConfig,
  theme: EditorialTheme,
  playhead: number | null
): void {
  const count = bars.length;
  if (count === 0) return;

  const padX = 24;
  const usableW = geo.artW - padX * 2;
  const startX = geo.artX + padX;
  const mirror = config.signal.mirrorSymmetry;
  // Smoothly shift baseline from lower third (asymmetric) to exact center (symmetric)
  const baselineY = geo.artY + geo.artH * (0.76 - 0.26 * mirror);
  const maxUpH = (baselineY - geo.artY) * 0.84;
  const maxDownH = (geo.artY + geo.artH - baselineY) * 0.84;

  const step = usableW / count;
  const barW = Math.max(2, Math.min(step * 0.78, step * 0.56 * config.signal.lineThickness));

  ctx.save();
  // Subtle acoustic baseline axis
  ctx.strokeStyle = hexWithAlpha(theme.ink, 0.14);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(startX, baselineY);
  ctx.lineTo(startX + usableW, baselineY);
  ctx.stroke();

  for (let i = 0; i < count; i++) {
    const ratio = i / Math.max(1, count - 1);
    const amp = bars[i];
    const upH = Math.max(barW, amp * maxUpH);
    const downH = amp * maxDownH * mirror;
    const cx = startX + (i + 0.5) * step;
    const x = cx - barW / 2;
    const yTop = baselineY - upH;
    const totalH = Math.max(barW, upH + downH);

    ctx.fillStyle = resolveBarColor(ratio, playhead, theme);
    traceRoundedRect(ctx, x, yTop, barW, totalH, barW / 2);
    ctx.fill();
  }

  // Sweeping playhead needle
  if (playhead !== null) {
    const px = startX + playhead * usableW;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, geo.artY + 26);
    ctx.lineTo(px, geo.artY + geo.artH - 26);
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(px, baselineY, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Engine 2 (Canvas): Circular Mandala radial 360-degree sunburst with concentric rings.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function renderMandalaCanvas(
  ctx: CanvasRenderingContext2D,
  bars: number[],
  geo: FrameGeometry,
  config: StudioConfig,
  theme: EditorialTheme,
  playhead: number | null
): void {
  const count = bars.length;
  if (count === 0) return;

  const cx = geo.artX + geo.artW / 2;
  const cy = geo.artY + geo.artH / 2;
  const maxRadius = Math.min(geo.artW, geo.artH) * 0.44;
  const baseRadius = maxRadius * 0.46;
  const outerSpan = maxRadius * 0.52;
  const innerSpan = maxRadius * 0.24 * config.signal.mirrorSymmetry;
  const spokeW = Math.max(1.8, ((2 * Math.PI * baseRadius) / count) * 0.46 * config.signal.lineThickness);

  ctx.save();

  // Concentric technical guide circles
  const ringRadii = [baseRadius * 0.56, baseRadius, maxRadius * 0.84, maxRadius * 1.03];
  for (let r = 0; r < ringRadii.length; r++) {
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadii[r], 0, Math.PI * 2);
    ctx.strokeStyle = hexWithAlpha(theme.ink, r === 1 ? 0.22 : 0.1);
    ctx.lineWidth = r === 1 ? 1.2 : 1;
    if (r === 2) ctx.setLineDash([4, 6]);
    else ctx.setLineDash([]);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 12 architectural compass ticks on outer perimeter
  for (let t = 0; t < 12; t++) {
    const angle = (t / 12) * Math.PI * 2 - Math.PI / 2;
    const r0 = maxRadius * 1.03;
    const r1 = r0 + (t % 3 === 0 ? 11 : 6);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.strokeStyle = hexWithAlpha(theme.ink, t % 3 === 0 ? 0.35 : 0.18);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Radial frequency spokes
  ctx.lineCap = 'round';
  ctx.lineWidth = spokeW;

  for (let i = 0; i < count; i++) {
    const ratio = i / count;
    const angle = ratio * Math.PI * 2 - Math.PI / 2;
    const amp = bars[i];
    const rInner = Math.max(14, baseRadius - amp * innerSpan);
    const rOuter = baseRadius + Math.max(4, amp * outerSpan);

    ctx.strokeStyle = resolveBarColor(ratio, playhead, theme);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.stroke();
  }

  // Inner aperture medallion
  ctx.fillStyle = theme.paper;
  ctx.beginPath();
  ctx.arc(cx, cy, baseRadius * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hexWithAlpha(theme.ink, 0.22);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = theme.muted;
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('360 DEG', cx, cy - 6);
  ctx.fillStyle = theme.ink;
  ctx.fillText(`${count} BINS`, cx, cy + 8);

  // Sweeping radial playhead arm
  if (playhead !== null) {
    const angle = playhead * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * (baseRadius * 0.42), cy + Math.sin(angle) * (baseRadius * 0.42));
    ctx.lineTo(cx + Math.cos(angle) * (maxRadius * 1.04), cy + Math.sin(angle) * (maxRadius * 1.04));
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(
      cx + Math.cos(angle) * (maxRadius * 1.04),
      cy + Math.sin(angle) * (maxRadius * 1.04),
      5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Engine 3 (Canvas): Topographic Ridges (Joy-Division-inspired stacked 3D acoustic slices)
 * with clean paper-colored occlusion beneath every ridge so foreground peaks mask rear lines.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function renderRidgesCanvas(
  ctx: CanvasRenderingContext2D,
  ridges: number[][],
  geo: FrameGeometry,
  config: StudioConfig,
  theme: EditorialTheme,
  playhead: number | null
): void {
  const rowCount = ridges.length;
  if (rowCount === 0) return;

  const padX = 36;
  const padTop = 74;
  const padBottom = 38;
  const startX = geo.artX + padX;
  const usableW = geo.artW - padX * 2;
  const startY = geo.artY + padTop;
  const usableH = geo.artH - padTop - padBottom;
  const rowStep = usableH / Math.max(1, rowCount - 1);
  const peakHeight = Math.min(92, rowStep * (2.6 + config.signal.mirrorSymmetry * 1.1));
  const strokeWidth = Math.max(1.2, 2.0 * config.signal.lineThickness);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (let r = 0; r < rowCount; r++) {
    const row = ridges[r];
    const cols = row.length;
    const baseY = startY + r * rowStep;
    const rowRatio = r / Math.max(1, rowCount - 1);
    const isActiveRow =
      playhead !== null && Math.abs(rowRatio - playhead) <= 1.2 / Math.max(1, rowCount);

    // Build smooth quadratic path along ridge points
    const pts: Array<{ x: number; y: number }> = [];
    for (let c = 0; c < cols; c++) {
      const t = c / Math.max(1, cols - 1);
      pts.push({
        x: startX + t * usableW,
        y: baseY - row[c] * peakHeight,
      });
    }

    // Occlusion fill polygon matching paper color hides lines behind this ridge
    ctx.beginPath();
    ctx.moveTo(pts[0].x, baseY + rowStep * 1.4);
    ctx.lineTo(pts[0].x, pts[0].y);
    for (let c = 1; c < pts.length - 1; c++) {
      const mx = (pts[c].x + pts[c + 1].x) * 0.5;
      const my = (pts[c].y + pts[c + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[c].x, pts[c].y, mx, my);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    ctx.lineTo(pts[pts.length - 1].x, baseY + rowStep * 1.4);
    ctx.closePath();
    ctx.fillStyle = theme.paper;
    ctx.fill();

    // Crisp topographic ridge ink stroke
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let c = 1; c < pts.length - 1; c++) {
      const mx = (pts[c].x + pts[c + 1].x) * 0.5;
      const my = (pts[c].y + pts[c + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[c].x, pts[c].y, mx, my);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);

    if (isActiveRow) {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = strokeWidth * 1.6;
    } else if (playhead !== null && rowRatio < playhead) {
      ctx.strokeStyle = theme.accentEnd
        ? lerpHex(theme.accent, theme.accentEnd, rowRatio)
        : hexWithAlpha(theme.accent, 0.85);
      ctx.lineWidth = strokeWidth;
    } else {
      ctx.strokeStyle = theme.accentEnd
        ? lerpHex(theme.ink, theme.accentEnd, rowRatio * 0.45)
        : theme.ink;
      ctx.lineWidth = strokeWidth;
    }
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Engine 4 (Canvas): Vinyl Groove Spiral - continuous Archimedean spiral modulated along its
 * normal vector by audio amplitude, paired with a center record label and stylus indicator.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function renderVinylCanvas(
  ctx: CanvasRenderingContext2D,
  bars: number[],
  geo: FrameGeometry,
  config: StudioConfig,
  theme: EditorialTheme,
  playhead: number | null
): void {
  const cx = geo.artX + geo.artW / 2;
  const cy = geo.artY + geo.artH / 2;
  const outerR = Math.min(geo.artW, geo.artH) * 0.445;
  const labelR = outerR * 0.30;
  const innerGrooveR = labelR + 18;
  const outerGrooveR = outerR - 14;
  const turns = Math.max(6, Math.min(13, Math.round(config.signal.barDensity / 11)));
  const totalSteps = 1200;
  const modulationDepth = ((outerGrooveR - innerGrooveR) / turns) * (0.28 + 0.22 * config.signal.mirrorSymmetry);

  ctx.save();

  // Subtle disc platter sheen & outer bevel
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fillStyle = hexWithAlpha(theme.ink, theme.isDark ? 0.08 : 0.035);
  ctx.fill();
  ctx.strokeStyle = hexWithAlpha(theme.ink, 0.24);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Compute modulated Archimedean spiral points (outer -> inner like a real vinyl record)
  const points: Array<{ x: number; y: number; progress: number }> = [];
  for (let i = 0; i <= totalSteps; i++) {
    const progress = i / totalSteps;
    const angle = progress * turns * Math.PI * 2 - Math.PI / 2;
    const baseR = outerGrooveR - progress * (outerGrooveR - innerGrooveR);

    // Sample audio envelope smoothly with linear interpolation
    const barPos = progress * (bars.length - 1);
    const b0 = Math.floor(barPos);
    const b1 = Math.min(bars.length - 1, b0 + 1);
    const frac = barPos - b0;
    const amp = bars[b0] * (1 - frac) + bars[b1] * frac;

    // High-frequency acoustic groove ripple scaled by envelope amplitude
    const ripple = Math.sin(progress * Math.PI * 2 * Math.max(40, bars.length * 1.4)) * amp * modulationDepth;
    const r = baseR + ripple;

    points.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
      progress,
    });
  }

  // Draw unplayed / base spiral groove
  ctx.lineWidth = Math.max(1.1, 1.55 * config.signal.lineThickness);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const splitIndex = playhead !== null ? Math.floor(playhead * totalSteps) : -1;

  // Remaining groove segment
  ctx.beginPath();
  const startRem = Math.max(0, splitIndex);
  ctx.moveTo(points[startRem].x, points[startRem].y);
  for (let i = startRem + 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.strokeStyle = hexWithAlpha(theme.ink, playhead !== null ? 0.65 : 0.88);
  ctx.stroke();

  // Played groove segment highlighted in theme accent
  if (splitIndex > 0) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i <= splitIndex; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = Math.max(1.4, 1.85 * config.signal.lineThickness);
    ctx.stroke();

    // Stylus head dot on active groove position
    const head = points[splitIndex];
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.paper;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Center archival vinyl record label
  ctx.beginPath();
  ctx.arc(cx, cy, labelR, 0, Math.PI * 2);
  ctx.fillStyle = theme.accent;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, labelR - 9, 0, Math.PI * 2);
  ctx.strokeStyle = hexWithAlpha(theme.paper, 0.55);
  ctx.lineWidth = 1;
  ctx.stroke();

  // Center label inscription
  ctx.fillStyle = theme.isDark ? '#111218' : '#ffffff';
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SIDE A  33 RPM', cx, cy - labelR * 0.42);
  ctx.fillText('STEREO PRESSING', cx, cy + labelR * 0.44);

  // Spindle hole
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fillStyle = theme.paper;
  ctx.fill();
  ctx.strokeStyle = hexWithAlpha(theme.ink, 0.25);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();
}

/**
 * Engine 5 (Canvas): Sound Card + Scannable QR - minimalist gallery track/podcast card with
 * integrated playback progress rail, framed waveform stage, and real scannable QR block.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function renderSoundCardCanvas(
  ctx: CanvasRenderingContext2D,
  bars: number[],
  geo: FrameGeometry,
  config: StudioConfig,
  theme: EditorialTheme,
  playhead: number | null,
  qrMatrix: QrMatrixData | null,
  displayTime: string
): void {
  const cardX = geo.artX + 8;
  const cardY = geo.artY + 24;
  const cardW = geo.artW - 16;
  const cardH = geo.footerY + geo.footerH - cardY - 12;

  ctx.save();

  // Framed Sound Card container
  traceRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = theme.mat;
  ctx.fill();
  ctx.strokeStyle = hexWithAlpha(theme.ink, 0.14);
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Upper acoustic waveform gallery window
  const wavePad = 34;
  const waveX = cardX + wavePad;
  const waveY = cardY + wavePad;
  const waveW = cardW - wavePad * 2;
  const waveH = cardH * 0.54;

  traceRoundedRect(ctx, waveX, waveY, waveW, waveH, 16);
  ctx.fillStyle = theme.paper;
  ctx.fill();
  ctx.strokeStyle = hexWithAlpha(theme.ink, 0.1);
  ctx.lineWidth = 1;
  ctx.stroke();

  // Pill label inside waveform plate
  ctx.fillStyle = theme.muted;
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('AUDIO PRINT // EDITION 01', waveX + 20, waveY + 18);

  // Waveform bars inside card plate
  const innerPadX = 28;
  const drawW = waveW - innerPadX * 2;
  const drawStartX = waveX + innerPadX;
  const baselineY = waveY + waveH * 0.56;
  const maxHalfH = waveH * 0.34;
  const count = bars.length;
  const step = drawW / Math.max(1, count);
  const barW = Math.max(2, Math.min(step * 0.72, step * 0.54 * config.signal.lineThickness));
  const mirror = config.signal.mirrorSymmetry;

  for (let i = 0; i < count; i++) {
    const ratio = i / Math.max(1, count - 1);
    const up = Math.max(barW, bars[i] * maxHalfH);
    const down = bars[i] * maxHalfH * mirror;
    const x = drawStartX + (i + 0.5) * step - barW / 2;
    ctx.fillStyle = resolveBarColor(ratio, playhead, theme);
    traceRoundedRect(ctx, x, baselineY - up, barW, Math.max(barW, up + down), barW / 2);
    ctx.fill();
  }

  // Playhead rail directly below waveform window
  const railY = waveY + waveH + 34;
  const progress = playhead ?? 0.34;
  ctx.fillStyle = hexWithAlpha(theme.ink, 0.14);
  traceRoundedRect(ctx, waveX, railY, waveW, 5, 2.5);
  ctx.fill();

  ctx.fillStyle = theme.accent;
  traceRoundedRect(ctx, waveX, railY, Math.max(10, waveW * progress), 5, 2.5);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(waveX + waveW * progress, railY + 2.5, 6.5, 0, Math.PI * 2);
  ctx.fill();

  // Timestamps under progress rail
  const currentSec =
    playhead !== null ? formatDuration(playhead * (config.typography.autoTimestamp ? 12 : 12)) : '00:00';
  ctx.fillStyle = theme.muted;
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(playhead !== null ? currentSec : '00:00', waveX, railY + 14);
  ctx.textAlign = 'right';
  ctx.fillText(displayTime, waveX + waveW, railY + 14);

  // Lower editorial metadata (left) + Real Scannable QR Code (right)
  const lowerY = railY + 54;
  const qrSize = 148;
  const qrX = waveX + waveW - qrSize;
  const textMaxW = qrMatrix ? waveW - qrSize - 28 : waveW;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = theme.ink;
  ctx.font = '400 44px "Instrument Serif", Georgia, serif';
  ctx.fillText(
    truncateCanvasText(ctx, config.typography.title || 'Untitled Track', textMaxW),
    waveX,
    lowerY + 8
  );

  ctx.fillStyle = theme.muted;
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText(
    truncateCanvasText(ctx, (config.typography.subtitle || 'STUDIO RECORDING').toUpperCase(), textMaxW),
    waveX,
    lowerY + 66
  );

  // Source URL pill preview on left
  if (config.typography.qrUrl.trim()) {
    const cleanHost = config.typography.qrUrl.replace(/^https?:\/\//i, '');
    ctx.fillStyle = hexWithAlpha(theme.accent, 0.14);
    traceRoundedRect(ctx, waveX, lowerY + 104, Math.min(textMaxW, 290), 30, 15);
    ctx.fill();

    ctx.fillStyle = theme.accent;
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      truncateCanvasText(ctx, cleanHost, Math.min(textMaxW, 266)),
      waveX + 14,
      lowerY + 119
    );
  }

  if (qrMatrix) {
    drawQrOnCanvas(
      ctx,
      qrMatrix,
      qrX,
      lowerY - 2,
      qrSize,
      theme,
      config.typography.qrCaption || 'SCAN TO LISTEN'
    );
  }

  ctx.restore();
}

/**
 * Truncates text gracefully with an ellipsis so long user titles never overflow canvas margins.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function truncateCanvasText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) {
    return text;
  }
  let out = text;
  while (out.length > 2 && ctx.measureText(`${out}...`).width > maxW) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

/**
 * Renders the Swiss editorial title, artist subtitle, duration colophon, and optional
 * scannable QR code badge in the footer region for Linear, Mandala, Ridges, and Vinyl modes.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function renderEditorialFooterCanvas(
  ctx: CanvasRenderingContext2D,
  geo: FrameGeometry,
  config: StudioConfig,
  theme: EditorialTheme,
  qrMatrix: QrMatrixData | null,
  displayTime: string
): void {
  const qrSize = qrMatrix ? 114 : 0;
  const textMaxW = qrMatrix ? geo.artW - qrSize - 28 : geo.artW;
  const topY = geo.footerY + 14;

  ctx.save();

  if (config.frame !== 'polaroid') {
    ctx.strokeStyle = hexWithAlpha(theme.ink, 0.14);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(geo.artX, topY - 12);
    ctx.lineTo(geo.artX + geo.artW, topY - 12);
    ctx.stroke();
  }

  // Editorial Serif Title
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = theme.ink;
  ctx.font = '400 46px "Instrument Serif", Georgia, serif';
  ctx.fillText(
    truncateCanvasText(ctx, config.typography.title || 'Untitled Soundwave', textMaxW),
    geo.artX,
    topY + 4
  );

  // Artist / Subtitle + Technical duration
  ctx.fillStyle = theme.muted;
  ctx.font = '600 12.5px "JetBrains Mono", monospace';
  const subLine = `${(config.typography.subtitle || 'SOUNDWAVE ARCHIVE').toUpperCase()}   /   ${displayTime}`;
  ctx.fillText(truncateCanvasText(ctx, subLine, textMaxW), geo.artX, topY + 66);

  // Subtle archival accent dot + signature line
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(geo.artX + 5, topY + 101, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = hexWithAlpha(theme.ink, 0.52);
  ctx.font = '500 10.5px "JetBrains Mono", monospace';
  ctx.fillText('SOUNDWAVE ART STUDIO  //  ARCHIVAL PRINT', geo.artX + 18, topY + 95);

  if (qrMatrix) {
    drawQrOnCanvas(
      ctx,
      qrMatrix,
      geo.artX + geo.artW - qrSize,
      topY + 2,
      qrSize,
      theme,
      config.typography.qrCaption || 'SCAN TO LISTEN'
    );
  }

  ctx.restore();
}

/**
 * Generates an SVG group string for a crisp vector QR code with quiet zone.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
function buildQrSvgMarkup(
  qr: QrMatrixData,
  x: number,
  y: number,
  boxSize: number,
  theme: EditorialTheme,
  caption?: string
): string {
  const quietPadding = Math.max(8, Math.round(boxSize * 0.085));
  const moduleArea = boxSize - quietPadding * 2;
  const cell = moduleArea / qr.size;
  const plateBg = theme.isDark ? '#faf9f5' : '#ffffff';
  const moduleInk = theme.isDark ? '#121318' : theme.ink;
  const offsetX = x + quietPadding;
  const offsetY = y + quietPadding;

  const rects: string[] = [];
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r * qr.size + c]) {
        const mx = (offsetX + c * cell).toFixed(2);
        const my = (offsetY + r * cell).toFixed(2);
        const sz = (cell + 0.18).toFixed(2);
        rects.push(`<rect x="${mx}" y="${my}" width="${sz}" height="${sz}" fill="${moduleInk}" />`);
      }
    }
  }

  const captionSvg = caption
    ? `<text x="${(x + boxSize / 2).toFixed(1)}" y="${(y + boxSize + 15).toFixed(1)}" text-anchor="middle" fill="${theme.muted}" font-family="'JetBrains Mono', monospace" font-size="9.5" font-weight="600">${escapeXml(caption.toUpperCase().slice(0, 20))}</text>`
    : '';

  return `<g class="qr-code-badge">
    <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${boxSize}" height="${boxSize}" rx="10" fill="${plateBg}" stroke="${hexWithAlpha(theme.ink, 0.16)}" stroke-width="1.25" />
    ${rects.join('')}
    ${captionSvg}
  </g>`;
}

/**
 * Builds a complete, standalone, resolution-independent Vector SVG string matching the
 * Canvas 2D renderer across all 5 visual engines, 4 editorial frames, color themes, and
 * real vector scannable QR codes.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function buildSoundwaveSVG(
  audioData: ProcessedAudioData,
  config: StudioConfig
): string {
  const W = BASE_CANVAS_WIDTH;
  const H = BASE_CANVAS_HEIGHT;
  const theme = resolveThemeColors(config.palette);
  const geo = getFrameGeometry(config.frame, config.typography.showMetadata);
  const showQr =
    (config.engine === 'soundcard' || config.typography.embedQr) &&
    config.typography.qrUrl.trim().length > 0;
  const qrMatrix = showQr ? buildQrMatrix(config.typography.qrUrl) : null;
  const displayTime = config.typography.autoTimestamp
    ? formatDuration(audioData.durationSec)
    : config.typography.timestamp || formatDuration(audioData.durationSec);

  const defs: string[] = [];
  const layers: string[] = [];
  const outerBg = theme.isDark ? '#1d1f29' : '#e7e4ef';

  // Background plate
  layers.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${outerBg}" />`);

  // Frame layer
  if (config.frame === 'stamp') {
    const holes = getStampPerforations(geo);
    defs.push(
      `<mask id="stamp-perf-mask">
        <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" />
        ${holes.map((h) => `<circle cx="${h.x.toFixed(1)}" cy="${h.y.toFixed(1)}" r="${h.r}" fill="#000000" />`).join('')}
      </mask>`
    );
    layers.push(
      `<rect x="${geo.outerX}" y="${geo.outerY}" width="${geo.outerW}" height="${geo.outerH}" fill="${theme.paper}" mask="url(#stamp-perf-mask)" />`,
      `<rect x="${geo.outerX + 26}" y="${geo.outerY + 26}" width="${geo.outerW - 52}" height="${geo.outerH - 52}" fill="none" stroke="${hexWithAlpha(theme.ink, 0.22)}" stroke-width="1.5" />`
    );
  } else {
    const plateFill = config.frame === 'poster' ? theme.mat : theme.paper;
    layers.push(
      `<rect x="${geo.outerX}" y="${geo.outerY}" width="${geo.outerW}" height="${geo.outerH}" rx="${geo.cornerRadius}" fill="${plateFill}" stroke="${hexWithAlpha(theme.ink, 0.14)}" stroke-width="1.5" />`
    );
    if (config.frame === 'poster') {
      const inset = 30;
      layers.push(
        `<rect x="${geo.outerX + inset}" y="${geo.outerY + inset}" width="${geo.outerW - inset * 2}" height="${geo.outerH - inset * 2}" rx="4" fill="${theme.paper}" stroke="${hexWithAlpha(theme.ink, 0.15)}" stroke-width="1" />`
      );
    } else if (config.frame === 'polaroid') {
      layers.push(
        `<rect x="${geo.artX - 10}" y="${geo.artY - 10}" width="${geo.artW + 20}" height="${geo.artH + 20}" fill="${theme.mat}" />`,
        `<rect x="${geo.artX}" y="${geo.artY}" width="${geo.artW}" height="${geo.artH}" fill="${theme.paper}" stroke="${hexWithAlpha(theme.ink, 0.14)}" stroke-width="1" />`
      );
    }
  }

  // Top technical strip
  if (config.frame !== 'polaroid') {
    const headerY = geo.artY - 22;
    const engineTag =
      config.engine === 'linear'
        ? '01 / LINEAR SPECTRUM'
        : config.engine === 'mandala'
          ? '02 / RADIAL MANDALA'
          : config.engine === 'ridges'
            ? '03 / TOPOGRAPHIC RIDGES'
            : config.engine === 'vinyl'
              ? '04 / ARCHIMEDEAN GROOVE'
              : '05 / SOUND CARD EDITION';
    layers.push(
      `<text x="${geo.artX}" y="${headerY}" dominant-baseline="middle" fill="${theme.muted}" font-family="'JetBrains Mono', monospace" font-size="11" font-weight="500">${escapeXml(engineTag)}</text>`,
      `<text x="${geo.artX + geo.artW}" y="${headerY}" text-anchor="end" dominant-baseline="middle" fill="${theme.muted}" font-family="'JetBrains Mono', monospace" font-size="11" font-weight="500">${escapeXml(`PEAK ${audioData.peakDb.toFixed(1)} dB   |   ${displayTime}`)}</text>`,
      `<line x1="${geo.artX}" y1="${headerY + 13}" x2="${geo.artX + geo.artW}" y2="${headerY + 13}" stroke="${hexWithAlpha(theme.ink, 0.11)}" stroke-width="1" />`
    );
  }

  // Visual Engine Vector Geometry
  if (config.engine === 'linear') {
    const bars = audioData.bars;
    const padX = 24;
    const usableW = geo.artW - padX * 2;
    const startX = geo.artX + padX;
    const mirror = config.signal.mirrorSymmetry;
    const baselineY = geo.artY + geo.artH * (0.76 - 0.26 * mirror);
    const maxUpH = (baselineY - geo.artY) * 0.84;
    const maxDownH = (geo.artY + geo.artH - baselineY) * 0.84;
    const step = usableW / Math.max(1, bars.length);
    const barW = Math.max(2, Math.min(step * 0.78, step * 0.56 * config.signal.lineThickness));

    layers.push(
      `<line x1="${startX}" y1="${baselineY.toFixed(1)}" x2="${(startX + usableW).toFixed(1)}" y2="${baselineY.toFixed(1)}" stroke="${hexWithAlpha(theme.ink, 0.14)}" stroke-width="1" />`
    );

    const barRects = bars.map((amp, i) => {
      const ratio = i / Math.max(1, bars.length - 1);
      const upH = Math.max(barW, amp * maxUpH);
      const downH = amp * maxDownH * mirror;
      const x = startX + (i + 0.5) * step - barW / 2;
      const y = baselineY - upH;
      const h = Math.max(barW, upH + downH);
      const fill = resolveBarColor(ratio, null, theme);
      return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${barW.toFixed(2)}" height="${h.toFixed(2)}" rx="${(barW / 2).toFixed(2)}" fill="${fill}" />`;
    });
    layers.push(`<g class="waveform-linear">${barRects.join('')}</g>`);
  } else if (config.engine === 'mandala') {
    const bars = audioData.bars;
    const cx = geo.artX + geo.artW / 2;
    const cy = geo.artY + geo.artH / 2;
    const maxRadius = Math.min(geo.artW, geo.artH) * 0.44;
    const baseRadius = maxRadius * 0.46;
    const outerSpan = maxRadius * 0.52;
    const innerSpan = maxRadius * 0.24 * config.signal.mirrorSymmetry;
    const spokeW = Math.max(1.8, ((2 * Math.PI * baseRadius) / Math.max(1, bars.length)) * 0.46 * config.signal.lineThickness);

    const rings = [baseRadius * 0.56, baseRadius, maxRadius * 0.84, maxRadius * 1.03]
      .map(
        (rad, idx) =>
          `<circle cx="${cx}" cy="${cy}" r="${rad.toFixed(2)}" fill="none" stroke="${hexWithAlpha(theme.ink, idx === 1 ? 0.22 : 0.1)}" stroke-width="${idx === 1 ? 1.2 : 1}" ${idx === 2 ? 'stroke-dasharray="4 6"' : ''} />`
      )
      .join('');

    const spokes = bars
      .map((amp, i) => {
        const ratio = i / bars.length;
        const angle = ratio * Math.PI * 2 - Math.PI / 2;
        const rInner = Math.max(14, baseRadius - amp * innerSpan);
        const rOuter = baseRadius + Math.max(4, amp * outerSpan);
        const x1 = cx + Math.cos(angle) * rInner;
        const y1 = cy + Math.sin(angle) * rInner;
        const x2 = cx + Math.cos(angle) * rOuter;
        const y2 = cy + Math.sin(angle) * rOuter;
        return `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${resolveBarColor(ratio, null, theme)}" stroke-width="${spokeW.toFixed(2)}" stroke-linecap="round" />`;
      })
      .join('');

    layers.push(
      `<g class="waveform-mandala">${rings}${spokes}<circle cx="${cx}" cy="${cy}" r="${(baseRadius * 0.42).toFixed(1)}" fill="${theme.paper}" stroke="${hexWithAlpha(theme.ink, 0.22)}" stroke-width="1.2" /><text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="${theme.muted}" font-family="'JetBrains Mono', monospace" font-size="10" font-weight="600">360 DEG</text><text x="${cx}" y="${cy + 11}" text-anchor="middle" fill="${theme.ink}" font-family="'JetBrains Mono', monospace" font-size="10" font-weight="600">${bars.length} BINS</text></g>`
    );
  } else if (config.engine === 'ridges') {
    const ridges = audioData.ridges;
    const rowCount = ridges.length;
    const padX = 36;
    const padTop = 74;
    const padBottom = 38;
    const startX = geo.artX + padX;
    const usableW = geo.artW - padX * 2;
    const startY = geo.artY + padTop;
    const usableH = geo.artH - padTop - padBottom;
    const rowStep = usableH / Math.max(1, rowCount - 1);
    const peakHeight = Math.min(92, rowStep * (2.6 + config.signal.mirrorSymmetry * 1.1));
    const strokeW = Math.max(1.2, 2.0 * config.signal.lineThickness);

    const ridgeMarkup = ridges
      .map((row, r) => {
        const baseY = startY + r * rowStep;
        const rowRatio = r / Math.max(1, rowCount - 1);
        const pts = row.map((val, c) => ({
          x: startX + (c / Math.max(1, row.length - 1)) * usableW,
          y: baseY - val * peakHeight,
        }));
        const lineD = pts
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
          .join(' ');
        const fillD = `M${pts[0].x.toFixed(1)},${(baseY + rowStep * 1.4).toFixed(1)} ${lineD.slice(1)} L${pts[pts.length - 1].x.toFixed(1)},${(baseY + rowStep * 1.4).toFixed(1)} Z`;
        const stroke = theme.accentEnd
          ? lerpHex(theme.ink, theme.accentEnd, rowRatio * 0.45)
          : theme.ink;
        return `<path d="${fillD}" fill="${theme.paper}" /><path d="${lineD}" fill="none" stroke="${stroke}" stroke-width="${strokeW.toFixed(2)}" stroke-linejoin="round" stroke-linecap="round" />`;
      })
      .join('');

    layers.push(`<g class="waveform-ridges">${ridgeMarkup}</g>`);
  } else if (config.engine === 'vinyl') {
    const bars = audioData.bars;
    const cx = geo.artX + geo.artW / 2;
    const cy = geo.artY + geo.artH / 2;
    const outerR = Math.min(geo.artW, geo.artH) * 0.445;
    const labelR = outerR * 0.30;
    const innerGrooveR = labelR + 18;
    const outerGrooveR = outerR - 14;
    const turns = Math.max(6, Math.min(13, Math.round(config.signal.barDensity / 11)));
    const totalSteps = 1000;
    const modulationDepth = ((outerGrooveR - innerGrooveR) / turns) * (0.28 + 0.22 * config.signal.mirrorSymmetry);

    const pathSegments: string[] = [];
    for (let i = 0; i <= totalSteps; i++) {
      const progress = i / totalSteps;
      const angle = progress * turns * Math.PI * 2 - Math.PI / 2;
      const baseR = outerGrooveR - progress * (outerGrooveR - innerGrooveR);
      const barPos = progress * (bars.length - 1);
      const b0 = Math.floor(barPos);
      const b1 = Math.min(bars.length - 1, b0 + 1);
      const amp = bars[b0] * (1 - (barPos - b0)) + bars[b1] * (barPos - b0);
      const ripple = Math.sin(progress * Math.PI * 2 * Math.max(40, bars.length * 1.4)) * amp * modulationDepth;
      const r = baseR + ripple;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      pathSegments.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }

    const labelTextColor = theme.isDark ? '#111218' : '#ffffff';
    layers.push(
      `<g class="waveform-vinyl">
        <circle cx="${cx}" cy="${cy}" r="${outerR.toFixed(1)}" fill="${hexWithAlpha(theme.ink, 0.04)}" stroke="${hexWithAlpha(theme.ink, 0.24)}" stroke-width="1.6" />
        <path d="${pathSegments.join(' ')}" fill="none" stroke="${theme.ink}" stroke-width="${Math.max(1.1, 1.55 * config.signal.lineThickness).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="${cx}" cy="${cy}" r="${labelR.toFixed(1)}" fill="${theme.accent}" />
        <circle cx="${cx}" cy="${cy}" r="${(labelR - 9).toFixed(1)}" fill="none" stroke="${hexWithAlpha(theme.paper, 0.55)}" stroke-width="1" />
        <text x="${cx}" y="${(cy - labelR * 0.42).toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="${labelTextColor}" font-family="'JetBrains Mono', monospace" font-size="10" font-weight="600">SIDE A  33 RPM</text>
        <text x="${cx}" y="${(cy + labelR * 0.44).toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="${labelTextColor}" font-family="'JetBrains Mono', monospace" font-size="10" font-weight="600">STEREO PRESSING</text>
        <circle cx="${cx}" cy="${cy}" r="10" fill="${theme.paper}" stroke="${hexWithAlpha(theme.ink, 0.25)}" stroke-width="1" />
      </g>`
    );
  } else {
    // Sound Card + Scannable QR vector layout
    const bars = audioData.bars;
    const cardX = geo.artX + 8;
    const cardY = geo.artY + 24;
    const cardW = geo.artW - 16;
    const cardH = geo.footerY + geo.footerH - cardY - 12;
    const wavePad = 34;
    const waveX = cardX + wavePad;
    const waveY = cardY + wavePad;
    const waveW = cardW - wavePad * 2;
    const waveH = cardH * 0.54;
    const innerPadX = 28;
    const drawW = waveW - innerPadX * 2;
    const drawStartX = waveX + innerPadX;
    const baselineY = waveY + waveH * 0.56;
    const maxHalfH = waveH * 0.34;
    const step = drawW / Math.max(1, bars.length);
    const barW = Math.max(2, Math.min(step * 0.72, step * 0.54 * config.signal.lineThickness));
    const mirror = config.signal.mirrorSymmetry;

    const barRects = bars
      .map((amp, i) => {
        const ratio = i / Math.max(1, bars.length - 1);
        const up = Math.max(barW, amp * maxHalfH);
        const down = amp * maxHalfH * mirror;
        const x = drawStartX + (i + 0.5) * step - barW / 2;
        return `<rect x="${x.toFixed(2)}" y="${(baselineY - up).toFixed(2)}" width="${barW.toFixed(2)}" height="${Math.max(barW, up + down).toFixed(2)}" rx="${(barW / 2).toFixed(2)}" fill="${resolveBarColor(ratio, null, theme)}" />`;
      })
      .join('');

    const railY = waveY + waveH + 34;
    const lowerY = railY + 54;
    const qrSize = 148;
    const qrX = waveX + waveW - qrSize;
    const qrSvg = qrMatrix
      ? buildQrSvgMarkup(
          qrMatrix,
          qrX,
          lowerY - 2,
          qrSize,
          theme,
          config.typography.qrCaption || 'SCAN TO LISTEN'
        )
      : '';

    layers.push(
      `<g class="waveform-soundcard">
        <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH.toFixed(1)}" rx="24" fill="${theme.mat}" stroke="${hexWithAlpha(theme.ink, 0.14)}" stroke-width="1.4" />
        <rect x="${waveX}" y="${waveY}" width="${waveW}" height="${waveH.toFixed(1)}" rx="16" fill="${theme.paper}" stroke="${hexWithAlpha(theme.ink, 0.1)}" stroke-width="1" />
        <text x="${waveX + 20}" y="${waveY + 28}" fill="${theme.muted}" font-family="'JetBrains Mono', monospace" font-size="10" font-weight="600">AUDIO PRINT // EDITION 01</text>
        ${barRects}
        <rect x="${waveX}" y="${railY.toFixed(1)}" width="${waveW}" height="5" rx="2.5" fill="${hexWithAlpha(theme.ink, 0.14)}" />
        <rect x="${waveX}" y="${railY.toFixed(1)}" width="${(waveW * 0.34).toFixed(1)}" height="5" rx="2.5" fill="${theme.accent}" />
        <circle cx="${(waveX + waveW * 0.34).toFixed(1)}" cy="${(railY + 2.5).toFixed(1)}" r="6.5" fill="${theme.accent}" />
        <text x="${waveX}" y="${(railY + 26).toFixed(1)}" fill="${theme.muted}" font-family="'JetBrains Mono', monospace" font-size="11">00:00</text>
        <text x="${waveX + waveW}" y="${(railY + 26).toFixed(1)}" text-anchor="end" fill="${theme.muted}" font-family="'JetBrains Mono', monospace" font-size="11">${escapeXml(displayTime)}</text>
        <text x="${waveX}" y="${(lowerY + 42).toFixed(1)}" fill="${theme.ink}" font-family="'Instrument Serif', Georgia, serif" font-size="44">${escapeXml((config.typography.title || 'Untitled Track').slice(0, 26))}</text>
        <text x="${waveX}" y="${(lowerY + 78).toFixed(1)}" fill="${theme.muted}" font-family="'JetBrains Mono', monospace" font-size="13" font-weight="600">${escapeXml((config.typography.subtitle || 'STUDIO RECORDING').toUpperCase().slice(0, 32))}</text>
        ${qrSvg}
      </g>`
    );
  }

  // Footer lockup for non-soundcard engines
  if (config.engine !== 'soundcard' && config.typography.showMetadata) {
    const topY = geo.footerY + 14;
    const qrSize = qrMatrix ? 114 : 0;
    const subLine = `${(config.typography.subtitle || 'SOUNDWAVE ARCHIVE').toUpperCase()}   /   ${displayTime}`;

    if (config.frame !== 'polaroid') {
      layers.push(
        `<line x1="${geo.artX}" y1="${topY - 12}" x2="${geo.artX + geo.artW}" y2="${topY - 12}" stroke="${hexWithAlpha(theme.ink, 0.14)}" stroke-width="1" />`
      );
    }
    layers.push(
      `<text x="${geo.artX}" y="${topY + 40}" fill="${theme.ink}" font-family="'Instrument Serif', Georgia, serif" font-size="46">${escapeXml((config.typography.title || 'Untitled Soundwave').slice(0, 32))}</text>`,
      `<text x="${geo.artX}" y="${topY + 76}" fill="${theme.muted}" font-family="'JetBrains Mono', monospace" font-size="12.5" font-weight="600">${escapeXml(subLine.slice(0, 44))}</text>`,
      `<circle cx="${geo.artX + 5}" cy="${topY + 101}" r="4" fill="${theme.accent}" />`,
      `<text x="${geo.artX + 18}" y="${topY + 105}" fill="${hexWithAlpha(theme.ink, 0.55)}" font-family="'JetBrains Mono', monospace" font-size="10.5" font-weight="500">SOUNDWAVE ART STUDIO  //  ARCHIVAL PRINT</text>`
    );

    if (qrMatrix) {
      layers.push(
        buildQrSvgMarkup(
          qrMatrix,
          geo.artX + geo.artW - qrSize,
          topY + 2,
          qrSize,
          theme,
          config.typography.qrCaption || 'SCAN TO LISTEN'
        )
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by Soundwave Art Studio | Author: Nipuna Lakruwan -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>${defs.join('')}</defs>
  ${layers.join('\n  ')}
</svg>`;
}
