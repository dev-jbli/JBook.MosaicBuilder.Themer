import { describe, expect, it } from 'vitest';
import {
  evaluateContrast,
  formatColor,
  generateShades,
  generateTints,
  getContrastRatio,
  parseColor,
  withAlphaPercent,
} from '../features/color-generator/core/colorMath';
import {
  buildCssVarName,
  buildThemeClassName,
  buildUtilityClassName,
  slugifyToken,
} from '../features/color-generator/core/slugify';

describe('colorMath & slugify', () => {
  it('parses Hex (3/6/8), RGB/RGBA, and HSL/HSLA formats accurately', () => {
    expect(parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor('#3b82f6')).toEqual({ r: 59, g: 130, b: 246, a: 1 });
    expect(parseColor('#3b82f680')?.a).toBeCloseTo(0.502, 2);

    expect(parseColor('rgb(59, 130, 246)')).toEqual({ r: 59, g: 130, b: 246, a: 1 });
    expect(parseColor('rgba(59, 130, 246, 0.5)')).toEqual({ r: 59, g: 130, b: 246, a: 0.5 });
    expect(parseColor('rgb(59 130 246 / 50%)')).toEqual({ r: 59, g: 130, b: 246, a: 0.5 });

    const hsl = parseColor('hsl(217, 91%, 60%)');
    expect(hsl).not.toBeNull();
    expect(hsl!.r).toBeGreaterThan(50);
    expect(hsl!.b).toBeGreaterThan(230);

    const hsla = parseColor('hsla(0, 100%, 50%, 0.4)');
    expect(hsla).toEqual({ r: 255, g: 0, b: 0, a: 0.4 });

    expect(parseColor('not-a-color')).toBeNull();
    expect(parseColor({ var: 'uuid-123' } as unknown as string)).toBeNull();
  });

  it('formats colors into hsla, hex, and rgb/rgba compatible with Mosaic validators', () => {
    const blue = { r: 59, g: 130, b: 246, a: 1 };
    const blueHalf = { r: 59, g: 130, b: 246, a: 0.5 };

    expect(formatColor(blue, 'hex')).toBe('#3b82f6');
    expect(formatColor(blueHalf, 'hex')).toBe('#3b82f680');

    expect(formatColor(blue, 'rgb')).toBe('rgb(59, 130, 246)');
    expect(formatColor(blueHalf, 'rgb')).toBe('rgba(59, 130, 246, 0.5)');

    expect(formatColor(blue, 'hsla')).toMatch(/^hsla\(\d+, \d+%, \d+%, 1\)$/);
    expect(formatColor(blueHalf, 'hsla')).toMatch(/^hsla\(\d+, \d+%, \d+%, 0\.5\)$/);
  });

  it('generates progressively darker shades and lighter tints', () => {
    const base = { r: 100, g: 150, b: 200, a: 1 };
    const shades = generateShades(base, 5);
    const tints = generateTints(base, 5);

    expect(shades).toHaveLength(5);
    expect(tints).toHaveLength(5);

    for (let i = 1; i < shades.length; i++) {
      expect(shades[i].r).toBeLessThan(shades[i - 1].r);
      expect(shades[i].b).toBeLessThan(shades[i - 1].b);
    }

    for (let i = 1; i < tints.length; i++) {
      expect(tints[i].r).toBeGreaterThan(tints[i - 1].r);
      expect(tints[i].b).toBeGreaterThan(tints[i - 1].b);
    }

    const alpha30 = withAlphaPercent(base, 30);
    expect(alpha30.a).toBe(0.3);
  });

  it('computes accurate WCAG 2.1 contrast ratios and levels', () => {
    const black = { r: 0, g: 0, b: 0, a: 1 };
    const white = { r: 255, g: 255, b: 255, a: 1 };
    expect(getContrastRatio(black, white)).toBe(21);

    const evalBlackOnWhite = evaluateContrast(black, white);
    expect(evalBlackOnWhite.level).toBe('AAA');
    expect(evalBlackOnWhite.bestTextColor).toBe('#ffffff');
  });

  it('normalizes token slugs, CSS custom properties, theme classes, and utility classes with prefixes', () => {
    expect(slugifyToken('  Primary Accent!! ')).toBe('primary-accent');
    expect(buildCssVarName('', 'primary')).toBe('--primary');
    expect(buildCssVarName('site', 'primary', 'd-2')).toBe('--site-primary-d-2');
    expect(buildUtilityClassName('site-', 'bg', 'primary-l-1')).toBe('site-bg-primary-l-1');
    expect(buildThemeClassName('', 'dark')).toBe('theme-dark');
    expect(buildThemeClassName('', 'light')).toBe('theme-light');
    expect(buildThemeClassName('site', 'dark')).toBe('site-theme-dark');
    expect(buildThemeClassName('site-', 'light')).toBe('site-theme-light');
  });
});
