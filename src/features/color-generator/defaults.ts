import type {
  ColorGeneratorConfig,
  ColorGroup,
  ColorToken,
  TransparentStop,
} from './types';

let idCounter = 0;

export function createId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function createToken(overrides: Partial<ColorToken> & { name: string; value: string }): ColorToken {
  return {
    id: overrides.id ?? createId('tok'),
    name: overrides.name,
    enabled: overrides.enabled ?? true,
    value: overrides.value,
    format: overrides.format ?? 'hsla',
    shades: overrides.shades ?? { enabled: true, count: 6 },
    tints: overrides.tints ?? { enabled: true, count: 6 },
    transparent: overrides.transparent ?? {
      enabled: true,
      stops: [10, 20, 40, 60, 80] as TransparentStop[],
    },
    darkMode: overrides.darkMode ?? { enabled: false, value: overrides.value },
    utilities: overrides.utilities ?? {
      bg: true,
      text: true,
      border: true,
      includeVariants: false,
    },
  };
}

export function createStarterGroups(): ColorGroup[] {
  return [
    {
      id: 'group-brand',
      name: 'Brand',
      enabled: true,
      tokens: [
        createToken({
          id: 'tok-primary',
          name: 'primary',
          value: '#3b82f6',
          format: 'hsla',
          shades: { enabled: true, count: 6 },
          tints: { enabled: true, count: 6 },
          transparent: { enabled: true, stops: [10, 20, 40, 60, 80] },
          darkMode: { enabled: true, value: '#60a5fa' },
          utilities: { bg: true, text: true, border: true, includeVariants: false },
        }),
        createToken({
          id: 'tok-secondary',
          name: 'secondary',
          value: '#8b5cf6',
          format: 'hsla',
          shades: { enabled: true, count: 4 },
          tints: { enabled: true, count: 4 },
          transparent: { enabled: true, stops: [10, 20, 50, 80] },
          darkMode: { enabled: true, value: '#a78bfa' },
          utilities: { bg: true, text: true, border: true, includeVariants: false },
        }),
        createToken({
          id: 'tok-tertiary',
          name: 'tertiary',
          value: '#06b6d4',
          format: 'hsla',
          shades: { enabled: true, count: 4 },
          tints: { enabled: true, count: 4 },
          transparent: { enabled: false, stops: [10, 30, 60] },
          darkMode: { enabled: false, value: '#22d3ee' },
          utilities: { bg: true, text: true, border: false, includeVariants: false },
        }),
      ],
    },
    {
      id: 'group-surface-text',
      name: 'Surface & Text',
      enabled: true,
      tokens: [
        createToken({
          id: 'tok-bg-body',
          name: 'bg-body',
          value: '#ffffff',
          format: 'hex',
          shades: { enabled: true, count: 3 },
          tints: { enabled: false, count: 3 },
          transparent: { enabled: false, stops: [50, 80, 90] },
          darkMode: { enabled: true, value: '#0f172a' },
          utilities: { bg: true, text: false, border: false, includeVariants: false },
        }),
        createToken({
          id: 'tok-bg-surface',
          name: 'bg-surface',
          value: '#f8fafc',
          format: 'hex',
          shades: { enabled: true, count: 4 },
          tints: { enabled: false, count: 3 },
          transparent: { enabled: false, stops: [50, 80] },
          darkMode: { enabled: true, value: '#1e293b' },
          utilities: { bg: true, text: false, border: true, includeVariants: false },
        }),
        createToken({
          id: 'tok-text-body',
          name: 'text-body',
          value: '#1e293b',
          format: 'hex',
          shades: { enabled: false, count: 3 },
          tints: { enabled: true, count: 4 },
          transparent: { enabled: true, stops: [20, 40, 60, 80] },
          darkMode: { enabled: true, value: '#e2e8f0' },
          utilities: { bg: false, text: true, border: false, includeVariants: false },
        }),
      ],
    },
    {
      id: 'group-status',
      name: 'Status',
      enabled: true,
      tokens: [
        createToken({
          id: 'tok-success',
          name: 'success',
          value: '#16a34a',
          format: 'hsla',
          shades: { enabled: true, count: 3 },
          tints: { enabled: true, count: 3 },
          transparent: { enabled: true, stops: [10, 20, 40] },
          darkMode: { enabled: true, value: '#22c55e' },
          utilities: { bg: true, text: true, border: true, includeVariants: false },
        }),
        createToken({
          id: 'tok-warning',
          name: 'warning',
          value: '#d97706',
          format: 'hsla',
          shades: { enabled: true, count: 3 },
          tints: { enabled: true, count: 3 },
          transparent: { enabled: true, stops: [10, 20, 40] },
          darkMode: { enabled: true, value: '#f59e0b' },
          utilities: { bg: true, text: true, border: true, includeVariants: false },
        }),
        createToken({
          id: 'tok-danger',
          name: 'danger',
          value: '#dc2626',
          format: 'hsla',
          shades: { enabled: true, count: 3 },
          tints: { enabled: true, count: 3 },
          transparent: { enabled: true, stops: [10, 20, 40] },
          darkMode: { enabled: true, value: '#ef4444' },
          utilities: { bg: true, text: true, border: true, includeVariants: false },
        }),
      ],
    },
  ];
}

export function createDefaultConfig(): ColorGeneratorConfig {
  return {
    variablePrefix: '',
    classPrefix: '',
    darkModeStrategy: 'mosaic',
    syncDarkModeToMosaic: true,
    conflictStrategy: 'update',
    enqueueFrontendCss: false,
    groups: createStarterGroups(),
    deletedColors: [],
  };
}
