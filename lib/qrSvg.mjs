/**
 * Zero-dependency ISO/IEC 18004 Byte-mode QR Code SVG encoder.
 * Supports Versions 1-10 at Error Correction Level M (up to 213 UTF-8 bytes).
 * Produces crisp vector SVG paths for A4 print posters at any DPI.
 */

// ECC Level M block specs per version (1-indexed):
// [totalDataCodewords, ecCodewordsPerBlock, numBlocksGroup1, dataCwGroup1, numBlocksGroup2, dataCwGroup2]
const VERSION_SPECS_M = [
  null,
  [16, 10, 1, 16, 0, 0], // V1 (21x21)
  [28, 16, 1, 28, 0, 0], // V2 (25x25)
  [44, 26, 1, 44, 0, 0], // V3 (29x29)
  [64, 18, 2, 32, 0, 0], // V4 (33x33)
  [86, 24, 2, 43, 0, 0], // V5 (37x37)
  [108, 16, 4, 27, 0, 0], // V6 (41x41)
  [124, 18, 4, 31, 0, 0], // V7 (45x45)
  [154, 22, 2, 38, 2, 39], // V8 (49x49)
  [182, 22, 3, 36, 2, 37], // V9 (53x53)
  [216, 26, 4, 43, 1, 44], // V10 (57x57)
];

// Alignment pattern center coordinates per version (1-indexed)
const ALIGNMENT_CENTERS = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

// Remainder bits after data+EC codewords per version (1-indexed)
const REMAINDER_BITS = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];

// Format info strings for ECC Level M (00) + mask 0..7 (pre-computed BCH + XOR 0x5412)
const FORMAT_INFO_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0,
];

// Version info strings (18-bit BCH) for versions 7..10
const VERSION_INFO = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

// GF(256) log / exp tables with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(data.length + ecCount);
  rem.set(data, 0);
  for (let i = 0; i < data.length; i += 1) {
    const coef = rem[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        rem[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return Array.from(rem.slice(data.length));
}

function utf8Bytes(str) {
  if (typeof TextEncoder !== "undefined") {
    return Array.from(new TextEncoder().encode(str));
  }
  return Array.from(Buffer.from(str, "utf8"));
}

function chooseVersion(byteLen) {
  for (let v = 1; v < VERSION_SPECS_M.length; v += 1) {
    const totalDataCw = VERSION_SPECS_M[v][0];
    const countBits = v <= 9 ? 8 : 16;
    const capacityBits = totalDataCw * 8;
    const neededBits = 4 + countBits + byteLen * 8;
    if (neededBits <= capacityBits) return v;
  }
  throw new Error(`QR payload too long (${byteLen} bytes; max 213 bytes for V10-M).`);
}

function pushBits(bits, value, length) {
  for (let i = length - 1; i >= 0; i -= 1) {
    bits.push((value >>> i) & 1);
  }
}

function buildCodewords(bytes, version) {
  const [totalDataCw, ecPerBlock, g1Blocks, g1Len, g2Blocks, g2Len] = VERSION_SPECS_M[version];
  const bits = [];
  // Byte mode indicator (0100) + character count
  pushBits(bits, 0b0100, 4);
  pushBits(bits, bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(bits, b, 8);

  const capacityBits = totalDataCw * 8;
  const termLen = Math.min(4, capacityBits - bits.length);
  pushBits(bits, 0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    dataCw.push(byte);
  }

  let padToggle = true;
  while (dataCw.length < totalDataCw) {
    dataCw.push(padToggle ? 0xec : 0x11);
    padToggle = !padToggle;
  }

  // Split into RS blocks
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let b = 0; b < g1Blocks; b += 1) {
    const slice = dataCw.slice(offset, offset + g1Len);
    offset += g1Len;
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEc(slice, ecPerBlock));
  }
  for (let b = 0; b < g2Blocks; b += 1) {
    const slice = dataCw.slice(offset, offset + g2Len);
    offset += g2Len;
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEc(slice, ecPerBlock));
  }

  // Interleave data codewords, then EC codewords
  const out = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) out.push(block[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (const block of ecBlocks) {
      out.push(block[i]);
    }
  }
  return out;
}

function createGrid(size, fill = 0) {
  return Array.from({ length: size }, () => new Uint8Array(size).fill(fill));
}

function placeFinder(grid, isFunc, top, left) {
  const size = grid.length;
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = top + dr;
      const c = left + dc;
      if (r < 0 || c < 0 || r >= size || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const dark =
        inOuter &&
        (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
      grid[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    }
  }
}

function placeAlignment(grid, isFunc, cr, cc) {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      grid[cr + dr][cc + dc] = dark ? 1 : 0;
      isFunc[cr + dr][cc + dc] = 1;
    }
  }
}

function applyMaskBit(mask, r, c) {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function placeFormatInfo(grid, isFunc, mask) {
  const size = grid.length;
  const bits = FORMAT_INFO_M[mask];
  // Top-left copy (LSB at bit 0)
  for (let i = 0; i <= 5; i += 1) {
    grid[8][i] = (bits >>> (14 - i)) & 1;
    isFunc[8][i] = 1;
  }
  grid[8][7] = (bits >>> 8) & 1;
  isFunc[8][7] = 1;
  grid[8][8] = (bits >>> 7) & 1;
  isFunc[8][8] = 1;
  grid[7][8] = (bits >>> 6) & 1;
  isFunc[7][8] = 1;
  for (let i = 0; i <= 5; i += 1) {
    grid[5 - i][8] = (bits >>> (5 - i)) & 1;
    isFunc[5 - i][8] = 1;
  }
  // Split copy (bottom-left vertical + top-right horizontal)
  for (let i = 0; i <= 6; i += 1) {
    grid[size - 1 - i][8] = (bits >>> (14 - i)) & 1;
    isFunc[size - 1 - i][8] = 1;
  }
  for (let i = 0; i <= 7; i += 1) {
    grid[8][size - 8 + i] = (bits >>> (7 - i)) & 1;
    isFunc[8][size - 8 + i] = 1;
  }
}

function placeVersionInfo(grid, isFunc, version) {
  const bits = VERSION_INFO[version];
  if (!bits) return;
  const size = grid.length;
  for (let i = 0; i < 18; i += 1) {
    const dark = (bits >>> i) & 1;
    const r = Math.floor(i / 3);
    const c = size - 11 + (i % 3);
    grid[r][c] = dark;
    isFunc[r][c] = 1;
    grid[c][r] = dark;
    isFunc[c][r] = 1;
  }
}

function scorePenalty(grid) {
  const size = grid.length;
  let penalty = 0;

  // Rule 1: Runs of 5+ same-color modules in rows & columns
  for (let r = 0; r < size; r += 1) {
    let run = 1;
    for (let c = 1; c < size; c += 1) {
      if (grid[r][c] === grid[r][c - 1]) {
        run += 1;
      } else {
        if (run >= 5) penalty += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) penalty += 3 + (run - 5);
  }
  for (let c = 0; c < size; c += 1) {
    let run = 1;
    for (let r = 1; r < size; r += 1) {
      if (grid[r][c] === grid[r - 1][c]) {
        run += 1;
      } else {
        if (run >= 5) penalty += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) penalty += 3 + (run - 5);
  }

  // Rule 2: 2x2 solid blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // Rule 4: Dark module balance
  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) darkCount += grid[r][c];
  }
  const pct = (darkCount * 100) / (size * size);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

/**
 * Encodes a UTF-8 string into a square QR boolean/0-1 matrix (without quiet zone).
 */
export function encodeQrMatrix(text) {
  const input = String(text ?? "");
  if (!input.length) {
    throw new Error("QR payload cannot be empty.");
  }

  const bytes = utf8Bytes(input);
  const version = chooseVersion(bytes.length);
  const size = 17 + version * 4;
  const codewords = buildCodewords(bytes, version);

  const bitStream = [];
  for (const cw of codewords) pushBits(bitStream, cw, 8);
  for (let i = 0; i < REMAINDER_BITS[version]; i += 1) bitStream.push(0);

  const base = createGrid(size, 0);
  const isFunc = createGrid(size, 0);

  // Finder patterns + separators
  placeFinder(base, isFunc, 0, 0);
  placeFinder(base, isFunc, 0, size - 7);
  placeFinder(base, isFunc, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0 ? 1 : 0;
    base[6][i] = dark;
    isFunc[6][i] = 1;
    base[i][6] = dark;
    isFunc[i][6] = 1;
  }

  // Alignment patterns (skip corners overlapping finder patterns)
  const centers = ALIGNMENT_CENTERS[version];
  for (const cr of centers) {
    for (const cc of centers) {
      if (isFunc[cr][cc]) continue;
      placeAlignment(base, isFunc, cr, cc);
    }
  }

  // Dark module
  base[size - 8][8] = 1;
  isFunc[size - 8][8] = 1;

  // Reserve format info + version info areas before placing data
  placeFormatInfo(base, isFunc, 0);
  if (version >= 7) placeVersionInfo(base, isFunc, version);

  // Zig-zag upward/downward data placement
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5;
    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = col - dx;
        if (isFunc[row][c]) continue;
        base[row][c] = bitIdx < bitStream.length ? bitStream[bitIdx] : 0;
        bitIdx += 1;
      }
    }
    upward = !upward;
  }

  // Evaluate all 8 masks and keep lowest penalty
  let bestGrid = null;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = base.map((row) => new Uint8Array(row));
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isFunc[r][c] && applyMaskBit(mask, r, c)) {
          candidate[r][c] ^= 1;
        }
      }
    }
    placeFormatInfo(candidate, createGrid(size, 0), mask);
    if (version >= 7) placeVersionInfo(candidate, createGrid(size, 0), version);

    const p = scorePenalty(candidate);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestGrid = candidate;
    }
  }

  return bestGrid.map((row) => Array.from(row));
}

/**
 * Returns compact inline SVG geometry with a 4-module quiet zone.
 */
export function qrToSvgData(text, quietZone = 4) {
  const matrix = encodeQrMatrix(text);
  const dim = matrix.length;
  const q = Math.max(0, Number(quietZone) || 0);
  const total = dim + q * 2;
  const parts = [];

  for (let r = 0; r < dim; r += 1) {
    let c = 0;
    while (c < dim) {
      if (matrix[r][c] === 1) {
        const start = c;
        while (c < dim && matrix[r][c] === 1) c += 1;
        const w = c - start;
        parts.push(`M${start + q},${r + q}h${w}v1h-${w}z`);
      } else {
        c += 1;
      }
    }
  }

  return {
    size: dim,
    totalSize: total,
    viewBox: `0 0 ${total} ${total}`,
    pathD: parts.join(""),
  };
}
