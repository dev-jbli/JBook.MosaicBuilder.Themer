import { describe, expect, it } from 'vitest';
import {
  readExistingMosaicSnapshot,
  syncGeneratedVariablesToMosaic,
  type MosaicCollectionMResource,
  type MosaicColorContext,
  type MosaicGroupMResource,
  type MosaicModeMResource,
  type MosaicVariableMResource,
} from '../features/color-generator/bridge/mosaicBridge';
import { createToken } from '../features/color-generator/defaults';
import { buildColorVariants, computeRemovedCssVarNames } from '../features/color-generator/core/cssGenerator';
import {
  collectGroupCssVarNames,
  resolveSyncDeletionPayload,
} from '../features/color-generator/core/deletionHandling';
import { getAllPossibleTokenCssVarNames } from '../features/color-generator/core/cssGenerator';
import type { ColorGeneratorConfig, PendingDeletedGroup, PendingDeletedToken } from '../features/color-generator/types';

function createMockMosaicContext(): {
  ctx: MosaicColorContext;
  modes: MosaicModeMResource[];
  groups: MosaicGroupMResource[];
  variables: MosaicVariableMResource[];
  sidebarRendered: { count: number };
} {
  const sidebarRendered = { count: 0 };
  const modes: MosaicModeMResource[] = [{ ID: 'mode-default', name: 'Default', isPublished: true }];
  const skins = [{ ID: 'skin-default', name: 'Default', isPublished: true }];

  const groups: MosaicGroupMResource[] = [];
  const variables: MosaicVariableMResource[] = [];

  const makeGroup = (id: string, name: string): MosaicGroupMResource => {
    const g: MosaicGroupMResource = {
      ID: id,
      name,
      mResourceType: 'collectionGroup',
      isPublished: true,
      isDeleted: false,
      get collectionVariables() {
        return variables.filter((v) => v.collectionGroupMResource?.ID === g.ID && !v.isDeleted);
      },
      data: {
        store: (key, val) => {
          if (key === 'name' && typeof val === 'string') {
            g.name = val;
          }
        },
        get: (key) => (key === 'name' ? g.name : undefined),
      },
      delete: () => {
        g.isDeleted = true;
        g.isPublished = false;
        for (const v of variables) {
          if (v.collectionGroupMResource?.ID === g.ID) {
            v.delete?.(true);
          }
        }
      },
      generateLastOrderingForCollectionVariable: () => `a${variables.length}`,
    };
    return g;
  };

  const makeVariable = (
    id: string,
    name: string,
    customProperty: string,
    group: MosaicGroupMResource | null,
    initialModeValues: Record<string, string>
  ): MosaicVariableMResource => {
    const modeMap = { ...initialModeValues };
    const item: MosaicVariableMResource = {
      ID: id,
      name,
      type: 'color',
      customProperty,
      isPublished: true,
      isDeleted: false,
      collectionGroupMResource: group,
      data: {
        store: (key, val) => {
          if (key === 'customProperty' && typeof val === 'string') {
            item.customProperty = val;
          }
        },
      },
      delete: () => {
        item.isDeleted = true;
        item.isPublished = false;
      },
      getFirstCSSVariableName: () => item.customProperty || `--color--${name.toLowerCase()}`,
      getValueByMode: (modeId) => modeMap[modeId] ?? modeMap[modes[0].ID] ?? '',
      setValueByMode: (modeId, value) => {
        modeMap[modeId] = value;
      },
    };
    return item;
  };

  // Seed one existing group & one existing variable matching --primary
  const brandGroup = makeGroup('grp-brand-existing', 'Brand');
  groups.push(brandGroup);
  variables.push(
    makeVariable('var-primary-existing', 'Primary', '--primary', brandGroup, {
      'mode-default': '#000000',
    })
  );

  const colorCollection: MosaicCollectionMResource = {
    ID: 'col-color',
    name: 'Color',
    mResourceType: 'collection',
    variableTypes: ['color'],
    isPublished: true,
    publishedCollectionModes: modes,
    publishedCollectionSkins: skins,
    publishedCollectionGroups: groups,
    getAllCollectionVariables: () => variables,
    generateLastOrderingForCollectionGroup: () => `a${groups.length}`,
    generateLastOrderingForCollectionVariable: () => `a${variables.length}`,
    generateLastOrderingForCollectionMode: () => `a${modes.length}`,
  };

  const groupManager = {
    createRevisionRecord: (payload: { data: Record<string, unknown> }) => payload,
    createNewMResource: (record: unknown) => {
      const rec = record as { data: { name: string } };
      const g = makeGroup(`grp-${groups.length + 1}`, rec.data.name);
      groups.push(g);
      return g;
    },
  };

  const modeManager = {
    createRevisionRecord: (payload: { data: Record<string, unknown> }) => payload,
    createNewMResource: (record: unknown) => {
      const rec = record as { data: { name: string } };
      const m: MosaicModeMResource = {
        ID: `mode-${modes.length + 1}`,
        name: rec.data.name,
        isPublished: true,
      };
      modes.push(m);
      return m;
    },
  };

  const variableManager = {
    createRevisionRecord: (payload: {
      parentID: string;
      data: Record<string, unknown>;
    }) => payload,
    createNewMResource: (record: unknown) => {
      const rec = record as {
        parentID: string;
        data: {
          name: string;
          customProperty: string;
          skinsData: Record<string, Record<string, { value: string }>>;
        };
      };
      const parentGroup = groups.find((g) => g.ID === rec.parentID) ?? null;
      const skinValues = rec.data.skinsData['skin-default'] ?? {};
      const flatModes: Record<string, string> = {};
      for (const [modeId, obj] of Object.entries(skinValues)) {
        flatModes[modeId] = obj.value;
      }
      const v = makeVariable(
        `var-${variables.length + 1}`,
        rec.data.name,
        rec.data.customProperty,
        parentGroup,
        flatModes
      );
      variables.push(v);
      return v;
    },
  };

  const collectionsManager = {
    publishedCollectionMResources: [colorCollection],
    styleVariablesSidebar: {
      Qe: colorCollection,
      renderCSSVariables: () => {
        sidebarRendered.count += 1;
      },
      refreshModeSelectValues: () => {},
    },
  };

  const documentInstance = {
    getMResourceManager: (type: string) => {
      if (type === 'collection') return collectionsManager;
      if (type === 'collectionGroup') return groupManager;
      if (type === 'collectionVariable') return variableManager;
      if (type === 'collectionMode') return modeManager;
      return null;
    },
  } as MosaicColorContext['documentInstance'];

  return {
    ctx: { collectionsManager, documentInstance, colorCollection },
    modes,
    groups,
    variables,
    sidebarRendered,
  };
}

describe('mosaicBridge', () => {
  it('reads existing Mosaic color variables and syncs generated variants (updating matching vars and adding Dark mode)', () => {
    const mock = createMockMosaicContext();

    const initialSnapshot = readExistingMosaicSnapshot(mock.ctx);
    expect(initialSnapshot.connected).toBe(true);
    expect(initialSnapshot.variables).toHaveLength(1);
    expect(initialSnapshot.variables[0].customProperty).toBe('--primary');
    expect(initialSnapshot.variables[0].value).toBe('#000000');

    const config: ColorGeneratorConfig = {
      variablePrefix: '',
      classPrefix: '',
      darkModeStrategy: 'both',
      syncDarkModeToMosaic: true,
      conflictStrategy: 'update',
      enqueueFrontendCss: false,
      groups: [
        {
          id: 'g1',
          name: 'Brand',
          enabled: true,
          tokens: [
            createToken({
              name: 'primary',
              value: '#3b82f6',
              format: 'hex',
              shades: { enabled: true, count: 2 },
              tints: { enabled: false, count: 0 },
              transparent: { enabled: true, stops: [20] },
              darkMode: { enabled: true, value: '#60a5fa' },
            }),
          ],
        },
        {
          id: 'g2',
          name: 'Status',
          enabled: true,
          tokens: [
            createToken({
              name: 'success',
              value: '#16a34a',
              format: 'hex',
              shades: { enabled: false, count: 0 },
              tints: { enabled: false, count: 0 },
              transparent: { enabled: false, stops: [] },
              darkMode: { enabled: false, value: '#16a34a' },
            }),
          ],
        },
      ],
    };

    const variants = buildColorVariants(config);
    // primary (base, d-1, d-2, 20%) + success (base) = 5 variants
    expect(variants).toHaveLength(5);

    const syncResult = syncGeneratedVariablesToMosaic(
      variants,
      { conflictStrategy: 'update', syncDarkModeToMosaic: true },
      mock.ctx
    );

    expect(syncResult.errors).toEqual([]);
    expect(syncResult.updatedVariables).toBe(1); // --primary updated in place
    expect(syncResult.createdVariables).toBe(4); // --primary-d-1, -d-2, -20, --success
    expect(syncResult.createdGroups).toBe(1); // Status created; Brand reused
    expect(syncResult.createdModes).toBe(1); // Dark mode created
    expect(mock.sidebarRendered.count).toBe(1);

    // Verify existing --primary kept its original ID and received both Light and Dark values
    const updatedPrimary = mock.variables.find((v) => v.ID === 'var-primary-existing');
    expect(updatedPrimary?.getValueByMode?.('mode-default')).toBe('#3b82f6');
    const darkMode = mock.modes.find((m) => m.name === 'Dark');
    expect(darkMode).toBeDefined();
    expect(updatedPrimary?.getValueByMode?.(darkMode!.ID)).toBe('#60a5fa');
  });

  it('skips existing variables when conflictStrategy is skip', () => {
    const mock = createMockMosaicContext();
    const config: ColorGeneratorConfig = {
      variablePrefix: '',
      classPrefix: '',
      darkModeStrategy: 'class',
      syncDarkModeToMosaic: false,
      conflictStrategy: 'skip',
      enqueueFrontendCss: false,
      groups: [
        {
          id: 'g1',
          name: 'Brand',
          enabled: true,
          tokens: [
            createToken({
              name: 'primary',
              value: '#3b82f6',
              format: 'hex',
              shades: { enabled: false, count: 0 },
              tints: { enabled: false, count: 0 },
              transparent: { enabled: false, stops: [] },
              darkMode: { enabled: false, value: '#3b82f6' },
            }),
          ],
        },
      ],
    };

    const variants = buildColorVariants(config);
    const result = syncGeneratedVariablesToMosaic(
      variants,
      { conflictStrategy: 'skip', syncDarkModeToMosaic: false },
      mock.ctx
    );

    expect(result.skippedVariables).toBe(1);
    expect(result.updatedVariables).toBe(0);
    expect(mock.variables[0].getValueByMode?.('mode-default')).toBe('#000000');
  });

  it('safely resolves Mosaic variable-to-variable reference objects without crashing', () => {
    const mock = createMockMosaicContext();
    // Simulate a Mosaic variable whose raw (resolveRef=false) value is { var: uuid }
    // while resolveRef=true resolves to a concrete color string
    mock.variables.push({
      ID: 'var-ref-1',
      name: 'Background Primary',
      type: 'color',
      customProperty: '',
      isPublished: true,
      collectionGroupMResource: mock.groups[0],
      getFirstCSSVariableName: () => '--color--background--primary',
      getValueByMode: (_modeId, resolveRef) =>
        resolveRef ? 'hsla(44, 100%, 50%, 1)' : ({ var: 'var-primary-existing' } as unknown),
    });

    const snapshot = readExistingMosaicSnapshot(mock.ctx);
    const refVar = snapshot.variables.find((v) => v.id === 'var-ref-1');
    expect(refVar).toBeDefined();
    expect(refVar?.value).toBe('hsla(44, 100%, 50%, 1)');
  });

  it('renames existing Mosaic group in place when matched via mosaicGroupId or existing variables', () => {
    const mock = createMockMosaicContext();
    // Existing group in mock is id='grp-brand-existing', name='Brand', containing '--primary'

    // Case 1: Renamed without prior mosaicGroupId (inferred from existing --primary variable)
    const configInferred: ColorGeneratorConfig = {
      variablePrefix: '',
      classPrefix: '',
      darkModeStrategy: 'class',
      syncDarkModeToMosaic: false,
      conflictStrategy: 'update',
      enqueueFrontendCss: false,
      groups: [
        {
          id: 'group-brand',
          name: 'Brand Palette',
          enabled: true,
          tokens: [
            createToken({
              name: 'primary',
              value: '#3b82f6',
              format: 'hex',
              shades: { enabled: false, count: 0 },
              tints: { enabled: false, count: 0 },
              transparent: { enabled: false, stops: [] },
              darkMode: { enabled: false, value: '#3b82f6' },
            }),
          ],
        },
      ],
    };

    const res1 = syncGeneratedVariablesToMosaic(
      buildColorVariants(configInferred),
      { conflictStrategy: 'update', syncDarkModeToMosaic: false },
      mock.ctx
    );

    expect(res1.errors).toEqual([]);
    expect(res1.createdGroups).toBe(0);
    expect(res1.renamedGroups).toBe(1);
    expect(res1.groupIdMap['group-brand']).toBe('grp-brand-existing');
    expect(mock.groups).toHaveLength(1);
    expect(mock.groups[0].name).toBe('Brand Palette');

    // Case 2: Renamed again using persisted mosaicGroupId
    const configById: ColorGeneratorConfig = {
      ...configInferred,
      groups: [{ ...configInferred.groups[0], name: 'Core Brand' }],
    };

    const res2 = syncGeneratedVariablesToMosaic(
      buildColorVariants(configById),
      {
        conflictStrategy: 'update',
        syncDarkModeToMosaic: false,
        groupMosaicIds: res1.groupIdMap,
      },
      mock.ctx
    );

    expect(res2.errors).toEqual([]);
    expect(res2.createdGroups).toBe(0);
    expect(res2.renamedGroups).toBe(1);
    expect(mock.groups).toHaveLength(1);
    expect(mock.groups[0].name).toBe('Core Brand');
  });

  it('deletes Mosaic group and all its color variables when a group is deleted in the generator', () => {
    const mock = createMockMosaicContext();
    // Existing mock has group 'Brand' ('grp-brand-existing') with '--primary'
    expect(readExistingMosaicSnapshot(mock.ctx).groups).toHaveLength(1);
    expect(readExistingMosaicSnapshot(mock.ctx).variables).toHaveLength(1);

    const res = syncGeneratedVariablesToMosaic(
      [],
      {
        conflictStrategy: 'update',
        syncDarkModeToMosaic: false,
        deletedGroups: [
          {
            mosaicGroupId: 'grp-brand-existing',
            name: 'Brand',
            cssVarNames: ['--primary'],
          },
        ],
      },
      mock.ctx
    );

    expect(res.errors).toEqual([]);
    expect(res.deletedGroups).toBe(1);
    expect(res.deletedVariables).toBe(1);

    const after = readExistingMosaicSnapshot(mock.ctx);
    expect(after.groups).toHaveLength(0);
    expect(after.variables).toHaveLength(0);
  });

  it('removes corresponding Mosaic entries when a color token is disabled or its variants are reduced', () => {
    const mock = createMockMosaicContext();

    // First sync two tokens in Brand: primary (2 shades) and secondary (2 shades + 1 alpha)
    const initialConfig: ColorGeneratorConfig = {
      variablePrefix: '',
      classPrefix: '',
      darkModeStrategy: 'class',
      syncDarkModeToMosaic: false,
      conflictStrategy: 'update',
      enqueueFrontendCss: false,
      groups: [
        {
          id: 'group-brand',
          name: 'Brand',
          enabled: true,
          tokens: [
            createToken({
              id: 't-primary',
              name: 'primary',
              enabled: true,
              value: '#3b82f6',
              format: 'hex',
              shades: { enabled: true, count: 2 },
              tints: { enabled: false, count: 0 },
              transparent: { enabled: false, stops: [] },
              darkMode: { enabled: false, value: '#3b82f6' },
            }),
            createToken({
              id: 't-secondary',
              name: 'secondary',
              enabled: true,
              value: '#8b5cf6',
              format: 'hex',
              shades: { enabled: true, count: 2 },
              tints: { enabled: false, count: 0 },
              transparent: { enabled: true, stops: [20] },
              darkMode: { enabled: false, value: '#8b5cf6' },
            }),
          ],
        },
      ],
    };

    const initialVariants = buildColorVariants(initialConfig);
    syncGeneratedVariablesToMosaic(
      initialVariants,
      { conflictStrategy: 'update', syncDarkModeToMosaic: false },
      mock.ctx
    );

    // primary (3) + secondary (4) = 7 published vars
    expect(readExistingMosaicSnapshot(mock.ctx).variables).toHaveLength(7);

    // Now disable secondary AND reduce primary shades from 2 -> 1
    const updatedConfig: ColorGeneratorConfig = {
      ...initialConfig,
      groups: [
        {
          ...initialConfig.groups[0],
          tokens: [
            { ...initialConfig.groups[0].tokens[0], shades: { enabled: true, count: 1 } },
            { ...initialConfig.groups[0].tokens[1], enabled: false },
          ],
        },
      ],
    };

    const activeVariants = buildColorVariants(updatedConfig);
    const removedCssVarNames = computeRemovedCssVarNames(updatedConfig, activeVariants);

    const res = syncGeneratedVariablesToMosaic(
      activeVariants,
      {
        conflictStrategy: 'update',
        syncDarkModeToMosaic: false,
        removedCssVarNames,
      },
      mock.ctx
    );

    expect(res.errors).toEqual([]);
    // 4 secondary vars + 1 removed primary-d-2 = 5 deleted variables
    expect(res.deletedVariables).toBe(5);

    const after = readExistingMosaicSnapshot(mock.ctx);
    const remainingNames = after.variables.map((v) => v.customProperty).sort();
    expect(remainingNames).toEqual(['--primary', '--primary-d-1']);
    expect(after.groups).toHaveLength(1);
  });

  it('retains existing Mosaic variables when a color or group is deleted and the user chooses retain (default)', () => {
    const mock = createMockMosaicContext();

    // Seed Brand (primary, secondary) and Status (success) into Mosaic
    const initialConfig: ColorGeneratorConfig = {
      variablePrefix: '',
      classPrefix: '',
      darkModeStrategy: 'class',
      syncDarkModeToMosaic: false,
      conflictStrategy: 'update',
      enqueueFrontendCss: false,
      groups: [
        {
          id: 'group-brand',
          name: 'Brand',
          enabled: true,
          tokens: [
            createToken({
              id: 't-primary',
              name: 'primary',
              value: '#3b82f6',
              format: 'hex',
              shades: { enabled: false, count: 0 },
              tints: { enabled: false, count: 0 },
              transparent: { enabled: false, stops: [] },
            }),
            createToken({
              id: 't-secondary',
              name: 'secondary',
              value: '#8b5cf6',
              format: 'hex',
              shades: { enabled: false, count: 0 },
              tints: { enabled: false, count: 0 },
              transparent: { enabled: false, stops: [] },
            }),
          ],
        },
        {
          id: 'group-status',
          name: 'Status',
          enabled: true,
          tokens: [
            createToken({
              id: 't-success',
              name: 'success',
              value: '#16a34a',
              format: 'hex',
              shades: { enabled: false, count: 0 },
              tints: { enabled: false, count: 0 },
              transparent: { enabled: false, stops: [] },
            }),
          ],
        },
      ],
    };

    const seedRes = syncGeneratedVariablesToMosaic(
      buildColorVariants(initialConfig),
      { conflictStrategy: 'update', syncDarkModeToMosaic: false },
      mock.ctx
    );
    expect(readExistingMosaicSnapshot(mock.ctx).groups).toHaveLength(2);
    expect(readExistingMosaicSnapshot(mock.ctx).variables).toHaveLength(3);

    // User deletes Status group AND deletes secondary token from Brand, keeping only primary
    const deletedGroups: PendingDeletedGroup[] = [
      {
        mosaicGroupId: seedRes.groupIdMap['group-status'],
        name: 'Status',
        cssVarNames: collectGroupCssVarNames('', initialConfig.groups[1]),
      },
    ];
    const deletedTokens: PendingDeletedToken[] = [
      {
        groupId: 'group-brand',
        groupName: 'Brand',
        tokenId: 't-secondary',
        name: 'secondary',
        cssVarNames: getAllPossibleTokenCssVarNames('', 'secondary'),
      },
    ];
    const remainingConfig: ColorGeneratorConfig = {
      ...initialConfig,
      groups: [
        {
          ...initialConfig.groups[0],
          tokens: [{ ...initialConfig.groups[0].tokens[0], value: '#1d4ed8' }],
        },
      ],
    };
    const activeVariants = buildColorVariants(remainingConfig);

    // Resolve with default ('retain')
    const retainPayload = resolveSyncDeletionPayload(
      remainingConfig,
      activeVariants,
      deletedGroups,
      deletedTokens,
      'retain'
    );
    const retainRes = syncGeneratedVariablesToMosaic(
      activeVariants,
      {
        conflictStrategy: 'update',
        syncDarkModeToMosaic: false,
        groupMosaicIds: seedRes.groupIdMap,
        deletedGroups: retainPayload.deletedGroups,
        removedCssVarNames: retainPayload.removedCssVarNames,
      },
      mock.ctx
    );

    expect(retainRes.errors).toEqual([]);
    expect(retainRes.deletedGroups).toBe(0);
    expect(retainRes.deletedVariables).toBe(0);
    expect(retainRes.updatedVariables).toBe(1);

    const afterRetain = readExistingMosaicSnapshot(mock.ctx);
    expect(afterRetain.groups.map((g) => g.name).sort()).toEqual(['Brand', 'Status']);
    expect(afterRetain.variables.map((v) => v.customProperty).sort()).toEqual([
      '--primary',
      '--secondary',
      '--success',
    ]);
    expect(afterRetain.variables.find((v) => v.customProperty === '--primary')?.value).toBe(
      '#1d4ed8'
    );

    // Now verify choosing 'delete' removes both the deleted group and deleted token variables
    const deletePayload = resolveSyncDeletionPayload(
      remainingConfig,
      activeVariants,
      deletedGroups,
      deletedTokens,
      'delete'
    );
    const deleteRes = syncGeneratedVariablesToMosaic(
      activeVariants,
      {
        conflictStrategy: 'update',
        syncDarkModeToMosaic: false,
        groupMosaicIds: seedRes.groupIdMap,
        deletedGroups: deletePayload.deletedGroups,
        removedCssVarNames: deletePayload.removedCssVarNames,
      },
      mock.ctx
    );

    expect(deleteRes.errors).toEqual([]);
    expect(deleteRes.deletedGroups).toBe(1);
    expect(deleteRes.deletedVariables).toBe(2); // --success (with Status group) + --secondary

    const afterDelete = readExistingMosaicSnapshot(mock.ctx);
    expect(afterDelete.groups.map((g) => g.name)).toEqual(['Brand']);
    expect(afterDelete.variables.map((v) => v.customProperty)).toEqual(['--primary']);
  });
});
