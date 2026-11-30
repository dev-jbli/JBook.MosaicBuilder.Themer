/**
 * Normalizes any token or prefix string into a valid CSS identifier slug.
 * Pure TypeScript — no DOM/React dependencies.
 */
export function slugifyToken(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^--+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!cleaned) {
    return 'color';
  }

  // CSS custom properties can start with digits, but class segments are safer when prefixed if numeric-only.
  return cleaned;
}

/**
 * Normalizes an optional global variable or class prefix.
 * Preserves trailing hyphen semantics (e.g., "site" -> "site-", "site-" -> "site-", "" -> "").
 */
export function normalizePrefix(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^--+/, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');

  return cleaned ? `${cleaned}-` : '';
}

/**
 * Formats a normalized CSS custom property name, e.g. "--primary" or "--site-primary-d-1".
 */
export function buildCssVarName(variablePrefix: string, tokenSlug: string, suffix = ''): string {
  const prefix = normalizePrefix(variablePrefix);
  const slug = slugifyToken(tokenSlug);
  const cleanSuffix = suffix ? `-${suffix.replace(/^-+/, '')}` : '';
  return `--${prefix}${slug}${cleanSuffix}`;
}

/**
 * Formats a utility class selector without the leading dot, e.g. "bg-primary-d-1" or "site-bg-primary".
 */
export function buildUtilityClassName(
  classPrefix: string,
  utilityType: 'bg' | 'text' | 'border',
  classSuffix: string
): string {
  const prefix = normalizePrefix(classPrefix);
  return `${prefix}${utilityType}-${classSuffix}`;
}

/**
 * Formats a theme mode class selector without the leading dot, e.g. "theme-dark" or "site-theme-dark".
 */
export function buildThemeClassName(
  classPrefix: string,
  mode: 'dark' | 'light'
): string {
  const prefix = normalizePrefix(classPrefix);
  return `${prefix}theme-${mode}`;
}

/**
 * Builds a clean human-readable display name for MosaicBuilder's Variables sidebar.
 * e.g., ("primary", "Base") -> "Primary", ("bg-surface", "D2") -> "Bg Surface D2"
 */
export function formatMosaicDisplayName(tokenName: string, variantSuffix?: string): string {
  const base = tokenName
    .trim()
    .replace(/^--+/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

  const displayBase = base || 'Color';
  return variantSuffix ? `${displayBase} ${variantSuffix}` : displayBase;
}
