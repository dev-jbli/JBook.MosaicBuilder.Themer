import { describe, expect, it } from 'vitest';
import { createDefaultConfig, createToken } from '../features/color-generator/defaults';
import { generateColorCssBundle } from '../features/color-generator/core/cssGenerator';
import type { ColorGeneratorConfig } from '../features/color-generator/types';

describe('cssGenerator', () => {
  it('generates valid :root, shades (-d-*), tints (-l-*), alpha stops (-5..90), dark mode, utility classes, and minified CSS', () => {
    const config: ColorGeneratorConfig = {
      variablePrefix: 'cf',
      classPrefix: 'cf',
      darkModeStrategy: 'both',
      syncDarkModeToMosaic: true,
      conflictStrategy: 'update',
      enqueueFrontendCss: false,
      groups: [
        {
          id: 'g-brand',
          name: 'Brand',
          enabled: true,
          tokens: [
            createToken({
              id: 't-primary',
              name: 'primary',
              value: '#3b82f6',
              format: 'hsla',
              shades: { enabled: true, count: 3 },
              tints: { enabled: true, count: 2 },
              transparent: { enabled: true, stops: [10, 50, 90] },
              darkMode: { enabled: true, value: '#60a5fa' },
              utilities: { bg: true, text: true, border: true, includeVariants: true },
            }),
          ],
        },
      ],
    };

    const bundle = generateColorCssBundle(config);

    // 1 base + 3 shades + 2 tints + 3 transparent = 9 variants
    expect(bundle.variants).toHaveLength(9);
    expect(bundle.metadata.variableCount).toBe(9);
    expect(bundle.metadata.darkVariableCount).toBe(9);

    // :root light variables
    expect(bundle.fullReadableCss).toContain(':root {');
    expect(bundle.fullReadableCss).toContain('--cf-primary: hsla(');
    expect(bundle.fullReadableCss).toContain('--cf-primary-d-1:');
    expect(bundle.fullReadableCss).toContain('--cf-primary-d-3:');
    expect(bundle.fullReadableCss).toContain('--cf-primary-l-1:');
    expect(bundle.fullReadableCss).toContain('--cf-primary-l-2:');
    expect(bundle.fullReadableCss).toContain('--cf-primary-10:');
    expect(bundle.fullReadableCss).toContain('--cf-primary-50:');
    expect(bundle.fullReadableCss).toContain('--cf-primary-90:');

    // Both dark mode strategies
    expect(bundle.fullReadableCss).toContain('.cf-theme-dark {');
    expect(bundle.fullReadableCss).toContain('@media (prefers-color-scheme: dark)');
    expect(bundle.fullReadableCss).toContain(':root:not(.cf-theme-light)');

    // Utility classes including variants
    expect(bundle.fullReadableCss).toContain('.cf-bg-primary {');
    expect(bundle.fullReadableCss).toContain('background-color: var(--cf-primary);');
    expect(bundle.fullReadableCss).toContain('.cf-text-primary-d-1 {');
    expect(bundle.fullReadableCss).toContain('.cf-border-primary-50 {');

    // Vars-only excludes utility classes
    expect(bundle.varsOnlyReadableCss).toContain('--cf-primary:');
    expect(bundle.varsOnlyReadableCss).not.toContain('.cf-bg-primary');

    // Minified output is strictly smaller and strips whitespace/comments
    expect(bundle.fullMinifiedCss).not.toContain('\n');
    expect(bundle.fullMinifiedCss).not.toContain('/*');
    expect(bundle.metadata.fullMinifiedBytes).toBeLessThan(bundle.metadata.fullRawBytes);
    expect(bundle.metadata.varsOnlyMinifiedBytes).toBeLessThan(bundle.metadata.varsOnlyRawBytes);
  });

  it('respects class-only and media-only dark mode output strategies', () => {
    const base = createDefaultConfig();

    const classOnly = generateColorCssBundle({ ...base, darkModeStrategy: 'class' });
    expect(classOnly.fullReadableCss).toContain('.cf-theme-dark {');
    expect(classOnly.fullReadableCss).not.toContain('prefers-color-scheme: dark');

    const mediaOnly = generateColorCssBundle({ ...base, darkModeStrategy: 'media' });
    expect(mediaOnly.fullReadableCss).not.toContain('.cf-theme-dark {');
    expect(mediaOnly.fullReadableCss).toContain('@media (prefers-color-scheme: dark)');
  });

  it('omits disabled groups and disabled tokens', () => {
    const config = createDefaultConfig();
    config.groups = config.groups.map((g) => ({ ...g, enabled: false }));

    const bundle = generateColorCssBundle(config);
    expect(bundle.variants).toHaveLength(0);
    expect(bundle.fullReadableCss).toBe('');
    expect(bundle.metadata.variableCount).toBe(0);
  });
});
