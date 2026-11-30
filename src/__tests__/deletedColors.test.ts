import { describe, expect, it } from 'vitest';
import {
  MAX_DELETED_COLORS_HISTORY,
  collectGroupCssVarNames,
  getAllPossibleTokenCssVarNames,
  reconcilePendingDeletionsOnRestore,
  recordDeletedColor,
  recordDeletedGroupColors,
  removeDeletedColorRecord,
  restoreAllDeletedColorsToConfig,
  restoreDeletedColorToConfig,
  sanitizeDeletedColorRecords,
} from '../features/color-generator/core';
import { createDefaultConfig, createToken } from '../features/color-generator/defaults';
import type {
  ColorGeneratorConfig,
  ColorGroup,
  PendingDeletedGroup,
  PendingDeletedToken,
} from '../features/color-generator/types';

function createBaseConfig(): ColorGeneratorConfig {
  return {
    ...createDefaultConfig(),
    groups: [
      {
        id: 'grp-brand',
        name: 'Brand',
        enabled: true,
        mosaicGroupId: 'mosaic-brand',
        tokens: [
          createToken({
            id: 'tok-primary',
            name: 'primary',
            value: '#3b82f6',
            format: 'hsla',
            shades: { enabled: true, count: 5 },
            tints: { enabled: true, count: 4 },
            transparent: { enabled: true, stops: [10, 50, 90] },
            darkMode: { enabled: true, value: '#60a5fa' },
            utilities: { bg: true, text: true, border: false, includeVariants: true },
          }),
          createToken({
            id: 'tok-secondary',
            name: 'secondary',
            value: '#8b5cf6',
            format: 'hex',
            shades: { enabled: false, count: 0 },
            tints: { enabled: true, count: 2 },
            transparent: { enabled: false, stops: [] },
            darkMode: { enabled: false, value: '#8b5cf6' },
          }),
        ],
      },
      {
        id: 'grp-status',
        name: 'Status',
        enabled: true,
        mosaicGroupId: 'mosaic-status',
        tokens: [
          createToken({ id: 'tok-success', name: 'success', value: '#16a34a' }),
          createToken({ id: 'tok-danger', name: 'danger', value: '#dc2626' }),
        ],
      },
    ],
    deletedColors: [],
  };
}

describe('deletedColors', () => {
  it('records and restores a deleted color with full settings back to its original position', () => {
    const base = createBaseConfig();
    const brandGroup = base.groups[0];
    const primary = brandGroup.tokens[0];

    const deletedColors = recordDeletedColor(base.deletedColors, brandGroup, primary, 0);
    expect(deletedColors).toHaveLength(1);
    expect(deletedColors[0].token).toEqual(primary);
    expect(deletedColors[0].token).not.toBe(primary); // deep cloned

    const configAfterDelete: ColorGeneratorConfig = {
      ...base,
      groups: [
        { ...brandGroup, tokens: [brandGroup.tokens[1]] },
        base.groups[1],
      ],
      deletedColors,
    };

    const restored = restoreDeletedColorToConfig(configAfterDelete, deletedColors[0].id);
    expect(restored).not.toBeNull();
    expect(restored!.createdGroup).toBe(false);
    expect(restored!.restoredGroupId).toBe('grp-brand');
    expect(restored!.restoredTokenId).toBe('tok-primary');

    const restoredBrand = restored!.config.groups[0];
    expect(restoredBrand.tokens.map((t) => t.name)).toEqual(['primary', 'secondary']);
    expect(restoredBrand.tokens[0]).toEqual(primary);
    expect(restored!.config.deletedColors).toEqual([]);
  });

  it('recreates the original group when restoring a color whose group was deleted', () => {
    const base = createBaseConfig();
    const statusGroup = base.groups[1];

    const deletedColors = recordDeletedGroupColors(base.deletedColors, statusGroup);
    expect(deletedColors).toHaveLength(2);

    const configAfterDelete: ColorGeneratorConfig = {
      ...base,
      groups: [base.groups[0]],
      deletedColors,
    };

    // Restore just 'success'
    const successRec = deletedColors.find((r) => r.token.name === 'success')!;
    const restored = restoreDeletedColorToConfig(configAfterDelete, successRec.id);
    expect(restored).not.toBeNull();
    expect(restored!.createdGroup).toBe(true);
    expect(restored!.restoredGroupId).toBe('grp-status');
    expect(restored!.restoredGroupName).toBe('Status');

    const recreated = restored!.config.groups.find((g) => g.id === 'grp-status');
    expect(recreated).toBeDefined();
    expect(recreated!.mosaicGroupId).toBe('mosaic-status');
    expect(recreated!.tokens.map((t) => t.name)).toEqual(['success']);
    expect(restored!.config.deletedColors).toHaveLength(1);
    expect(restored!.config.deletedColors![0].token.name).toBe('danger');
  });

  it('restores into renamed group by groupId and assigns a new token id if id collides', () => {
    const base = createBaseConfig();
    const brandGroup = base.groups[0];
    const primary = brandGroup.tokens[0];

    const deletedColors = recordDeletedColor(base.deletedColors, brandGroup, primary, 0);

    // Rename Brand -> Core Brand and keep an existing token with the same id to test collision safety
    const modifiedConfig: ColorGeneratorConfig = {
      ...base,
      groups: [
        {
          ...brandGroup,
          name: 'Core Brand',
          tokens: [createToken({ id: 'tok-primary', name: 'existing-primary', value: '#000000' })],
        },
        base.groups[1],
      ],
      deletedColors,
    };

    const restored = restoreDeletedColorToConfig(modifiedConfig, deletedColors[0].id);
    expect(restored).not.toBeNull();
    expect(restored!.restoredGroupId).toBe('grp-brand');
    expect(restored!.restoredGroupName).toBe('Core Brand');
    expect(restored!.restoredTokenId).not.toBe('tok-primary');
    expect(restored!.config.groups[0].tokens).toHaveLength(2);
    expect(restored!.config.groups[0].tokens[0].name).toBe('primary');
  });

  it('restores all deleted colors preserving original group order', () => {
    const base = createBaseConfig();
    const statusGroup = base.groups[1];
    const deletedColors = recordDeletedGroupColors(base.deletedColors, statusGroup);

    const configAfterDelete: ColorGeneratorConfig = {
      ...base,
      groups: [base.groups[0]],
      deletedColors,
    };

    const restoredAll = restoreAllDeletedColorsToConfig(configAfterDelete);
    expect(restoredAll.restoredCount).toBe(2);
    expect(restoredAll.config.deletedColors).toEqual([]);

    const recreatedStatus = restoredAll.config.groups.find((g) => g.id === 'grp-status');
    expect(recreatedStatus).toBeDefined();
    expect(recreatedStatus!.tokens.map((t) => t.name)).toEqual(['success', 'danger']);
  });

  it('reconciles pending deleted tokens and splits pending deleted group when one token is restored', () => {
    const base = createBaseConfig();
    const statusGroup = base.groups[1];
    const deletedColors = recordDeletedGroupColors(base.deletedColors, statusGroup);

    const pendingGroups: PendingDeletedGroup[] = [
      {
        mosaicGroupId: statusGroup.mosaicGroupId,
        name: statusGroup.name,
        cssVarNames: collectGroupCssVarNames('', statusGroup),
      },
    ];
    const pendingTokens: PendingDeletedToken[] = [
      {
        groupId: 'grp-brand',
        groupName: 'Brand',
        tokenId: 'tok-primary',
        name: 'primary',
        cssVarNames: getAllPossibleTokenCssVarNames('', 'primary'),
      },
    ];

    // Restore 'success' from deleted Status group
    const successRec = deletedColors.find((r) => r.token.name === 'success')!;
    const remainingAfterSuccess = deletedColors.filter((r) => r.id !== successRec.id);

    const reconciled1 = reconcilePendingDeletionsOnRestore({
      variablePrefix: '',
      restoredRecords: [successRec],
      remainingDeletedColors: remainingAfterSuccess,
      pendingDeletedGroups: pendingGroups,
      pendingDeletedTokens: pendingTokens,
    });

    // Status group is no longer pending group deletion, but 'danger' is preserved as a pending deleted token
    expect(reconciled1.pendingDeletedGroups).toEqual([]);
    expect(reconciled1.pendingDeletedTokens.map((t) => t.name).sort()).toEqual([
      'danger',
      'primary',
    ]);

    // Now restore 'danger' as well
    const dangerRec = remainingAfterSuccess[0];
    const reconciled2 = reconcilePendingDeletionsOnRestore({
      variablePrefix: '',
      restoredRecords: [dangerRec],
      remainingDeletedColors: [],
      pendingDeletedGroups: reconciled1.pendingDeletedGroups,
      pendingDeletedTokens: reconciled1.pendingDeletedTokens,
    });

    expect(reconciled2.pendingDeletedGroups).toEqual([]);
    expect(reconciled2.pendingDeletedTokens.map((t) => t.name)).toEqual(['primary']);
  });

  it('caps deleted history length and supports permanent removal', () => {
    const group: ColorGroup = {
      id: 'g1',
      name: 'Brand',
      enabled: true,
      tokens: [],
    };
    let history = recordDeletedColor([], group, createToken({ name: 'c-0', value: '#111111' }), 0);
    for (let i = 1; i <= MAX_DELETED_COLORS_HISTORY + 10; i++) {
      history = recordDeletedColor(
        history,
        group,
        createToken({ name: `c-${i}`, value: '#222222' }),
        i
      );
    }

    expect(history).toHaveLength(MAX_DELETED_COLORS_HISTORY);
    expect(history[0].token.name).toBe(`c-${MAX_DELETED_COLORS_HISTORY + 10}`);

    const firstId = history[0].id;
    const afterRemove = removeDeletedColorRecord(history, firstId);
    expect(afterRemove).toHaveLength(MAX_DELETED_COLORS_HISTORY - 1);
    expect(afterRemove.some((r) => r.id === firstId)).toBe(false);
  });

  it('sanitizes persisted deleted color records safely', () => {
    const validRaw = [
      null,
      { id: 'bad-no-token' },
      { id: 'bad-empty-name', token: { name: '', value: '#fff' } },
      {
        id: 'del-1',
        deletedAt: '2026-11-30T00:00:00.000Z',
        groupId: 'grp-brand',
        groupName: 'Brand',
        originalIndex: 2,
        token: {
          id: 'tok-1',
          name: 'accent',
          value: '#ec4899',
          enabled: true,
          format: 'hex',
          shades: { enabled: true, count: 14 }, // clamped to 10
          tints: { enabled: false, count: -2 }, // clamped to 0
          transparent: { enabled: true, stops: [10, 999, 50] }, // filters invalid stop 999
          darkMode: { enabled: true, value: '#f472b6' },
          utilities: { bg: true, text: false, border: true, includeVariants: false },
        },
      },
    ];

    const sanitized = sanitizeDeletedColorRecords(validRaw);
    expect(sanitized).toHaveLength(1);
    expect(sanitized[0].id).toBe('del-1');
    expect(sanitized[0].originalIndex).toBe(2);
    expect(sanitized[0].token.shades.count).toBe(10);
    expect(sanitized[0].token.tints.count).toBe(0);
    expect(sanitized[0].token.transparent.stops).toEqual([10, 50]);
    expect(sanitized[0].token.darkMode).toEqual({ enabled: true, value: '#f472b6' });
  });
});
