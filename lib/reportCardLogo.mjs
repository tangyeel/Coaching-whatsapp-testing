// Loads the institute logo for the PDF report card without any extra package.
// Supports PNG and JPEG from a Supabase Storage URL or a base64 data URI.
// Unsupported formats (WebP, SVG) return null, and the report card then shows
// the institute name only.

import { deflateSync, inflateSync } from "node:zlib";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MAX_LOGO_PIXELS = 4_000_000;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function normalizeMime(mime) {
  const clean = String(mime || "").toLowerCase().split(";")[0].trim();
  if (clean === "image/jpg" || clean === "image/pjpeg") return "image/jpeg";
  if (clean === "image/png") return "image/png";
  if (clean === "image/jpeg") return "image/jpeg";
  return clean;
}

function parseDataUri(logoUrl) {
  const match = /^data:([^;,]+)?((?:;[^,]*)*),(.*)$/s.exec(logoUrl);
  if (!match) return null;
  const mime = normalizeMime(match[1]);
  const params = match[2] || "";
  const payload = match[3] || "";
  try {
    const buffer = /;base64/i.test(params)
      ? Buffer.from(payload.replace(/\s+/g, ""), "base64")
      : Buffer.from(decodeURIComponent(payload), "latin1");
    return { mime, buffer };
  } catch {
    return null;
  }
}

function readJpeg(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  let offset = 2;
  let width = 0;
  let height = 0;
  let components = 3;

  while (offset + 3 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (buffer[offset] === 0xff) offset += 1;
    const marker = buffer[offset];
    offset += 1;

    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd9 || marker === 0xda) break;

    if (offset + 2 > buffer.length) break;
    const segmentLength = buffer.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buffer.length) break;

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (segmentLength < 8) return null;
      height = buffer.readUInt16BE(offset + 3);
      width = buffer.readUInt16BE(offset + 5);
      components = buffer[offset + 7];
      break;
    }
    offset += segmentLength;
  }

  if (!width || !height) return null;
  if (width * height > MAX_LOGO_PIXELS) return null;
  if (components !== 1 && components !== 3) return null;

  return {
    type: "jpeg",
    width,
    height,
    components,
    data: buffer,
  };
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilterPng(raw, width, height, channels, bitDepth) {
  const bytesPerPixel = Math.max(1, Math.ceil((channels * bitDepth) / 8));
  const stride = Math.ceil((width * channels * bitDepth) / 8);
  if (raw.length < (stride + 1) * height) return null;

  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const rowIn = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const rowOut = out.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;

    for (let x = 0; x < stride; x += 1) {
      const left = x >= bytesPerPixel ? rowOut[x - bytesPerPixel] : 0;
      const up = prev ? prev[x] : 0;
      const upLeft = prev && x >= bytesPerPixel ? prev[x - bytesPerPixel] : 0;
      let value = rowIn[x];
      if (filter === 1) value = (value + left) & 0xff;
      else if (filter === 2) value = (value + up) & 0xff;
      else if (filter === 3) value = (value + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) value = (value + paeth(left, up, upLeft)) & 0xff;
      else if (filter !== 0) return null;
      rowOut[x] = value;
    }
  }
  return out;
}

function readPng(buffer) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return null;

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 0;
  let interlace = 0;
  let palette = null;
  let transparency = null;
  const idatParts = [];

  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) return null;
    const chunk = buffer.subarray(dataStart, dataEnd);

    if (type === "IHDR") {
      if (length < 13) return null;
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      bitDepth = chunk[8];
      colorType = chunk[9];
      interlace = chunk[12];
    } else if (type === "PLTE") {
      palette = Buffer.from(chunk);
    } else if (type === "tRNS") {
      transparency = Buffer.from(chunk);
    } else if (type === "IDAT") {
      idatParts.push(chunk);
    } else if (type === "IEND") {
      break;
    }
    offset = dataEnd + 4;
  }

  if (!width || !height || interlace !== 0) return null;
  if (width * height > MAX_LOGO_PIXELS) return null;
  if (![0, 2, 3, 4, 6].includes(colorType)) return null;
  if (colorType === 3 && !palette) return null;
  if (colorType === 2 || colorType === 4 || colorType === 6) {
    if (bitDepth !== 8) return null;
  } else if (![1, 2, 4, 8].includes(bitDepth)) {
    return null;
  }

  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  let raw;
  try {
    raw = inflateSync(Buffer.concat(idatParts), {
      maxOutputLength: MAX_LOGO_PIXELS * 4 + 65536,
    });
  } catch {
    return null;
  }

  const pixels = unfilterPng(raw, width, height, channels, bitDepth);
  if (!pixels) return null;

  const rgb = Buffer.alloc(width * height * 3);
  const alpha = Buffer.alloc(width * height, 255);
  let hasAlpha = false;
  const stride = Math.ceil((width * channels * bitDepth) / 8);
  const maxSample = (1 << bitDepth) - 1;

  const sample = (row, index) => {
    if (bitDepth === 8) return pixels[row * stride + index];
    const bitOffset = index * bitDepth;
    const byte = pixels[row * stride + (bitOffset >> 3)];
    const shift = 8 - bitDepth - (bitOffset & 7);
    const value = (byte >> shift) & maxSample;
    return Math.round((value * 255) / maxSample);
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const outIndex = y * width + x;
      let r;
      let g;
      let b;
      let a = 255;

      if (colorType === 0) {
        const gray = sample(y, x);
        r = gray;
        g = gray;
        b = gray;
        if (transparency && transparency.length >= 2) {
          const rawValue = pixels[y * stride + x];
          if (rawValue === transparency.readUInt16BE(0)) a = 0;
        }
      } else if (colorType === 2) {
        const base = y * stride + x * 3;
        r = pixels[base];
        g = pixels[base + 1];
        b = pixels[base + 2];
      } else if (colorType === 3) {
        const index = sample(y, x);
        if (index * 3 + 2 >= palette.length) return null;
        r = palette[index * 3];
        g = palette[index * 3 + 1];
        b = palette[index * 3 + 2];
        if (transparency && index < transparency.length) a = transparency[index];
      } else if (colorType === 4) {
        const base = y * stride + x * 2;
        r = pixels[base];
        g = pixels[base];
        b = pixels[base];
        a = pixels[base + 1];
      } else {
        const base = y * stride + x * 4;
        r = pixels[base];
        g = pixels[base + 1];
        b = pixels[base + 2];
        a = pixels[base + 3];
      }

      rgb[outIndex * 3] = r;
      rgb[outIndex * 3 + 1] = g;
      rgb[outIndex * 3 + 2] = b;
      alpha[outIndex] = a;
      if (a !== 255) hasAlpha = true;
    }
  }

  return {
    type: "png",
    width,
    height,
    data: deflateSync(rgb),
    smask: hasAlpha ? deflateSync(alpha) : null,
  };
}

export function prepareReportCardLogo(buffer, mime) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null;
  if (buffer.length > MAX_LOGO_BYTES) return null;

  const cleanMime = normalizeMime(mime);
  const sniffed =
    cleanMime ||
    (buffer[0] === 0x89 && buffer[1] === 0x50 ? "image/png" : "") ||
    (buffer[0] === 0xff && buffer[1] === 0xd8 ? "image/jpeg" : "");

  if (sniffed === "image/png") return readPng(buffer);
  if (sniffed === "image/jpeg") return readJpeg(buffer);
  return null;
}

function isAllowedLogoUrl(logoUrl, supabaseUrl) {
  try {
    const url = new URL(logoUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    if (!supabaseUrl) return false;
    const allowed = new URL(supabaseUrl);
    return url.hostname.toLowerCase() === allowed.hostname.toLowerCase();
  } catch {
    return false;
  }
}

export async function resolveReportCardLogo(
  logoUrl,
  { fetchImpl = fetch, supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL } = {}
) {
  if (!logoUrl || typeof logoUrl !== "string") return null;

  if (logoUrl.startsWith("data:")) {
    const parsed = parseDataUri(logoUrl);
    if (!parsed) return null;
    return prepareReportCardLogo(parsed.buffer, parsed.mime);
  }

  if (!isAllowedLogoUrl(logoUrl, supabaseUrl)) return null;

  try {
    const response = await fetchImpl(logoUrl, {
      headers: { Accept: "image/png,image/jpeg,*/*;q=0.5" },
      redirect: "error",
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const contentLength = Number(response.headers?.get?.("content-length") || 0);
    if (contentLength > 2 * 1024 * 1024) return null;
    const contentType = response.headers?.get?.("content-type") || "";
    const buffer = Buffer.from(await response.arrayBuffer());
    return prepareReportCardLogo(buffer, normalizeMime(contentType));
  } catch {
    return null;
  }
}
