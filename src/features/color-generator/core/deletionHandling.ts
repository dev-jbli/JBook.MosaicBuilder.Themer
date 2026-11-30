import type {
  ColorGeneratorConfig,
  ColorGroup,
  DeletionHandlingChoice,
  ExistingMosaicCollectionSnapshot,
  ExistingMosaicVariable,
  GeneratedColorVariant,
  PendingDeletedGroup,
  PendingDeletedToken,
} from '../types';
import { computeRemovedCssVarNames, getAllPossibleTokenCssVarNames } from './cssGenerator';

export const DEFAULT_DELETION_CHOICE: DeletionHandlingChoice = 'retain';

export interface PendingDeletionAnalysis {
  hasDeletions: boolean;
  deletedGroups: PendingDeletedGroup[];
  deletedTokens: PendingDeletedToken[];
  matchingMosaicGroupCount: number;
  matchingMosaicVariableCount: number;
  affectedMosaicGroupNames: string[];
  affectedMosaicVariableNames: string[];
}

export interface ResolvedSyncDeletionPayload {
  deletedGroups: PendingDeletedGroup[];
  removedCssVarNames: string[];
}

function normalizeCssVar(name: string | null | undefined): string {
  return typeof name === 'string' ? name.trim().toLowerCase() : '';
}

function indexSnapshotVariablesByCssName(
  snapshot: ExistingMosaicCollectionSnapshot
): Map<string, ExistingMosaicVariable> {
  const map = new Map<string, ExistingMosaicVariable>();
  for (const v of snapshot.variables) {
    const pinned = normalizeCssVar(v.customProperty);
    const effective = normalizeCssVar(v.effectiveCssVarName);
    if (pinned) map.set(pinned, v);
    if (effective && !map.has(effective)) {
      map.set(effective, v);
    }
  }
  return map;
}

/**
 * Collects all possible CSS custom property names for every token in a group,
 * optionally merged with additional CSS variable names (e.g. tokens already deleted from that group).
 */
export function collectGroupCssVarNames(
  variablePrefix: string,
  group: ColorGroup,
  extraCssVarNames: string[] = []
): string[] {
  const unique = new Set<string>();
  for (const token of group.tokens) {
    for (const cssName of getAllPossibleTokenCssVarNames(variablePrefix, token.name)) {
      unique.add(cssName);
    }
  }
  for (const extra of extraCssVarNames) {
    if (extra.trim()) {
      unique.add(extra);
    }
  }
  return Array.from(unique);
}

/**
 * Checks whether any candidate CSS variable name matches an existing Mosaic Builder variable.
 */
export function doesTokenMatchExistingMosaic(
  cssVarNames: string[],
  snapshot: ExistingMosaicCollectionSnapshot
): boolean {
  if (!snapshot.connected || cssVarNames.length === 0) return false;
  const varByCss = indexSnapshotVariablesByCssName(snapshot);
  return cssVarNames.some((name) => varByCss.has(normalizeCssVar(name)));
}

/**
 * Checks whether a group (by ID, name, or its tokens' CSS variable names) matches an existing Mosaic group or variable.
 */
export function doesGroupMatchExistingMosaic(
  group: { mosaicGroupId?: string; name: string },
  cssVarNames: string[],
  snapshot: ExistingMosaicCollectionSnapshot
): boolean {
  if (!snapshot.connected) return false;

  if (group.mosaicGroupId && snapshot.groups.some((g) => g.id === group.mosaicGroupId)) {
    return true;
  }

  const normalizedName = group.name.trim().toLowerCase();
  if (normalizedName && snapshot.groups.some((g) => g.name.trim().toLowerCase() === normalizedName)) {
    return true;
  }

  return doesTokenMatchExistingMosaic(cssVarNames, snapshot);
}

/**
 * Analyzes pending group/color deletions and calculates which existing Mosaic Builder
 * groups and color variables would be affected if auto-deleted.
 */
export function analyzePendingDeletions(
  pendingDeletedGroups: PendingDeletedGroup[],
  pendingDeletedTokens: PendingDeletedToken[],
  activeVariants: GeneratedColorVariant[],
  snapshot: ExistingMosaicCollectionSnapshot
): PendingDeletionAnalysis {
  const hasDeletions = pendingDeletedGroups.length > 0 || pendingDeletedTokens.length > 0;

  if (!hasDeletions) {
    return {
      hasDeletions: false,
      deletedGroups: [],
      deletedTokens: [],
      matchingMosaicGroupCount: 0,
      matchingMosaicVariableCount: 0,
      affectedMosaicGroupNames: [],
      affectedMosaicVariableNames: [],
    };
  }

  const activeCssSet = new Set<string>();
  for (const v of activeVariants) {
    activeCssSet.add(normalizeCssVar(v.cssVarName));
  }

  const groupById = new Map(snapshot.groups.map((g) => [g.id, g]));
  const groupByName = new Map(snapshot.groups.map((g) => [g.name.trim().toLowerCase(), g]));
  const varByCss = indexSnapshotVariablesByCssName(snapshot);

  const matchedGroups = new Map<string, string>();
  const matchedVars = new Map<string, string>();

  for (const deletedGroup of pendingDeletedGroups) {
    let matchedGroup = deletedGroup.mosaicGroupId
      ? groupById.get(deletedGroup.mosaicGroupId)
      : undefined;

    if (!matchedGroup && deletedGroup.name.trim()) {
      matchedGroup = groupByName.get(deletedGroup.name.trim().toLowerCase());
    }

    if (!matchedGroup) {
      for (const cssName of deletedGroup.cssVarNames) {
        const key = normalizeCssVar(cssName);
        if (!key || activeCssSet.has(key)) continue;
        const matchedVar = varByCss.get(key);
        if (matchedVar?.groupId && groupById.has(matchedVar.groupId)) {
          matchedGroup = groupById.get(matchedVar.groupId);
          break;
        }
      }
    }

    if (matchedGroup) {
      matchedGroups.set(matchedGroup.id, matchedGroup.name);
      for (const v of snapshot.variables) {
        if (v.groupId === matchedGroup.id) {
          matchedVars.set(v.id, v.customProperty || v.effectiveCssVarName || v.name);
        }
      }
    }

    // Also count any ungrouped or separately matched variables belonging to this deleted group
    for (const cssName of deletedGroup.cssVarNames) {
      const key = normalizeCssVar(cssName);
      if (!key || activeCssSet.has(key)) continue;
      const matchedVar = varByCss.get(key);
      if (matchedVar) {
        matchedVars.set(
          matchedVar.id,
          matchedVar.customProperty || matchedVar.effectiveCssVarName || matchedVar.name
        );
      }
    }
  }

  for (const deletedToken of pendingDeletedTokens) {
    for (const cssName of deletedToken.cssVarNames) {
      const key = normalizeCssVar(cssName);
      if (!key || activeCssSet.has(key)) continue;
      const matchedVar = varByCss.get(key);
      if (matchedVar) {
        matchedVars.set(
          matchedVar.id,
          matchedVar.customProperty || matchedVar.effectiveCssVarName || matchedVar.name
        );
      }
    }
  }

  return {
    hasDeletions: true,
    deletedGroups: pendingDeletedGroups,
    deletedTokens: pendingDeletedTokens,
    matchingMosaicGroupCount: matchedGroups.size,
    matchingMosaicVariableCount: matchedVars.size,
    affectedMosaicGroupNames: Array.from(matchedGroups.values()),
    affectedMosaicVariableNames: Array.from(matchedVars.values()),
  };
}

/**
 * Resolves the deletion payload passed to Mosaic sync based on the user's choice.
 * Defaults to retaining existing color variables in Mosaic Builder.
 */
export function resolveSyncDeletionPayload(
  config: ColorGeneratorConfig,
  activeVariants: GeneratedColorVariant[],
  pendingDeletedGroups: PendingDeletedGroup[],
  pendingDeletedTokens: PendingDeletedToken[],
  choice: DeletionHandlingChoice = DEFAULT_DELETION_CHOICE
): ResolvedSyncDeletionPayload {
  if (choice === 'retain') {
    return {
      deletedGroups: [],
      removedCssVarNames: computeRemovedCssVarNames(config, activeVariants),
    };
  }

  const extraDeletedCssVars: string[] = [];
  for (const token of pendingDeletedTokens) {
    extraDeletedCssVars.push(...token.cssVarNames);
  }
  for (const group of pendingDeletedGroups) {
    extraDeletedCssVars.push(...group.cssVarNames);
  }

  return {
    deletedGroups: pendingDeletedGroups,
    removedCssVarNames: computeRemovedCssVarNames(config, activeVariants, extraDeletedCssVars),
  };
}
