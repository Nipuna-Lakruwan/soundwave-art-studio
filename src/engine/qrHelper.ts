/*
 * File: src/engine/qrHelper.ts
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Generates real scannable QR code boolean matrices via the `qrcode` library
 *              for crisp Canvas 2D and resolution-independent Vector SVG rendering inside
 *              Sound Card + QR mode and optional poster QR badges.
 */

import QRCode from 'qrcode';

export interface QrMatrixData {
  size: number;
  modules: boolean[];
  url: string;
}

const matrixCache = new Map<string, QrMatrixData>();

/**
 * Synchronously builds a real scannable QR matrix (error correction level M) for the given
 * track or podcast URL. Results are cached by normalized URL for zero-jank live rendering.
 * Author: Nipuna Lakruwan | Date: 2026-11-28
 */
export function buildQrMatrix(rawUrl: string): QrMatrixData | null {
  const url = (rawUrl || '').trim();
  if (!url) {
    return null;
  }

  const cached = matrixCache.get(url);
  if (cached) {
    return cached;
  }

  try {
    const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
    const size = qr.modules.size;
    const modules = new Array<boolean>(size * size);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        modules[r * size + c] = Boolean(qr.modules.get(r, c));
      }
    }
    const result: QrMatrixData = { size, modules, url };
    if (matrixCache.size > 48) {
      matrixCache.clear();
    }
    matrixCache.set(url, result);
    return result;
  } catch {
    return null;
  }
}
