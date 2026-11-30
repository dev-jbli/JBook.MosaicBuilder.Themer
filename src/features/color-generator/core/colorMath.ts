import type {
  ColorOutputFormat,
  ContrastResult,
  HslaColor,
  RgbaColor,
  WcagLevel,
} from '../types';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundDecimal(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Parses Hex (#rgb, #rgba, #rrggbb, #rrggbbaa), RGB/RGBA, or HSL/HSLA strings into RGBA.
 * Returns null if the input cannot be parsed as a valid color.
 */
export function parseColor(input: string): RgbaColor | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Hex (#rgb, #rgba, #rrggbb, #rrggbbaa)
  if (trimmed.startsWith('#') || /^[0-9a-fA-F]{3,8}$/.test(trimmed)) {
    const hex = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
    if (/^[0-9a-fA-F]{3}$/.test(hex)) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      return { r, g, b, a: 1 };
    }
    if (/^[0-9a-fA-F]{4}$/.test(hex)) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = roundDecimal(parseInt(hex[3] + hex[3], 16) / 255, 3);
      return { r, g, b, a };
    }
    if (/^[0-9a-fA-F]{6}$/.test(hex)) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return { r, g, b, a: 1 };
    }
    if (/^[0-9a-fA-F]{8}$/.test(hex)) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = roundDecimal(parseInt(hex.slice(6, 8), 16) / 255, 3);
      return { r, g, b, a };
    }
    return null;
  }

  // rgb() / rgba() — supports both legacy comma syntax and modern space/slash syntax
  const rgbMatch = trimmed.match(/^rgba?\(\s*([^)]+)\s*\)$/i);
  if (rgbMatch) {
    const parts = rgbMatch[1]
      .replace(/\s*\/\s*/, ' ')
      .split(/[\s,]+/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length !== 3 && parts.length !== 4) return null;

    const channels = parts.slice(0, 3).map((part) => {
      if (part.endsWith('%')) {
        const pct = parseFloat(part.slice(0, -1));
        return Number.isFinite(pct) ? clamp(Math.round((pct / 100) * 255), 0, 255) : NaN;
      }
      const num = parseFloat(part);
      return Number.isFinite(num) ? clamp(Math.round(num), 0, 255) : NaN;
    });

    if (channels.some((c) => Number.isNaN(c))) return null;

    let alpha = 1;
    if (parts.length === 4) {
      alpha = parseAlpha(parts[3]);
      if (Number.isNaN(alpha)) return null;
    }

    return { r: channels[0], g: channels[1], b: channels[2], a: alpha };
  }

  // hsl() / hsla() — supports both comma and space/slash syntax
  const hslMatch = trimmed.match(/^hsla?\(\s*([^)]+)\s*\)$/i);
  if (hslMatch) {
    const parts = hslMatch[1]
      .replace(/\s*\/\s*/, ' ')
      .split(/[\s,]+/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length !== 3 && parts.length !== 4) return null;

    const h = parseHue(parts[0]);
    const s = parsePercent(parts[1]);
    const l = parsePercent(parts[2]);

    if (Number.isNaN(h) || Number.isNaN(s) || Number.isNaN(l)) return null;

    let alpha = 1;
    if (parts.length === 4) {
      alpha = parseAlpha(parts[3]);
      if (Number.isNaN(alpha)) return null;
    }

    return hslaToRgba({ h, s, l, a: alpha });
  }

  return null;
}

function parseHue(token: string): number {
  const lower = token.toLowerCase();
  if (lower.endsWith('deg')) {
    const val = parseFloat(lower.slice(0, -3));
    return Number.isFinite(val) ? ((val % 360) + 360) % 360 : NaN;
  }
  if (lower.endsWith('turn')) {
    const val = parseFloat(lower.slice(0, -4));
    return Number.isFinite(val) ? (((val * 360) % 360) + 360) % 360 : NaN;
  }
  if (lower.endsWith('rad')) {
    const val = parseFloat(lower.slice(0, -3));
    return Number.isFinite(val) ? ((((val * 180) / Math.PI) % 360) + 360) % 360 : NaN;
  }
  const val = parseFloat(lower);
  return Number.isFinite(val) ? ((val % 360) + 360) % 360 : NaN;
}

function parsePercent(token: string): number {
  if (!token.endsWith('%')) return NaN;
  const val = parseFloat(token.slice(0, -1));
  return Number.isFinite(val) ? clamp(val, 0, 100) : NaN;
}

function parseAlpha(token: string): number {
  if (token.endsWith('%')) {
    const val = parseFloat(token.slice(0, -1));
    return Number.isFinite(val) ? clamp(roundDecimal(val / 100, 3), 0, 1) : NaN;
  }
  const val = parseFloat(token);
  return Number.isFinite(val) ? clamp(roundDecimal(val, 3), 0, 1) : NaN;
}

export function hslaToRgba(hsla: HslaColor): RgbaColor {
  const h = (((hsla.h % 360) + 360) % 360) / 360;
  const s = clamp(hsla.s, 0, 100) / 100;
  const l = clamp(hsla.l, 0, 100) / 100;

  let r: number;
  let g: number;
  let b: number;

  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number): number => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }

  return {
    r: clamp(Math.round(r * 255), 0, 255),
    g: clamp(Math.round(g * 255), 0, 255),
    b: clamp(Math.round(b * 255), 0, 255),
    a: clamp(roundDecimal(hsla.a, 3), 0, 1),
  };
}

export function rgbaToHsla(rgba: RgbaColor): HslaColor {
  const r = clamp(rgba.r, 0, 255) / 255;
  const g = clamp(rgba.g, 0, 255) / 255;
  const b = clamp(rgba.b, 0, 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
    a: clamp(roundDecimal(rgba.a, 3), 0, 1),
  };
}

/**
 * Linearly mixes two RGBA colors by weight t in [0, 1] (0 = colorA, 1 = colorB).
 */
export function mixColors(colorA: RgbaColor, colorB: RgbaColor, t: number): RgbaColor {
  const weight = clamp(t, 0, 1);
  return {
    r: clamp(Math.round(colorA.r + (colorB.r - colorA.r) * weight), 0, 255),
    g: clamp(Math.round(colorA.g + (colorB.g - colorA.g) * weight), 0, 255),
    b: clamp(Math.round(colorA.b + (colorB.b - colorA.b) * weight), 0, 255),
    a: clamp(roundDecimal(colorA.a + (colorB.a - colorA.a) * weight, 3), 0, 1),
  };
}

const BLACK: RgbaColor = { r: 0, g: 0, b: 0, a: 1 };
const WHITE: RgbaColor = { r: 255, g: 255, b: 255, a: 1 };

/**
 * Generates N progressive darker shades by mixing the base color toward black.
 */
export function generateShades(base: RgbaColor, count: number): RgbaColor[] {
  const safeCount = clamp(Math.round(count), 1, 10);
  const result: RgbaColor[] = [];
  for (let i = 1; i <= safeCount; i++) {
    const ratio = i / (safeCount + 1);
    const mixed = mixColors({ ...base, a: 1 }, BLACK, ratio);
    result.push({ ...mixed, a: base.a });
  }
  return result;
}

/**
 * Generates N progressive lighter tints by mixing the base color toward white.
 */
export function generateTints(base: RgbaColor, count: number): RgbaColor[] {
  const safeCount = clamp(Math.round(count), 1, 10);
  const result: RgbaColor[] = [];
  for (let i = 1; i <= safeCount; i++) {
    const ratio = i / (safeCount + 1);
    const mixed = mixColors({ ...base, a: 1 }, WHITE, ratio);
    result.push({ ...mixed, a: base.a });
  }
  return result;
}

/**
 * Produces a transparent stop from a base color at opacity percentage (5..90).
 */
export function withAlphaPercent(base: RgbaColor, percent: number): RgbaColor {
  return {
    r: base.r,
    g: base.g,
    b: base.b,
    a: clamp(roundDecimal(percent / 100, 2), 0, 1),
  };
}

function toHexByte(num: number): string {
  return clamp(Math.round(num), 0, 255).toString(16).padStart(2, '0');
}

/**
 * Formats an RGBA color into a CSS string in 'hsla', 'hex', or 'rgb' format.
 * All outputs pass MosaicBuilder's CSSTokenValidatorColor (integer RGB bytes, 6/8-char hex, hsla).
 */
export function formatColor(rgba: RgbaColor, format: ColorOutputFormat): string {
  const r = clamp(Math.round(rgba.r), 0, 255);
  const g = clamp(Math.round(rgba.g), 0, 255);
  const b = clamp(Math.round(rgba.b), 0, 255);
  const a = clamp(roundDecimal(rgba.a, 2), 0, 1);

  if (format === 'hex') {
    const baseHex = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
    if (a >= 1) {
      return baseHex;
    }
    return `${baseHex}${toHexByte(Math.round(a * 255))}`;
  }

  if (format === 'rgb') {
    if (a >= 1) {
      return `rgb(${r}, ${g}, ${b})`;
    }
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  // 'hsla'
  const hsla = rgbaToHsla({ r, g, b, a });
  return `hsla(${hsla.h}, ${hsla.s}%, ${hsla.l}%, ${a})`;
}

/**
 * Converts any valid CSS color string to 6-digit #rrggbb for native <input type="color">.
 */
export function toPickerHex(input: string, fallback = '#3b82f6'): string {
  const parsed = parseColor(input);
  if (!parsed) return fallback;
  return `#${toHexByte(parsed.r)}${toHexByte(parsed.g)}${toHexByte(parsed.b)}`;
}

/**
 * Computes WCAG 2.1 relative luminance for an opaque sRGB color.
 */
export function getRelativeLuminance(rgba: RgbaColor): number {
  const linearize = (channel: number): number => {
    const s = clamp(channel, 0, 255) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const r = linearize(rgba.r);
  const g = linearize(rgba.g);
  const b = linearize(rgba.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes WCAG 2.1 contrast ratio between two opaque colors (1.0 .. 21.0).
 */
export function getContrastRatio(foreground: RgbaColor, background: RgbaColor): number {
  const l1 = getRelativeLuminance(foreground);
  const l2 = getRelativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return roundDecimal((lighter + 0.05) / (darker + 0.05), 2);
}

export function getWcagLevel(ratio: number): WcagLevel {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA Large';
  return 'Fail';
}

const DARK_TEXT: RgbaColor = { r: 17, g: 24, b: 39, a: 1 };

/**
 * Evaluates WCAG contrast against a surface and determines the best readable label color on top of the swatch.
 */
export function evaluateContrast(swatch: RgbaColor, surface: RgbaColor): ContrastResult {
  const ratio = getContrastRatio(swatch, surface);
  const againstWhite = getContrastRatio(swatch, WHITE);
  const againstBlack = getContrastRatio(swatch, DARK_TEXT);

  const useWhiteText = againstWhite >= againstBlack;
  const bestTextColor = useWhiteText ? '#ffffff' : '#111827';
  const bestRatio = useWhiteText ? againstWhite : againstBlack;

  return {
    ratio,
    level: getWcagLevel(ratio),
    againstWhite,
    againstBlack,
    bestTextColor,
    bestRatio,
    bestLevel: getWcagLevel(bestRatio),
  };
}
