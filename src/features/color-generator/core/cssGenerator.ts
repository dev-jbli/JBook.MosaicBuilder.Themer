import {
  TRANSPARENT_STOP_OPTIONS,
  type ColorGeneratorConfig,
  type GeneratedColorBundle,
  type GeneratedColorVariant,
  type TransparentStop,
} from '../types';
import {
  formatColor,
  generateShades,
  generateTints,
  parseColor,
  withAlphaPercent,
} from './colorMath';
import {
  buildCssVarName,
  buildThemeClassName,
  buildUtilityClassName,
  formatMosaicDisplayName,
  slugifyToken,
} from './slugify';

const FALLBACK_RGBA = { r: 59, g: 130, b: 246, a: 1 };

/**
 * Expands all enabled groups and tokens in the configuration into concrete color variants.
 */
export function buildColorVariants(config: ColorGeneratorConfig): GeneratedColorVariant[] {
  const variants: GeneratedColorVariant[] = [];

  for (const group of config.groups) {
    if (!group.enabled) continue;

    for (const token of group.tokens) {
      if (!token.enabled) continue;

      const slug = slugifyToken(token.name);
      const baseLightRgba = parseColor(token.value) ?? FALLBACK_RGBA;
      const darkEnabled = token.darkMode.enabled;
      const baseDarkRgba = darkEnabled ? parseColor(token.darkMode.value) ?? baseLightRgba : null;

      const baseUtilities = {
        bg: token.utilities.bg,
        text: token.utilities.text,
        border: token.utilities.border,
      };
      const variantUtilities = token.utilities.includeVariants
        ? baseUtilities
        : { bg: false, text: false, border: false };

      // 1. Base color
      variants.push({
        groupId: group.id,
        groupName: group.name,
        tokenId: token.id,
        tokenName: token.name,
        slug,
        kind: 'base',
        label: 'Base',
        mosaicName: formatMosaicDisplayName(token.name),
        cssVarName: buildCssVarName(config.variablePrefix, slug),
        classSuffix: slug,
        lightValue: formatColor(baseLightRgba, token.format),
        lightRgba: baseLightRgba,
        darkValue: baseDarkRgba ? formatColor(baseDarkRgba, token.format) : null,
        darkRgba: baseDarkRgba,
        utilities: baseUtilities,
      });

      // 2. Shades (Darker): -d-1 .. -d-N
      if (token.shades.enabled && token.shades.count > 0) {
        const lightShades = generateShades(baseLightRgba, token.shades.count);
        const darkShades = baseDarkRgba ? generateShades(baseDarkRgba, token.shades.count) : null;

        lightShades.forEach((shadeRgba, index) => {
          const step = index + 1;
          const suffix = `d-${step}`;
          const darkShadeRgba = darkShades ? darkShades[index] : null;
          variants.push({
            groupId: group.id,
            groupName: group.name,
            tokenId: token.id,
            tokenName: token.name,
            slug,
            kind: 'shade',
            step,
            label: `D${step}`,
            mosaicName: formatMosaicDisplayName(token.name, `D${step}`),
            cssVarName: buildCssVarName(config.variablePrefix, slug, suffix),
            classSuffix: `${slug}-${suffix}`,
            lightValue: formatColor(shadeRgba, token.format),
            lightRgba: shadeRgba,
            darkValue: darkShadeRgba ? formatColor(darkShadeRgba, token.format) : null,
            darkRgba: darkShadeRgba,
            utilities: variantUtilities,
          });
        });
      }

      // 3. Tints (Lighter): -l-1 .. -l-N
      if (token.tints.enabled && token.tints.count > 0) {
        const lightTints = generateTints(baseLightRgba, token.tints.count);
        const darkTints = baseDarkRgba ? generateTints(baseDarkRgba, token.tints.count) : null;

        lightTints.forEach((tintRgba, index) => {
          const step = index + 1;
          const suffix = `l-${step}`;
          const darkTintRgba = darkTints ? darkTints[index] : null;
          variants.push({
            groupId: group.id,
            groupName: group.name,
            tokenId: token.id,
            tokenName: token.name,
            slug,
            kind: 'tint',
            step,
            label: `L${step}`,
            mosaicName: formatMosaicDisplayName(token.name, `L${step}`),
            cssVarName: buildCssVarName(config.variablePrefix, slug, suffix),
            classSuffix: `${slug}-${suffix}`,
            lightValue: formatColor(tintRgba, token.format),
            lightRgba: tintRgba,
            darkValue: darkTintRgba ? formatColor(darkTintRgba, token.format) : null,
            darkRgba: darkTintRgba,
            utilities: variantUtilities,
          });
        });
      }

      // 4. Transparent stops: -5 .. -90
      if (token.transparent.enabled && token.transparent.stops.length > 0) {
        const sortedStops = [...new Set<TransparentStop>(token.transparent.stops)].sort((a, b) => a - b);

        for (const stop of sortedStops) {
          const lightAlpha = withAlphaPercent(baseLightRgba, stop);
          const darkAlpha = baseDarkRgba ? withAlphaPercent(baseDarkRgba, stop) : null;
          const suffix = String(stop);

          variants.push({
            groupId: group.id,
            groupName: group.name,
            tokenId: token.id,
            tokenName: token.name,
            slug,
            kind: 'transparent',
            step: stop,
            label: `${stop}%`,
            mosaicName: formatMosaicDisplayName(token.name, `${stop}%`),
            cssVarName: buildCssVarName(config.variablePrefix, slug, suffix),
            classSuffix: `${slug}-${suffix}`,
            lightValue: formatColor(lightAlpha, token.format),
            lightRgba: lightAlpha,
            darkValue: darkAlpha ? formatColor(darkAlpha, token.format) : null,
            darkRgba: darkAlpha,
            utilities: variantUtilities,
          });
        }
      }
    }
  }

  return variants;
}

/**
 * Returns every possible CSS custom property name a color token can emit
 * (base, shades d-1..10, tints l-1..10, and transparent stops 5..90).
 */
export function getAllPossibleTokenCssVarNames(
  variablePrefix: string,
  tokenName: string
): string[] {
  const slug = slugifyToken(tokenName);
  const names: string[] = [buildCssVarName(variablePrefix, slug)];

  for (let i = 1; i <= 10; i++) {
    names.push(buildCssVarName(variablePrefix, slug, `d-${i}`));
    names.push(buildCssVarName(variablePrefix, slug, `l-${i}`));
  }

  for (const stop of TRANSPARENT_STOP_OPTIONS) {
    names.push(buildCssVarName(variablePrefix, slug, String(stop)));
  }

  return names;
}

/**
 * Computes CSS variable names that are currently disabled, reduced (fewer shades/tints/alpha stops),
 * or deleted, excluding any variable name still emitted by an active token.
 */
export function computeRemovedCssVarNames(
  config: ColorGeneratorConfig,
  activeVariants: GeneratedColorVariant[],
  extraRemovedCssVars: string[] = []
): string[] {
  const activeSet = new Set<string>();
  for (const v of activeVariants) {
    activeSet.add(v.cssVarName.trim().toLowerCase());
  }

  const candidateSet = new Set<string>();

  for (const group of config.groups) {
    for (const token of group.tokens) {
      for (const name of getAllPossibleTokenCssVarNames(config.variablePrefix, token.name)) {
        const key = name.trim().toLowerCase();
        if (!activeSet.has(key)) {
          candidateSet.add(name);
        }
      }
    }
  }

  for (const extra of extraRemovedCssVars) {
    const key = extra.trim().toLowerCase();
    if (key && !activeSet.has(key)) {
      candidateSet.add(extra);
    }
  }

  return Array.from(candidateSet);
}

/**
 * Minifies a generated CSS string cleanly without altering string values.
 */
export function minifyCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

function getUtf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return unescape(encodeURIComponent(str)).length;
}

interface UtilityRule {
  selector: string;
  property: 'background-color' | 'color' | 'border-color';
  cssVarName: string;
}

function buildUtilityRules(config: ColorGeneratorConfig, variants: GeneratedColorVariant[]): UtilityRule[] {
  const rules: UtilityRule[] = [];

  for (const variant of variants) {
    if (variant.utilities.bg) {
      rules.push({
        selector: `.${buildUtilityClassName(config.classPrefix, 'bg', variant.classSuffix)}`,
        property: 'background-color',
        cssVarName: variant.cssVarName,
      });
    }
    if (variant.utilities.text) {
      rules.push({
        selector: `.${buildUtilityClassName(config.classPrefix, 'text', variant.classSuffix)}`,
        property: 'color',
        cssVarName: variant.cssVarName,
      });
    }
    if (variant.utilities.border) {
      rules.push({
        selector: `.${buildUtilityClassName(config.classPrefix, 'border', variant.classSuffix)}`,
        property: 'border-color',
        cssVarName: variant.cssVarName,
      });
    }
  }

  return rules;
}

/**
 * Generates readable & minified stylesheets (both Full CSS and Vars Only) and live metadata.
 */
export function generateColorCssBundle(config: ColorGeneratorConfig): GeneratedColorBundle {
  const variants = buildColorVariants(config);
  const darkVariants = variants.filter((v) => v.darkValue !== null);
  const utilityRules = buildUtilityRules(config, variants);

  const varBlocks: string[] = [];
  let varsOnlyRuleCount = 0;

  // 1. :root Light Variables
  if (variants.length > 0) {
    const lines = variants.map((v) => `  ${v.cssVarName}: ${v.lightValue};`);
    varBlocks.push(`:root {\n${lines.join('\n')}\n}`);
    varsOnlyRuleCount += 1;
  }

  // 2. Dark Mode Overrides
  const emitDarkModeCss = darkVariants.length > 0 && config.darkModeStrategy !== 'mosaic';
  if (emitDarkModeCss) {
    const darkLines = darkVariants.map((v) => `  ${v.cssVarName}: ${v.darkValue};`);
    const indented = darkVariants.map((v) => `    ${v.cssVarName}: ${v.darkValue};`);
    const darkThemeSelector = `.${buildThemeClassName(config.classPrefix, 'dark')}`;
    const lightThemeSelector = `.${buildThemeClassName(config.classPrefix, 'light')}`;

    switch (config.darkModeStrategy) {
      case 'class':
        varBlocks.push(`${darkThemeSelector} {\n${darkLines.join('\n')}\n}`);
        varsOnlyRuleCount += 1;
        break;
      case 'media':
        varBlocks.push(
          `@media (prefers-color-scheme: dark) {\n  :root {\n${indented.join('\n')}\n  }\n}`
        );
        varsOnlyRuleCount += 1;
        break;
      case 'both':
        varBlocks.push(`${darkThemeSelector} {\n${darkLines.join('\n')}\n}`);
        varBlocks.push(
          `@media (prefers-color-scheme: dark) {\n  :root:not(${lightThemeSelector}) {\n${indented.join('\n')}\n  }\n}`
        );
        varsOnlyRuleCount += 2;
        break;
      case 'data-theme':
        varBlocks.push(`[data-theme="dark"] {\n${darkLines.join('\n')}\n}`);
        varsOnlyRuleCount += 1;
        break;
      case 'data-theme-media':
        varBlocks.push(`[data-theme="dark"] {\n${darkLines.join('\n')}\n}`);
        varBlocks.push(
          `@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n${indented.join('\n')}\n  }\n}`
        );
        varsOnlyRuleCount += 2;
        break;
    }
  }

  const varsOnlyReadableCss = varBlocks.join('\n\n');
  const varsOnlyMinifiedCss = minifyCss(varsOnlyReadableCss);

  // 3. Utility Classes
  const fullBlocks = [...varBlocks];
  if (utilityRules.length > 0) {
    const utilityLines = utilityRules.map(
      (rule) => `${rule.selector} {\n  ${rule.property}: var(${rule.cssVarName});\n}`
    );
    fullBlocks.push(`/* Utility Classes */\n${utilityLines.join('\n')}`);
  }

  const fullReadableCss = fullBlocks.join('\n\n');
  const fullMinifiedCss = minifyCss(fullReadableCss);

  return {
    variants,
    fullReadableCss,
    fullMinifiedCss,
    varsOnlyReadableCss,
    varsOnlyMinifiedCss,
    metadata: {
      variableCount: variants.length,
      darkVariableCount: emitDarkModeCss ? darkVariants.length : 0,
      fullRuleCount: varsOnlyRuleCount + utilityRules.length,
      varsOnlyRuleCount,
      fullRawBytes: getUtf8ByteLength(fullReadableCss),
      fullMinifiedBytes: getUtf8ByteLength(fullMinifiedCss),
      varsOnlyRawBytes: getUtf8ByteLength(varsOnlyReadableCss),
      varsOnlyMinifiedBytes: getUtf8ByteLength(varsOnlyMinifiedCss),
    },
  };
}
