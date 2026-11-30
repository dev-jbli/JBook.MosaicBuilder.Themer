import { describe, expect, it } from 'vitest';
import { createDefaultConfig, createToken } from '../features/color-generator/defaults';
import { generateColorCssBundle } from '../features/color-generator/core/cssGenerator';
import type { ColorGeneratorConfig } from '../features/color-generator/types';

describe('cssGenerator', () => {
  it('generates valid :root, shades (-d-*), tints (-l-*), alpha stops (-5..90), dark mode, utility classes, and minified CSS', () => {
    const config: ColorGeneratorConfig = {
      variablePrefix: 'site',
      classPrefix: 'site',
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
    expect(bundle.fullReadableCss).toContain('--site-primary: hsla(');
    expect(bundle.fullReadableCss).toContain('--site-primary-d-1:');
    expect(bundle.fullReadableCss).toContain('--site-primary-d-3:');
    expect(bundle.fullReadableCss).toContain('--site-primary-l-1:');
    expect(bundle.fullReadableCss).toContain('--site-primary-l-2:');
    expect(bundle.fullReadableCss).toContain('--site-primary-10:');
    expect(bundle.fullReadableCss).toContain('--site-primary-50:');
    expect(bundle.fullReadableCss).toContain('--site-primary-90:');

    // Both dark mode strategies (respecting classPrefix)
    expect(bundle.fullReadableCss).toContain('.site-theme-dark {');
    expect(bundle.fullReadableCss).toContain('@media (prefers-color-scheme: dark)');
    expect(bundle.fullReadableCss).toContain(':root:not(.site-theme-light)');
    expect(bundle.fullReadableCss).not.toContain('.cf-');

    // Utility classes including variants
    expect(bundle.fullReadableCss).toContain('.site-bg-primary {');
    expect(bundle.fullReadableCss).toContain('background-color: var(--site-primary);');
    expect(bundle.fullReadableCss).toContain('.site-text-primary-d-1 {');
    expect(bundle.fullReadableCss).toContain('.site-border-primary-50 {');

    // Vars-only excludes utility classes
    expect(bundle.varsOnlyReadableCss).toContain('--site-primary:');
    expect(bundle.varsOnlyReadableCss).not.toContain('.site-bg-primary');

    // Minified output is strictly smaller and strips whitespace/comments
    expect(bundle.fullMinifiedCss).not.toContain('\n');
    expect(bundle.fullMinifiedCss).not.toContain('/*');
    expect(bundle.metadata.fullMinifiedBytes).toBeLessThan(bundle.metadata.fullRawBytes);
    expect(bundle.metadata.varsOnlyMinifiedBytes).toBeLessThan(bundle.metadata.varsOnlyRawBytes);
  });

  it('supports all Dark Mode CSS strategies cleanly (mosaic, media, data-theme, data-theme-media, class, both)', () => {
    const base = createDefaultConfig();
    expect(base.darkModeStrategy).toBe('mosaic');

    const mosaicOnly = generateColorCssBundle({ ...base, darkModeStrategy: 'mosaic' });
    expect(mosaicOnly.fullReadableCss).toContain(':root {');
    expect(mosaicOnly.fullReadableCss).not.toContain('.theme-dark');
    expect(mosaicOnly.fullReadableCss).not.toContain('data-theme');
    expect(mosaicOnly.fullReadableCss).not.toContain('prefers-color-scheme: dark');
    expect(mosaicOnly.metadata.darkVariableCount).toBe(0);
    expect(mosaicOnly.metadata.varsOnlyRuleCount).toBe(1);

    const mediaOnly = generateColorCssBundle({ ...base, darkModeStrategy: 'media' });
    expect(mediaOnly.fullReadableCss).not.toContain('.theme-dark {');
    expect(mediaOnly.fullReadableCss).toContain('@media (prefers-color-scheme: dark) {\n  :root {');
    expect(mediaOnly.fullReadableCss).not.toContain('.theme-light');
    expect(mediaOnly.fullReadableCss).not.toContain('.cf-');
    expect(mediaOnly.metadata.darkVariableCount).toBeGreaterThan(0);

    const dataThemeOnly = generateColorCssBundle({ ...base, darkModeStrategy: 'data-theme' });
    expect(dataThemeOnly.fullReadableCss).toContain('[data-theme="dark"] {');
    expect(dataThemeOnly.fullReadableCss).not.toContain('prefers-color-scheme: dark');
    expect(dataThemeOnly.metadata.varsOnlyRuleCount).toBe(2);

    const dataThemeMedia = generateColorCssBundle({ ...base, darkModeStrategy: 'data-theme-media' });
    expect(dataThemeMedia.fullReadableCss).toContain('[data-theme="dark"] {');
    expect(dataThemeMedia.fullReadableCss).toContain('@media (prefers-color-scheme: dark)');
    expect(dataThemeMedia.fullReadableCss).toContain(':root:not([data-theme="light"])');
    expect(dataThemeMedia.metadata.varsOnlyRuleCount).toBe(3);

    const classOnly = generateColorCssBundle({ ...base, darkModeStrategy: 'class' });
    expect(classOnly.fullReadableCss).toContain('.theme-dark {');
    expect(classOnly.fullReadableCss).not.toContain('prefers-color-scheme: dark');
    expect(classOnly.fullReadableCss).not.toContain('.cf-');
    expect(classOnly.metadata.varsOnlyRuleCount).toBe(2);

    const classAndMedia = generateColorCssBundle({ ...base, darkModeStrategy: 'both' });
    expect(classAndMedia.fullReadableCss).toContain('.theme-dark {');
    expect(classAndMedia.fullReadableCss).toContain(':root:not(.theme-light)');
    expect(classAndMedia.metadata.varsOnlyRuleCount).toBe(3);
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
