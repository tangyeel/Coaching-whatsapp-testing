// Palette sampled from public/hero/classroom-hero.jpg by scripts/sample-palette.py.
// Deep: darkest shadow. Light: brightest lit surface. Accent: saturated green
// from the phone notification on the desk. Surfaces are lightness steps from
// deep toward light. No cream, indigo, or orange.

export const PHOTO_PALETTE = {
  deep: "#010303",
  light: "#F9F9EF",
  accent: "#21CF44",
};

export const TOKENS = {
  deep: "#010303",
  surface1: "#121817",
  surface2: "#1C2321",
  surface3: "#2A3230",
  light: "#F9F9EF",
  lightMuted: "#ADB3A9",
  lightSubtle: "#7E867F",
  accent: "#21CF44",
  accentHover: "#45DE63",
  accentSoft: "#0F2417",
  danger: "#E5484D",
  dangerSoft: "#2A1517",
};

export function hexToRgb(hex) {
  const clean = String(hex).replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function mixHex(from, to, amount) {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const t = Math.max(0, Math.min(1, amount));
  const ch = (x, y) => Math.round(x + (y - x) * t);
  const hex = (v) => v.toString(16).padStart(2, "0");
  return `#${hex(ch(a.r, b.r))}${hex(ch(a.g, b.g))}${hex(ch(a.b, b.b))}`.toUpperCase();
}
