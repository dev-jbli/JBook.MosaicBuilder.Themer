import type {
  ConflictStrategy,
  ExistingMosaicCollectionSnapshot,
  ExistingMosaicVariable,
  GeneratedColorVariant,
  PendingDeletedGroup,
  SyncResult,
} from '../types';

/**
 * Minimal structural interfaces matching Mosaic Pro's runtime MResource objects.
 * Kept loose enough to survive minor Mosaic point releases while remaining strictly typed.
 */
export interface MosaicModeMResource {
  ID: string;
  name: string;
  isPublished?: boolean;
  isDeleted?: boolean;
}

export interface MosaicSkinMResource {
  ID: string;
  name?: string;
  isPublished?: boolean;
}

export interface MosaicGroupMResource {
  ID: string;
  name: string;
  mResourceType: string;
  isPublished?: boolean;
  isDeleted?: boolean;
  collectionMResource?: MosaicCollectionMResource;
  collectionVariables?: MosaicVariableMResource[];
  data?: {
    store?(key: string, value: unknown, trackHistory?: boolean): void;
    get?(key: string): unknown;
  };
  delete?(trackHistory?: boolean): void;
  generateLastOrderingForCollectionVariable(): string;
}

export interface MosaicVariableMResource {
  ID: string;
  name: string;
  type?: string;
  customProperty?: string;
  isPublished?: boolean;
  isDeleted?: boolean;
  collectionMResource?: MosaicCollectionMResource;
  collectionGroupMResource?: MosaicGroupMResource | null;
  data?: {
    store?(key: string, value: unknown, trackHistory?: boolean): void;
    get?(key: string): unknown;
  };
  getFirstCSSVariableName?(): string;
  getValueByMode?(modeId: string, resolveRef?: boolean, asCssVar?: boolean): unknown;
  getUIValue?(modeId: string): unknown;
  setValueByMode?(modeId: string, value: string): void;
  delete?(trackHistory?: boolean): void;
  healDataStructure?(): void;
}

export interface MosaicCollectionMResource {
  ID: string;
  name: string;
  mResourceType: string;
  variableTypes?: string[];
  isPublished?: boolean;
  isDeleted?: boolean;
  mResourceManager?: MosaicCollectionsManager;
  documentInstance?: MosaicDocumentInstance;
  publishedCollectionModes: MosaicModeMResource[];
  publishedCollectionSkins: MosaicSkinMResource[];
  publishedCollectionGroups: MosaicGroupMResource[];
  getAllCollectionVariables(): MosaicVariableMResource[];
  generateLastOrderingForCollectionGroup(): string;
  generateLastOrderingForCollectionVariable(): string;
  generateLastOrderingForCollectionMode?(): string;
}

export interface MosaicStyleVariablesSidebar {
  Qe?: MosaicCollectionMResource | null;
  currentCollection?: MosaicCollectionMResource | null;
  renderCSSVariables?(): void;
  refreshModeSelectValues?(): void;
}

export interface MosaicCollectionsManager {
  documentInstance?: MosaicDocumentInstance;
  publishedCollectionMResources: MosaicCollectionMResource[];
  styleVariablesSidebar?: MosaicStyleVariablesSidebar;
}

export interface MosaicResourceManager<T> {
  createRevisionRecord(
    payload: {
      parentType: string;
      parentID: string;
      ordering: string;
      data: Record<string, unknown>;
    },
    isNew?: boolean
  ): unknown;
  createNewMResource(record: unknown): T;
  createNewCollectionMode?(record: unknown): T;
}

export interface MosaicDocumentInstance {
  getMResourceManager(type: 'collection'): MosaicCollectionsManager;
  getMResourceManager(type: 'collectionGroup'): MosaicResourceManager<MosaicGroupMResource>;
  getMResourceManager(type: 'collectionVariable'): MosaicResourceManager<MosaicVariableMResource>;
  getMResourceManager(type: 'collectionMode'): MosaicResourceManager<MosaicModeMResource>;
  getMResourceManager(type: string): unknown;
}

export interface MosaicColorContext {
  collectionsManager: MosaicCollectionsManager;
  documentInstance: MosaicDocumentInstance;
  colorCollection: MosaicCollectionMResource;
}

interface MosaicCssRuleLike {
  mosaicType?: string;
  adoptObject?: unknown;
  collectionMResource?: MosaicCollectionMResource;
  cssRules?: ArrayLike<MosaicCssRuleLike>;
}

interface MosaicDomElementLike extends Element {
  collectionMResource?: MosaicCollectionMResource;
  collectionGroupMResource?: MosaicGroupMResource;
  collectionVariableMResource?: MosaicVariableMResource;
}

declare global {
  interface Window {
    __JBOOK_MOSAIC_BRIDGE_CONTEXT__?: () => MosaicColorContext | null;
  }
}

function isColorCollection(col: MosaicCollectionMResource | null | undefined): col is MosaicCollectionMResource {
  if (!col || col.isDeleted) return false;
  if (Array.isArray(col.variableTypes) && col.variableTypes.includes('color')) {
    return true;
  }
  return col.name?.trim().toLowerCase() === 'color';
}

function scanRuleListForCollectionsManager(
  rules: ArrayLike<MosaicCssRuleLike> | undefined
): MosaicCollectionsManager | null {
  if (!rules) return null;

  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];
    if (!rule) continue;

    if (rule.mosaicType === 'Collections' && rule.adoptObject) {
      const candidate = rule.adoptObject as MosaicCollectionsManager;
      if (Array.isArray(candidate.publishedCollectionMResources)) {
        return candidate;
      }
    }

    if (rule.collectionMResource?.mResourceManager) {
      return rule.collectionMResource.mResourceManager;
    }

    if (rule.cssRules && rule.cssRules.length > 0) {
      const nested = scanRuleListForCollectionsManager(rule.cssRules);
      if (nested) return nested;
    }
  }

  return null;
}

function findCollectionsManagerFromDocument(doc: Document): MosaicCollectionsManager | null {
  try {
    const sheets = doc.styleSheets;
    for (let i = 0; i < sheets.length; i++) {
      const sheet = sheets[i];
      let cssRules: CSSRuleList;
      try {
        cssRules = sheet.cssRules;
      } catch {
        // Cross-origin stylesheet — safely ignore
        continue;
      }
      const found = scanRuleListForCollectionsManager(cssRules as unknown as ArrayLike<MosaicCssRuleLike>);
      if (found) return found;
    }
  } catch {
    // Ignore restricted document access
  }

  return null;
}

function findCollectionsManagerFromDom(doc: Document): MosaicCollectionsManager | null {
  const varEl = doc.querySelector('.M--collection_variable_record') as MosaicDomElementLike | null;
  if (varEl?.collectionVariableMResource?.collectionMResource?.mResourceManager) {
    return varEl.collectionVariableMResource.collectionMResource.mResourceManager;
  }

  const groupEl = doc.querySelector('.M--collection_group_record') as MosaicDomElementLike | null;
  if (groupEl?.collectionGroupMResource?.collectionMResource?.mResourceManager) {
    return groupEl.collectionGroupMResource.collectionMResource.mResourceManager;
  }

  const selectEl = doc.querySelector('.M--collection_select_item') as MosaicDomElementLike | null;
  if (selectEl?.collectionMResource?.mResourceManager) {
    return selectEl.collectionMResource.mResourceManager;
  }

  return null;
}

/**
 * Discovers the live MosaicBuilder Color collection & MResource managers in the current editor page.
 */
export function discoverMosaicColorContext(doc: Document = document): MosaicColorContext | null {
  if (typeof window !== 'undefined' && typeof window.__JBOOK_MOSAIC_BRIDGE_CONTEXT__ === 'function') {
    const injected = window.__JBOOK_MOSAIC_BRIDGE_CONTEXT__();
    if (injected) return injected;
  }

  // 1. Scan preview iframes first (Mosaic puts the "Collections" CSSMediaRule in the preview stylesheet)
  let collectionsManager: MosaicCollectionsManager | null = null;
  const iframes = doc.querySelectorAll('iframe');
  for (let i = 0; i < iframes.length; i++) {
    try {
      const iframeDoc = iframes[i].contentDocument;
      if (iframeDoc) {
        collectionsManager = findCollectionsManagerFromDocument(iframeDoc);
        if (collectionsManager) break;
      }
    } catch {
      // Cross-origin iframe
    }
  }

  // 2. Fallback: scan top-level editor document stylesheets
  if (!collectionsManager) {
    collectionsManager = findCollectionsManagerFromDocument(doc);
  }

  // 3. Fallback: inspect live DOM-attached MResource properties in the Style Variables sidebar
  if (!collectionsManager) {
    collectionsManager = findCollectionsManagerFromDom(doc);
  }

  if (!collectionsManager) {
    return null;
  }

  const activeCollection =
    collectionsManager.styleVariablesSidebar?.Qe ??
    collectionsManager.styleVariablesSidebar?.currentCollection ??
    null;

  const colorCollection = isColorCollection(activeCollection)
    ? activeCollection
    : collectionsManager.publishedCollectionMResources.find((c) => isColorCollection(c)) ?? null;

  if (!colorCollection) {
    return null;
  }

  const documentInstance = collectionsManager.documentInstance ?? colorCollection.documentInstance;
  if (!documentInstance) {
    return null;
  }

  return {
    collectionsManager,
    documentInstance,
    colorCollection,
  };
}

/**
 * Checks whether the currently active collection in Mosaic's Style Variables sidebar is a Color collection.
 */
export function isColorCollectionActive(doc: Document = document): boolean {
  const ctx = discoverMosaicColorContext(doc);
  if (ctx) {
    const active =
      ctx.collectionsManager.styleVariablesSidebar?.Qe ??
      ctx.collectionsManager.styleVariablesSidebar?.currentCollection;
    if (active) {
      return isColorCollection(active);
    }
    return true;
  }

  // Fallback heuristic when sidebar just mounted before stylesheet rules finished syncing
  const label = doc.querySelector(
    '.M--root_sidebar__collection_variables .M--collection_select_cover__label'
  );
  if (!label) return true;
  return label.textContent?.trim().toLowerCase() === 'color';
}

/**
 * Reads a clean snapshot of all existing groups, modes, and color variables from MosaicBuilder.
 */
export function readExistingMosaicSnapshot(
  ctx: MosaicColorContext | null = discoverMosaicColorContext()
): ExistingMosaicCollectionSnapshot {
  if (!ctx) {
    return {
      connected: false,
      collectionId: null,
      collectionName: null,
      modes: [],
      groups: [],
      variables: [],
    };
  }

  const { colorCollection } = ctx;
  const modes = (colorCollection.publishedCollectionModes ?? [])
    .filter((m) => m.isPublished !== false && !m.isDeleted)
    .map((m) => ({ id: m.ID, name: m.name }));

  const groups = (colorCollection.publishedCollectionGroups ?? [])
    .filter((g) => g.isPublished !== false && !g.isDeleted)
    .map((g) => ({ id: g.ID, name: g.name }));

  const firstModeId = modes[0]?.id ?? '';
  const rawVars = colorCollection.getAllCollectionVariables?.() ?? [];

  const variables: ExistingMosaicVariable[] = rawVars
    .filter((v) => v && v.isPublished !== false && !v.isDeleted)
    .map((v) => {
      const modeValues: Record<string, string> = {};
      for (const mode of modes) {
        // resolveRef=true, asCssVar=false resolves Mosaic variable-to-variable references ({ var: uuid })
        // into concrete CSS color strings instead of returning raw reference objects.
        let resolved: unknown = '';
        try {
          resolved = v.getValueByMode?.(mode.id, true, false);
        } catch {
          resolved = '';
        }
        if (typeof resolved === 'string' && resolved.trim() !== '') {
          modeValues[mode.id] = resolved.trim();
        }
      }

      const customProperty = typeof v.customProperty === 'string' ? v.customProperty.trim() : '';
      let effectiveCssVarName = customProperty;
      try {
        const firstCss =
          typeof v.getFirstCSSVariableName === 'function' ? v.getFirstCSSVariableName() : '';
        if (typeof firstCss === 'string' && firstCss.trim() !== '') {
          effectiveCssVarName = firstCss.trim();
        }
      } catch {
        // Fallback to customProperty
      }

      return {
        id: String(v.ID ?? ''),
        name: typeof v.name === 'string' && v.name.trim() ? v.name : 'Variable',
        customProperty,
        effectiveCssVarName,
        groupId: v.collectionGroupMResource?.ID ?? null,
        groupName: v.collectionGroupMResource?.name ?? null,
        value: firstModeId ? modeValues[firstModeId] ?? '' : Object.values(modeValues)[0] ?? '',
        modeValues,
      };
    });

  return {
    connected: true,
    collectionId: colorCollection.ID,
    collectionName: colorCollection.name,
    modes,
    groups,
    variables,
  };
}

export interface SyncOptions {
  conflictStrategy: ConflictStrategy;
  syncDarkModeToMosaic: boolean;
  groupMosaicIds?: Record<string, string>;
  deletedGroups?: PendingDeletedGroup[];
  removedCssVarNames?: string[];
  disabledGroups?: Array<{ mosaicGroupId?: string; name: string }>;
}

/**
 * Creates/updates/deletes MosaicBuilder CollectionGroups (including renaming and deleting groups + colors),
 * optional Dark CollectionMode, and CollectionVariables from the generated variant list.
 */
export function syncGeneratedVariablesToMosaic(
  variants: GeneratedColorVariant[],
  options: SyncOptions,
  ctx: MosaicColorContext | null = discoverMosaicColorContext()
): SyncResult {
  const result: SyncResult = {
    createdGroups: 0,
    renamedGroups: 0,
    deletedGroups: 0,
    deletedVariables: 0,
    createdModes: 0,
    createdVariables: 0,
    updatedVariables: 0,
    skippedVariables: 0,
    totalProcessed: 0,
    groupIdMap: {},
    errors: [],
  };

  if (!ctx) {
    result.errors.push(
      'Unable to connect to the live MosaicBuilder Color collection. Please make sure the Style variables panel is open in Mosaic Editor.'
    );
    return result;
  }

  const { collectionsManager, documentInstance, colorCollection } = ctx;
  const groupManager = documentInstance.getMResourceManager('collectionGroup');
  const variableManager = documentInstance.getMResourceManager('collectionVariable');
  const modeManager = documentInstance.getMResourceManager('collectionMode');

  const skins = colorCollection.publishedCollectionSkins ?? [];
  const modes = [...(colorCollection.publishedCollectionModes ?? [])];

  if (skins.length === 0 || modes.length === 0) {
    result.errors.push('Mosaic Color collection is missing a default skin or mode.');
    return result;
  }

  const lightMode = modes[0];
  const hasAnyDarkOverrides = variants.some((v) => v.darkValue !== null);
  let darkMode: MosaicModeMResource | null =
    modes.find((m) => m.name?.trim().toLowerCase() === 'dark') ?? null;

  // Optionally create a Dark mode in Mosaic when dark overrides are active
  if (options.syncDarkModeToMosaic && hasAnyDarkOverrides && !darkMode && modeManager) {
    try {
      const ordering = colorCollection.generateLastOrderingForCollectionMode
        ? colorCollection.generateLastOrderingForCollectionMode()
        : `a${modes.length}`;
      const modeRecord = modeManager.createRevisionRecord(
        {
          parentType: colorCollection.mResourceType,
          parentID: colorCollection.ID,
          ordering,
          data: { name: 'Dark', icon: '' },
        },
        true
      );
      darkMode = modeManager.createNewCollectionMode
        ? modeManager.createNewCollectionMode(modeRecord)
        : modeManager.createNewMResource(modeRecord);
      result.createdModes += 1;
    } catch (err) {
      result.errors.push(
        `Could not create Dark mode in Mosaic: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // Index existing published groups by ID and by case-insensitive name
  const groupById = new Map<string, MosaicGroupMResource>();
  const groupByName = new Map<string, MosaicGroupMResource>();
  for (const g of colorCollection.publishedCollectionGroups ?? []) {
    if (g && g.isPublished !== false && !g.isDeleted) {
      groupById.set(g.ID, g);
      groupByName.set(g.name.trim().toLowerCase(), g);
    }
  }

  // Index existing published variables by normalized CSS custom property name
  const existingVarByCssName = new Map<string, MosaicVariableMResource>();
  for (const v of colorCollection.getAllCollectionVariables?.() ?? []) {
    if (!v || v.isPublished === false || v.isDeleted) continue;
    const pinned = typeof v.customProperty === 'string' ? v.customProperty.trim().toLowerCase() : '';
    const effective =
      typeof v.getFirstCSSVariableName === 'function'
        ? String(v.getFirstCSSVariableName() ?? '').trim().toLowerCase()
        : '';
    if (pinned) existingVarByCssName.set(pinned, v);
    if (effective && !existingVarByCssName.has(effective)) {
      existingVarByCssName.set(effective, v);
    }
  }

  // Helper to remove a variable from the lookup map after deletion
  const removeVarFromLookup = (v: MosaicVariableMResource) => {
    const pinned = typeof v.customProperty === 'string' ? v.customProperty.trim().toLowerCase() : '';
    const effective =
      typeof v.getFirstCSSVariableName === 'function'
        ? String(v.getFirstCSSVariableName() ?? '').trim().toLowerCase()
        : '';
    if (pinned && existingVarByCssName.get(pinned)?.ID === v.ID) {
      existingVarByCssName.delete(pinned);
    }
    if (effective && existingVarByCssName.get(effective)?.ID === v.ID) {
      existingVarByCssName.delete(effective);
    }
  };

  // Pass 0a: Delete any Mosaic groups (and their color variables) that the user deleted in the generator
  if (Array.isArray(options.deletedGroups) && options.deletedGroups.length > 0) {
    const deletedMosaicGroupIds = new Set<string>();
    const allVarsSnapshot = (colorCollection.getAllCollectionVariables?.() ?? []).filter(
      (v) => v && v.isPublished !== false && !v.isDeleted
    );

    for (const deleted of options.deletedGroups) {
      let mosaicGroup: MosaicGroupMResource | undefined = deleted.mosaicGroupId
        ? groupById.get(deleted.mosaicGroupId)
        : undefined;

      if (!mosaicGroup && deleted.name.trim()) {
        mosaicGroup = groupByName.get(deleted.name.trim().toLowerCase());
      }

      // Fallback: infer the group from its deleted CSS variable names
      if (!mosaicGroup && deleted.cssVarNames.length > 0) {
        for (const cssName of deleted.cssVarNames) {
          const matchedVar = existingVarByCssName.get(cssName.trim().toLowerCase());
          const parentGroup = matchedVar?.collectionGroupMResource;
          if (parentGroup && parentGroup.isPublished !== false && !parentGroup.isDeleted) {
            mosaicGroup = parentGroup;
            break;
          }
        }
      }

      if (mosaicGroup && !deletedMosaicGroupIds.has(mosaicGroup.ID)) {
        try {
          const childVars = Array.isArray(mosaicGroup.collectionVariables)
            ? mosaicGroup.collectionVariables.filter((v) => v && v.isPublished !== false && !v.isDeleted)
            : allVarsSnapshot.filter((v) => v.collectionGroupMResource?.ID === mosaicGroup!.ID);

          if (typeof mosaicGroup.delete === 'function') {
            // Mosaic's CollectionGroupMResource.delete(true) deletes the group and all its child variables
            mosaicGroup.delete(true);
          } else {
            for (const childVar of childVars) {
              childVar.delete?.(true);
            }
          }

          deletedMosaicGroupIds.add(mosaicGroup.ID);
          groupById.delete(mosaicGroup.ID);
          const gKey = mosaicGroup.name.trim().toLowerCase();
          if (groupByName.get(gKey)?.ID === mosaicGroup.ID) {
            groupByName.delete(gKey);
          }
          for (const childVar of childVars) {
            removeVarFromLookup(childVar);
          }

          result.deletedGroups += 1;
          result.deletedVariables += childVars.length;
        } catch (err) {
          result.errors.push(
            `Failed deleting group "${mosaicGroup.name}": ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      } else if (deleted.cssVarNames.length > 0) {
        // If no Mosaic group matched, still remove any standalone/ungrouped matching variables
        for (const cssName of deleted.cssVarNames) {
          const matchedVar = existingVarByCssName.get(cssName.trim().toLowerCase());
          if (matchedVar && !matchedVar.isDeleted) {
            try {
              matchedVar.delete?.(true);
              removeVarFromLookup(matchedVar);
              result.deletedVariables += 1;
            } catch (err) {
              result.errors.push(
                `Failed deleting variable "${cssName}": ${
                  err instanceof Error ? err.message : String(err)
                }`
              );
            }
          }
        }
      }
    }
  }

  // Pass 0b: Delete Mosaic color variables belonging to disabled tokens, disabled groups,
  // deleted tokens, or disabled/reduced shade/tint/transparent variants
  if (Array.isArray(options.removedCssVarNames) && options.removedCssVarNames.length > 0) {
    const deletedVarIds = new Set<string>();
    for (const cssName of options.removedCssVarNames) {
      const key = cssName.trim().toLowerCase();
      if (!key) continue;
      const existingVar = existingVarByCssName.get(key);
      if (existingVar && !existingVar.isDeleted && !deletedVarIds.has(existingVar.ID)) {
        try {
          existingVar.delete?.(true);
          deletedVarIds.add(existingVar.ID);
          removeVarFromLookup(existingVar);
          result.deletedVariables += 1;
        } catch (err) {
          result.errors.push(
            `Failed removing disabled variable "${cssName}": ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }
    }
  }

  // Pass 0c: If a disabled group now has zero published variables left in Mosaic, remove the empty group
  if (Array.isArray(options.disabledGroups) && options.disabledGroups.length > 0) {
    for (const disabled of options.disabledGroups) {
      const mosaicGroup =
        (disabled.mosaicGroupId ? groupById.get(disabled.mosaicGroupId) : undefined) ??
        groupByName.get(disabled.name.trim().toLowerCase());

      if (!mosaicGroup || mosaicGroup.isDeleted) continue;

      const remainingVars = Array.isArray(mosaicGroup.collectionVariables)
        ? mosaicGroup.collectionVariables.filter((v) => v && v.isPublished !== false && !v.isDeleted)
        : (colorCollection.getAllCollectionVariables?.() ?? []).filter(
            (v) =>
              v &&
              v.isPublished !== false &&
              !v.isDeleted &&
              v.collectionGroupMResource?.ID === mosaicGroup.ID
          );

      if (remainingVars.length === 0) {
        try {
          mosaicGroup.delete?.(true);
          groupById.delete(mosaicGroup.ID);
          const gKey = mosaicGroup.name.trim().toLowerCase();
          if (groupByName.get(gKey)?.ID === mosaicGroup.ID) {
            groupByName.delete(gKey);
          }
          result.deletedGroups += 1;
        } catch (err) {
          result.errors.push(
            `Failed removing empty disabled group "${mosaicGroup.name}": ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }
    }
  }

  // Resolve and (if renamed) update existing Mosaic groups before creating/updating variables
  const generatorGroups = new Map<string, { name: string; variants: GeneratedColorVariant[] }>();
  for (const variant of variants) {
    const entry = generatorGroups.get(variant.groupId);
    if (entry) {
      entry.variants.push(variant);
    } else {
      generatorGroups.set(variant.groupId, {
        name: variant.groupName.trim() || 'Colors',
        variants: [variant],
      });
    }
  }

  const resolvedGroupByGenId = new Map<string, MosaicGroupMResource>();
  const claimedMosaicGroupIds = new Set<string>();
  const explicitlyNamedKeys = new Set<string>();
  for (const info of generatorGroups.values()) {
    explicitlyNamedKeys.add(info.name.toLowerCase());
  }

  // Pass 1: Match by explicit mosaicGroupId or exact name match
  for (const [genGroupId, info] of generatorGroups.entries()) {
    const knownMosaicId = options.groupMosaicIds?.[genGroupId];
    const byId = knownMosaicId ? groupById.get(knownMosaicId) : undefined;
    if (byId && !claimedMosaicGroupIds.has(byId.ID)) {
      resolvedGroupByGenId.set(genGroupId, byId);
      claimedMosaicGroupIds.add(byId.ID);
      continue;
    }

    const byName = groupByName.get(info.name.toLowerCase());
    if (byName && !claimedMosaicGroupIds.has(byName.ID)) {
      resolvedGroupByGenId.set(genGroupId, byName);
      claimedMosaicGroupIds.add(byName.ID);
    }
  }

  // Pass 2: For any unmatched generator group (e.g. renamed before mosaicGroupId was persisted),
  // infer its existing Mosaic group from its already-synced variables' parent group
  for (const [genGroupId, info] of generatorGroups.entries()) {
    if (resolvedGroupByGenId.has(genGroupId)) continue;

    const voteCounts = new Map<string, { group: MosaicGroupMResource; count: number }>();
    for (const v of info.variants) {
      const existingVar = existingVarByCssName.get(v.cssVarName.trim().toLowerCase());
      const parentGroup = existingVar?.collectionGroupMResource;
      if (
        parentGroup &&
        parentGroup.isPublished !== false &&
        !parentGroup.isDeleted &&
        !claimedMosaicGroupIds.has(parentGroup.ID) &&
        !explicitlyNamedKeys.has(parentGroup.name.trim().toLowerCase())
      ) {
        const prev = voteCounts.get(parentGroup.ID);
        if (prev) prev.count += 1;
        else voteCounts.set(parentGroup.ID, { group: parentGroup, count: 1 });
      }
    }

    let best: { group: MosaicGroupMResource; count: number } | null = null;
    for (const entry of voteCounts.values()) {
      if (!best || entry.count > best.count) {
        best = entry;
      }
    }

    if (best) {
      resolvedGroupByGenId.set(genGroupId, best.group);
      claimedMosaicGroupIds.add(best.group.ID);
    }
  }

  // Pass 3: Rename any matched Mosaic group whose name changed, or create missing groups
  for (const [genGroupId, info] of generatorGroups.entries()) {
    let targetGroup = resolvedGroupByGenId.get(genGroupId);

    if (targetGroup) {
      const currentName = (targetGroup.name ?? '').trim();
      if (currentName !== info.name && targetGroup.data?.store) {
        try {
          const oldKey = currentName.toLowerCase();
          targetGroup.data.store('name', info.name, true);
          if (groupByName.get(oldKey)?.ID === targetGroup.ID) {
            groupByName.delete(oldKey);
          }
          groupByName.set(info.name.toLowerCase(), targetGroup);
          result.renamedGroups += 1;
        } catch (err) {
          result.errors.push(
            `Failed renaming group "${currentName}" to "${info.name}": ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }
      result.groupIdMap[genGroupId] = targetGroup.ID;
    } else {
      try {
        const groupRecord = groupManager.createRevisionRecord(
          {
            parentType: colorCollection.mResourceType,
            parentID: colorCollection.ID,
            ordering: colorCollection.generateLastOrderingForCollectionGroup(),
            data: { name: info.name },
          },
          true
        );
        targetGroup = groupManager.createNewMResource(groupRecord);
        resolvedGroupByGenId.set(genGroupId, targetGroup);
        groupById.set(targetGroup.ID, targetGroup);
        groupByName.set(info.name.toLowerCase(), targetGroup);
        result.groupIdMap[genGroupId] = targetGroup.ID;
        result.createdGroups += 1;
      } catch (err) {
        result.errors.push(
          `Failed creating group "${info.name}": ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  }

  for (const variant of variants) {
    result.totalProcessed += 1;

    try {
      const normalizedCssVar = variant.cssVarName.trim().toLowerCase();
      const existingVar = existingVarByCssName.get(normalizedCssVar);

      if (existingVar) {
        if (options.conflictStrategy === 'skip') {
          result.skippedVariables += 1;
          continue;
        }

        // Update existing variable in place (preserves Mosaic UUID references across templates)
        existingVar.setValueByMode?.(lightMode.ID, variant.lightValue);
        if (darkMode) {
          existingVar.setValueByMode?.(darkMode.ID, variant.darkValue ?? variant.lightValue);
        }
        if (existingVar.customProperty !== variant.cssVarName) {
          existingVar.data?.store?.('customProperty', variant.cssVarName, true);
        }
        result.updatedVariables += 1;
        continue;
      }

      const targetGroup =
        resolvedGroupByGenId.get(variant.groupId) ??
        groupByName.get(variant.groupName.trim().toLowerCase());

      if (!targetGroup) {
        result.errors.push(`Target group "${variant.groupName}" could not be resolved.`);
        continue;
      }

      // Build skinsData across all skins & modes
      const skinsData: Record<string, Record<string, { value: string }>> = {};
      for (const skin of skins) {
        const modeMap: Record<string, { value: string }> = {
          [lightMode.ID]: { value: variant.lightValue },
        };
        if (darkMode) {
          modeMap[darkMode.ID] = { value: variant.darkValue ?? variant.lightValue };
        }
        // Keep any additional user-created modes initialized with the light value
        for (const extraMode of modes) {
          if (!modeMap[extraMode.ID]) {
            modeMap[extraMode.ID] = { value: variant.lightValue };
          }
        }
        skinsData[skin.ID] = modeMap;
      }

      const varRecord = variableManager.createRevisionRecord(
        {
          parentType: targetGroup.mResourceType,
          parentID: targetGroup.ID,
          ordering: targetGroup.generateLastOrderingForCollectionVariable(),
          data: {
            name: variant.mosaicName,
            type: 'color',
            customProperty: variant.cssVarName,
            skinsData,
          },
        },
        true
      );
      const createdVar = variableManager.createNewMResource(varRecord);
      existingVarByCssName.set(normalizedCssVar, createdVar);
      result.createdVariables += 1;
    } catch (err) {
      result.errors.push(
        `Failed syncing ${variant.cssVarName}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // Trigger Mosaic's live UI & CSS variable refresh
  try {
    collectionsManager.styleVariablesSidebar?.refreshModeSelectValues?.();
    collectionsManager.styleVariablesSidebar?.renderCSSVariables?.();
  } catch {
    // Non-fatal UI refresh error
  }

  return result;
}
