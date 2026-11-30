export type ColorOutputFormat = 'hsla' | 'hex' | 'rgb';

export const DARK_MODE_STRATEGY_VALUES = [
  'mosaic',
  'media',
  'data-theme',
  'data-theme-media',
  'class',
  'both',
] as const;

export type DarkModeStrategy = (typeof DARK_MODE_STRATEGY_VALUES)[number];

export function isDarkModeStrategy(value: unknown): value is DarkModeStrategy {
  return (
    typeof value === 'string' &&
    (DARK_MODE_STRATEGY_VALUES as readonly string[]).includes(value)
  );
}

export type ConflictStrategy = 'update' | 'skip';

export type DeletionHandlingChoice = 'retain' | 'delete';

export const TRANSPARENT_STOP_OPTIONS = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90] as const;
export type TransparentStop = (typeof TRANSPARENT_STOP_OPTIONS)[number];

export interface VariantStepConfig {
  enabled: boolean;
  count: number; // 1..10
}

export interface TransparentConfig {
  enabled: boolean;
  stops: TransparentStop[];
}

export interface DarkModeTokenConfig {
  enabled: boolean;
  value: string;
}

export interface UtilityClassConfig {
  bg: boolean;
  text: boolean;
  border: boolean;
  includeVariants: boolean;
}

export interface ColorToken {
  id: string;
  name: string;
  enabled: boolean;
  value: string;
  format: ColorOutputFormat;
  shades: VariantStepConfig;
  tints: VariantStepConfig;
  transparent: TransparentConfig;
  darkMode: DarkModeTokenConfig;
  utilities: UtilityClassConfig;
}

export interface ColorGroup {
  id: string;
  name: string;
  enabled: boolean;
  mosaicGroupId?: string;
  tokens: ColorToken[];
}

export interface DeletedColorRecord {
  id: string;
  deletedAt: string;
  groupId: string;
  groupName: string;
  mosaicGroupId?: string;
  originalIndex?: number;
  token: ColorToken;
}

export interface ColorGeneratorConfig {
  variablePrefix: string;
  classPrefix: string;
  darkModeStrategy: DarkModeStrategy;
  syncDarkModeToMosaic: boolean;
  conflictStrategy: ConflictStrategy;
  enqueueFrontendCss: boolean;
  groups: ColorGroup[];
  deletedColors?: DeletedColorRecord[];
}

export type VariantKind = 'base' | 'shade' | 'tint' | 'transparent';

export interface RgbaColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
  a: number; // 0..1
}

export interface HslaColor {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
  a: number; // 0..1
}

export type WcagLevel = 'AAA' | 'AA' | 'AA Large' | 'Fail';

export interface ContrastResult {
  ratio: number;
  level: WcagLevel;
  againstWhite: number;
  againstBlack: number;
  bestTextColor: '#ffffff' | '#111827';
  bestRatio: number;
  bestLevel: WcagLevel;
}

export interface GeneratedColorVariant {
  groupId: string;
  groupName: string;
  tokenId: string;
  tokenName: string;
  slug: string;
  kind: VariantKind;
  step?: number; // 1..10 for shade/tint, or 5..90 for transparent
  label: string; // e.g. "Base", "D1", "L2", "50%"
  mosaicName: string; // Human-readable Mosaic variable display name, e.g. "Primary", "Primary D1", "Primary 50%"
  cssVarName: string; // e.g. "--primary", "--primary-d-1"
  classSuffix: string; // e.g. "primary", "primary-d-1"
  lightValue: string;
  lightRgba: RgbaColor;
  darkValue: string | null;
  darkRgba: RgbaColor | null;
  utilities: {
    bg: boolean;
    text: boolean;
    border: boolean;
  };
}

export interface GeneratedCssMetadata {
  variableCount: number;
  darkVariableCount: number;
  fullRuleCount: number;
  varsOnlyRuleCount: number;
  fullRawBytes: number;
  fullMinifiedBytes: number;
  varsOnlyRawBytes: number;
  varsOnlyMinifiedBytes: number;
}

export interface GeneratedColorBundle {
  variants: GeneratedColorVariant[];
  fullReadableCss: string;
  fullMinifiedCss: string;
  varsOnlyReadableCss: string;
  varsOnlyMinifiedCss: string;
  metadata: GeneratedCssMetadata;
}

export interface ExistingMosaicVariable {
  id: string;
  name: string;
  customProperty: string;
  effectiveCssVarName: string;
  groupId: string | null;
  groupName: string | null;
  value: string;
  modeValues: Record<string, string>;
}

export interface ExistingMosaicCollectionSnapshot {
  connected: boolean;
  collectionId: string | null;
  collectionName: string | null;
  modes: Array<{ id: string; name: string }>;
  groups: Array<{ id: string; name: string }>;
  variables: ExistingMosaicVariable[];
}

export interface PendingDeletedGroup {
  mosaicGroupId?: string;
  name: string;
  cssVarNames: string[];
}

export interface PendingDeletedToken {
  groupId: string;
  groupName: string;
  tokenId: string;
  name: string;
  cssVarNames: string[];
}

export interface SyncResult {
  createdGroups: number;
  renamedGroups: number;
  deletedGroups: number;
  deletedVariables: number;
  createdModes: number;
  createdVariables: number;
  updatedVariables: number;
  skippedVariables: number;
  totalProcessed: number;
  groupIdMap: Record<string, string>;
  errors: string[];
}
