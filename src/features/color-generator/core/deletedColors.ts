import type {
  ColorGeneratorConfig,
  ColorGroup,
  ColorOutputFormat,
  ColorToken,
  DeletedColorRecord,
  PendingDeletedGroup,
  PendingDeletedToken,
  TransparentStop,
} from '../types';
import { TRANSPARENT_STOP_OPTIONS } from '../types';
import { createId, createToken } from '../defaults';
import { getAllPossibleTokenCssVarNames } from './cssGenerator';

export const MAX_DELETED_COLORS_HISTORY = 50;

const VALID_FORMATS = new Set<ColorOutputFormat>(['hsla', 'hex', 'rgb']);
const VALID_TRANSPARENT_STOPS = new Set<number>(TRANSPARENT_STOP_OPTIONS);

export interface RestoreDeletedColorResult {
  config: ColorGeneratorConfig;
  restoredGroupId: string;
  restoredGroupName: string;
  restoredTokenId: string;
  restoredRecord: DeletedColorRecord;
  createdGroup: boolean;
}

export interface RestoreAllDeletedColorsResult {
  config: ColorGeneratorConfig;
  restoredCount: number;
  restoredRecords: DeletedColorRecord[];
  lastRestoredGroupId: string | null;
  lastRestoredTokenId: string | null;
}

export function cloneColorToken(token: ColorToken): ColorToken {
  return {
    ...token,
    shades: { ...token.shades },
    tints: { ...token.tints },
    transparent: {
      enabled: token.transparent.enabled,
      stops: [...token.transparent.stops],
    },
    darkMode: { ...token.darkMode },
    utilities: { ...token.utilities },
  };
}

export function createDeletedColorRecord(
  group: ColorGroup,
  token: ColorToken,
  originalIndex?: number,
  deletedAt: string = new Date().toISOString()
): DeletedColorRecord {
  return {
    id: createId('del'),
    deletedAt,
    groupId: group.id,
    groupName: group.name,
    ...(group.mosaicGroupId ? { mosaicGroupId: group.mosaicGroupId } : {}),
    ...(typeof originalIndex === 'number' && originalIndex >= 0 ? { originalIndex } : {}),
    token: cloneColorToken(token),
  };
}

/**
 * Prepends a single deleted color token to history (most recently deleted first)
 * and caps the list to MAX_DELETED_COLORS_HISTORY.
 */
export function recordDeletedColor(
  existing: DeletedColorRecord[] | undefined,
  group: ColorGroup,
  token: ColorToken,
  originalIndex?: number,
  deletedAt?: string
): DeletedColorRecord[] {
  const entry = createDeletedColorRecord(group, token, originalIndex, deletedAt);
  return [entry, ...(existing ?? [])].slice(0, MAX_DELETED_COLORS_HISTORY);
}

/**
 * Records all color tokens from a deleted group into deleted color history,
 * preserving each token's original index so restoring keeps order intact.
 */
export function recordDeletedGroupColors(
  existing: DeletedColorRecord[] | undefined,
  group: ColorGroup,
  deletedAt: string = new Date().toISOString()
): DeletedColorRecord[] {
  if (!group.tokens || group.tokens.length === 0) {
    return existing ? [...existing] : [];
  }

  const newEntries = group.tokens.map((token, index) =>
    createDeletedColorRecord(group, token, index, deletedAt)
  );
  // Keep reverse-index order at front so oldest-to-newest restoration inserts 0, 1, 2...
  return [...newEntries.reverse(), ...(existing ?? [])].slice(0, MAX_DELETED_COLORS_HISTORY);
}

/**
 * Permanently removes a single record from deleted color history.
 */
export function removeDeletedColorRecord(
  existing: DeletedColorRecord[] | undefined,
  recordId: string
): DeletedColorRecord[] {
  return (existing ?? []).filter((rec) => rec.id !== recordId);
}

/**
 * Restores a single deleted color record back into its original group (or recreates
 * the group if it no longer exists) and removes the record from deletedColors history.
 */
export function restoreDeletedColorToConfig(
  config: ColorGeneratorConfig,
  recordId: string
): RestoreDeletedColorResult | null {
  const deletedList = config.deletedColors ?? [];
  const record = deletedList.find((r) => r.id === recordId);
  if (!record) return null;

  const existingTokenIds = new Set(
    config.groups.flatMap((g) => g.tokens.map((t) => t.id))
  );
  const restoredToken = cloneColorToken(record.token);
  if (existingTokenIds.has(restoredToken.id)) {
    restoredToken.id = createId('tok');
  }

  const normalizedGroupName = record.groupName.trim().toLowerCase();
  const targetGroup =
    config.groups.find((g) => g.id === record.groupId) ??
    (normalizedGroupName
      ? config.groups.find((g) => g.name.trim().toLowerCase() === normalizedGroupName)
      : undefined);

  let nextGroups: ColorGroup[];
  let restoredGroupId: string;
  let restoredGroupName: string;
  let createdGroup = false;

  if (targetGroup) {
    restoredGroupId = targetGroup.id;
    restoredGroupName = targetGroup.name;

    nextGroups = config.groups.map((g) => {
      if (g.id !== targetGroup.id) return g;
      const nextTokens = [...g.tokens];
      if (
        typeof record.originalIndex === 'number' &&
        record.originalIndex >= 0 &&
        record.originalIndex <= nextTokens.length
      ) {
        nextTokens.splice(record.originalIndex, 0, restoredToken);
      } else {
        nextTokens.push(restoredToken);
      }
      return { ...g, tokens: nextTokens };
    });
  } else {
    createdGroup = true;
    const existingGroupIds = new Set(config.groups.map((g) => g.id));
    restoredGroupId =
      record.groupId && !existingGroupIds.has(record.groupId)
        ? record.groupId
        : createId('grp');
    restoredGroupName = record.groupName.trim() || 'Restored';

    const recreatedGroup: ColorGroup = {
      id: restoredGroupId,
      name: restoredGroupName,
      enabled: true,
      ...(record.mosaicGroupId ? { mosaicGroupId: record.mosaicGroupId } : {}),
      tokens: [restoredToken],
    };

    nextGroups = [...config.groups, recreatedGroup];
  }

  const nextDeletedColors = deletedList.filter((r) => r.id !== recordId);

  return {
    config: {
      ...config,
      groups: nextGroups,
      deletedColors: nextDeletedColors,
    },
    restoredGroupId,
    restoredGroupName,
    restoredTokenId: restoredToken.id,
    restoredRecord: record,
    createdGroup,
  };
}

/**
 * Restores all deleted colors in history (oldest to newest so original positions align).
 */
export function restoreAllDeletedColorsToConfig(
  config: ColorGeneratorConfig
): RestoreAllDeletedColorsResult {
  const deletedList = config.deletedColors ?? [];
  if (deletedList.length === 0) {
    return {
      config,
      restoredCount: 0,
      restoredRecords: [],
      lastRestoredGroupId: null,
      lastRestoredTokenId: null,
    };
  }

  let currentConfig = config;
  const restoredRecords: DeletedColorRecord[] = [];
  let lastRestoredGroupId: string | null = null;
  let lastRestoredTokenId: string | null = null;

  // Restore oldest first so originalIndex insertions land in natural order
  const orderedIds = [...deletedList].reverse().map((r) => r.id);
  for (const id of orderedIds) {
    const res = restoreDeletedColorToConfig(currentConfig, id);
    if (res) {
      currentConfig = res.config;
      restoredRecords.push(res.restoredRecord);
      lastRestoredGroupId = res.restoredGroupId;
      lastRestoredTokenId = res.restoredTokenId;
    }
  }

  return {
    config: currentConfig,
    restoredCount: restoredRecords.length,
    restoredRecords,
    lastRestoredGroupId,
    lastRestoredTokenId,
  };
}

function normalizeText(value: string | undefined): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * Reconciles unapplied session pending deletions when one or more deleted colors
 * are restored, ensuring restored colors/groups are not mistakenly deleted on Apply.
 */
export function reconcilePendingDeletionsOnRestore(params: {
  variablePrefix: string;
  restoredRecords: DeletedColorRecord[];
  remainingDeletedColors: DeletedColorRecord[];
  pendingDeletedGroups: PendingDeletedGroup[];
  pendingDeletedTokens: PendingDeletedToken[];
}): {
  pendingDeletedGroups: PendingDeletedGroup[];
  pendingDeletedTokens: PendingDeletedToken[];
} {
  const {
    variablePrefix,
    restoredRecords,
    remainingDeletedColors,
    pendingDeletedGroups,
    pendingDeletedTokens,
  } = params;

  if (restoredRecords.length === 0) {
    return { pendingDeletedGroups, pendingDeletedTokens };
  }

  const restoredTokenIds = new Set(restoredRecords.map((r) => r.token.id));
  const restoredTokenKeys = new Set(
    restoredRecords.map((r) => `${r.groupId}::${normalizeText(r.token.name)}`)
  );

  const nextPendingTokens = pendingDeletedTokens.filter((pt) => {
    if (restoredTokenIds.has(pt.tokenId)) return false;
    if (restoredTokenKeys.has(`${pt.groupId}::${normalizeText(pt.name)}`)) return false;
    return true;
  });

  const existingPendingTokenIds = new Set(nextPendingTokens.map((pt) => pt.tokenId));
  const nextPendingGroups: PendingDeletedGroup[] = [];

  for (const pg of pendingDeletedGroups) {
    const pgNameNorm = normalizeText(pg.name);
    const pgCssSet = new Set(pg.cssVarNames.map((n) => normalizeText(n)));

    const groupMatchesRestored = restoredRecords.some((rec) => {
      if (pg.mosaicGroupId && rec.mosaicGroupId && pg.mosaicGroupId === rec.mosaicGroupId) {
        return true;
      }
      if (pgNameNorm && pgNameNorm === normalizeText(rec.groupName)) {
        return true;
      }
      const recVars = getAllPossibleTokenCssVarNames(variablePrefix, rec.token.name);
      return recVars.some((cssVar) => pgCssSet.has(normalizeText(cssVar)));
    });

    if (!groupMatchesRestored) {
      nextPendingGroups.push(pg);
      continue;
    }

    // Group was brought back; preserve any OTHER still-deleted tokens from this group as pendingDeletedTokens
    for (const remaining of remainingDeletedColors) {
      const sameGroup =
        (pg.mosaicGroupId &&
          remaining.mosaicGroupId &&
          pg.mosaicGroupId === remaining.mosaicGroupId) ||
        (pgNameNorm !== '' && pgNameNorm === normalizeText(remaining.groupName));

      if (!sameGroup || existingPendingTokenIds.has(remaining.token.id)) {
        continue;
      }

      const candidates = getAllPossibleTokenCssVarNames(variablePrefix, remaining.token.name);
      const wasInDeletedGroup = candidates.some((cssVar) => pgCssSet.has(normalizeText(cssVar)));
      if (wasInDeletedGroup) {
        existingPendingTokenIds.add(remaining.token.id);
        nextPendingTokens.push({
          groupId: remaining.groupId,
          groupName: remaining.groupName,
          tokenId: remaining.token.id,
          name: remaining.token.name,
          cssVarNames: candidates,
        });
      }
    }
  }

  return {
    pendingDeletedGroups: nextPendingGroups,
    pendingDeletedTokens: nextPendingTokens,
  };
}

/**
 * Validates and normalizes persisted deleted color records loaded from WordPress or localStorage.
 */
export function sanitizeDeletedColorRecords(raw: unknown): DeletedColorRecord[] {
  if (!Array.isArray(raw)) return [];

  const result: DeletedColorRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<DeletedColorRecord>;
    if (!rec.token || typeof rec.token !== 'object') continue;

    const rawTok = rec.token as Partial<ColorToken>;
    const name = typeof rawTok.name === 'string' ? rawTok.name.trim() : '';
    const value = typeof rawTok.value === 'string' ? rawTok.value.trim() : '';
    if (!name || !value) continue;

    const format: ColorOutputFormat =
      typeof rawTok.format === 'string' && VALID_FORMATS.has(rawTok.format as ColorOutputFormat)
        ? (rawTok.format as ColorOutputFormat)
        : 'hsla';

    const rawStops = Array.isArray(rawTok.transparent?.stops)
      ? rawTok.transparent.stops.filter(
          (s): s is TransparentStop => typeof s === 'number' && VALID_TRANSPARENT_STOPS.has(s)
        )
      : undefined;

    const normalizedToken = createToken({
      id: typeof rawTok.id === 'string' && rawTok.id.trim() ? rawTok.id : createId('tok'),
      name,
      value,
      enabled: typeof rawTok.enabled === 'boolean' ? rawTok.enabled : true,
      format,
      shades:
        rawTok.shades && typeof rawTok.shades === 'object'
          ? {
              enabled: Boolean(rawTok.shades.enabled),
              count:
                typeof rawTok.shades.count === 'number' && Number.isFinite(rawTok.shades.count)
                  ? Math.max(0, Math.min(10, Math.round(rawTok.shades.count)))
                  : 6,
            }
          : undefined,
      tints:
        rawTok.tints && typeof rawTok.tints === 'object'
          ? {
              enabled: Boolean(rawTok.tints.enabled),
              count:
                typeof rawTok.tints.count === 'number' && Number.isFinite(rawTok.tints.count)
                  ? Math.max(0, Math.min(10, Math.round(rawTok.tints.count)))
                  : 6,
            }
          : undefined,
      transparent:
        rawTok.transparent && typeof rawTok.transparent === 'object'
          ? {
              enabled: Boolean(rawTok.transparent.enabled),
              stops: rawStops ?? [],
            }
          : undefined,
      darkMode:
        rawTok.darkMode && typeof rawTok.darkMode === 'object'
          ? {
              enabled: Boolean(rawTok.darkMode.enabled),
              value:
                typeof rawTok.darkMode.value === 'string' && rawTok.darkMode.value.trim()
                  ? rawTok.darkMode.value
                  : value,
            }
          : undefined,
      utilities:
        rawTok.utilities && typeof rawTok.utilities === 'object'
          ? {
              bg: Boolean(rawTok.utilities.bg),
              text: Boolean(rawTok.utilities.text),
              border: Boolean(rawTok.utilities.border),
              includeVariants: Boolean(rawTok.utilities.includeVariants),
            }
          : undefined,
    });

    result.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id : createId('del'),
      deletedAt:
        typeof rec.deletedAt === 'string' && rec.deletedAt.trim()
          ? rec.deletedAt
          : new Date().toISOString(),
      groupId: typeof rec.groupId === 'string' ? rec.groupId : '',
      groupName:
        typeof rec.groupName === 'string' && rec.groupName.trim() ? rec.groupName : 'Restored',
      ...(typeof rec.mosaicGroupId === 'string' && rec.mosaicGroupId.trim()
        ? { mosaicGroupId: rec.mosaicGroupId }
        : {}),
      ...(typeof rec.originalIndex === 'number' &&
      Number.isFinite(rec.originalIndex) &&
      rec.originalIndex >= 0
        ? { originalIndex: Math.floor(rec.originalIndex) }
        : {}),
      token: normalizedToken,
    });

    if (result.length >= MAX_DELETED_COLORS_HISTORY) {
      break;
    }
  }

  return result;
}
