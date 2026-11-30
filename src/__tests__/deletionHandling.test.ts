import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DELETION_CHOICE,
  analyzePendingDeletions,
  buildColorVariants,
  collectGroupCssVarNames,
  doesGroupMatchExistingMosaic,
  doesTokenMatchExistingMosaic,
  getAllPossibleTokenCssVarNames,
  resolveSyncDeletionPayload,
} from '../features/color-generator/core';
import { createToken } from '../features/color-generator/defaults';
import type {
  ColorGeneratorConfig,
  ExistingMosaicCollectionSnapshot,
  PendingDeletedGroup,
  PendingDeletedToken,
} from '../features/color-generator/types';

function createSnapshot(): ExistingMosaicCollectionSnapshot {
  return {
    connected: true,
    collectionId: 'col-color',
    collectionName: 'Color',
    modes: [{ id: 'mode-default', name: 'Default' }],
    groups: [
      { id: 'grp-brand', name: 'Brand' },
      { id: 'grp-status', name: 'Status' },
    ],
    variables: [
      {
        id: 'v-1',
        name: 'Primary',
        customProperty: '--primary',
        effectiveCssVarName: '--primary',
        groupId: 'grp-brand',
        groupName: 'Brand',
        value: '#3b82f6',
        modeValues: { 'mode-default': '#3b82f6' },
      },
      {
        id: 'v-2',
        name: 'Primary D1',
        customProperty: '--primary-d-1',
        effectiveCssVarName: '--primary-d-1',
        groupId: 'grp-brand',
        groupName: 'Brand',
        value: '#2563eb',
        modeValues: { 'mode-default': '#2563eb' },
      },
      {
        id: 'v-3',
        name: 'Secondary',
        customProperty: '--secondary',
        effectiveCssVarName: '--secondary',
        groupId: 'grp-brand',
        groupName: 'Brand',
        value: '#8b5cf6',
        modeValues: { 'mode-default': '#8b5cf6' },
      },
      {
        id: 'v-4',
        name: 'Success',
        customProperty: '--success',
        effectiveCssVarName: '--success',
        groupId: 'grp-status',
        groupName: 'Status',
        value: '#16a34a',
        modeValues: { 'mode-default': '#16a34a' },
      },
    ],
  };
}

describe('deletionHandling', () => {
  it('defaults to retaining existing color variables', () => {
    expect(DEFAULT_DELETION_CHOICE).toBe('retain');
  });

  it('detects matching Mosaic groups and variables when analyzing deleted groups and tokens', () => {
    const snapshot = createSnapshot();

    const none = analyzePendingDeletions([], [], [], snapshot);
    expect(none.hasDeletions).toBe(false);
    expect(none.matchingMosaicGroupCount).toBe(0);
    expect(none.matchingMosaicVariableCount).toBe(0);

    const deletedGroups: PendingDeletedGroup[] = [
      {
        mosaicGroupId: 'grp-status',
        name: 'Status',
        cssVarNames: getAllPossibleTokenCssVarNames('', 'success'),
      },
    ];
    const deletedTokens: PendingDeletedToken[] = [
      {
        groupId: 'g-brand',
        groupName: 'Brand',
        tokenId: 't-primary',
        name: 'primary',
        cssVarNames: getAllPossibleTokenCssVarNames('', 'primary'),
      },
    ];

    const analysis = analyzePendingDeletions(deletedGroups, deletedTokens, [], snapshot);
    expect(analysis.hasDeletions).toBe(true);
    expect(analysis.matchingMosaicGroupCount).toBe(1);
    expect(analysis.affectedMosaicGroupNames).toEqual(['Status']);
    // --success (in Status group) + --primary + --primary-d-1 (deleted token) = 3 matching variables
    expect(analysis.matchingMosaicVariableCount).toBe(3);
    expect(analysis.affectedMosaicVariableNames.sort()).toEqual([
      '--primary',
      '--primary-d-1',
      '--success',
    ]);
  });

  it('excludes CSS variables that are still active in the generator from deleted token matches', () => {
    const snapshot = createSnapshot();
    const activeConfig: ColorGeneratorConfig = {
      variablePrefix: '',
      classPrefix: '',
      darkModeStrategy: 'class',
      syncDarkModeToMosaic: false,
      conflictStrategy: 'update',
      enqueueFrontendCss: false,
      groups: [
        {
          id: 'g-brand',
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
            }),
          ],
        },
      ],
    };
    const activeVariants = buildColorVariants(activeConfig);

    const deletedTokens: PendingDeletedToken[] = [
      {
        groupId: 'g-brand',
        groupName: 'Brand',
        tokenId: 'old-primary',
        name: 'primary',
        cssVarNames: getAllPossibleTokenCssVarNames('', 'primary'),
      },
    ];

    const analysis = analyzePendingDeletions([], deletedTokens, activeVariants, snapshot);
    // --primary is still active, so only --primary-d-1 matches as affected
    expect(analysis.matchingMosaicVariableCount).toBe(1);
    expect(analysis.affectedMosaicVariableNames).toEqual(['--primary-d-1']);
  });

  it('matches existing Mosaic tokens and groups accurately via helper predicates', () => {
    const snapshot = createSnapshot();
    expect(doesTokenMatchExistingMosaic(['--primary'], snapshot)).toBe(true);
    expect(doesTokenMatchExistingMosaic(['--does-not-exist'], snapshot)).toBe(false);
    expect(doesGroupMatchExistingMosaic({ name: 'Brand' }, [], snapshot)).toBe(true);
    expect(doesGroupMatchExistingMosaic({ name: 'Nonexistent' }, ['--success'], snapshot)).toBe(
      true
    );
    expect(doesGroupMatchExistingMosaic({ name: 'Fresh' }, ['--fresh'], snapshot)).toBe(false);
  });

  it('resolves sync payload to retain deleted items by default and delete them when auto-delete is chosen', () => {
    const remainingConfig: ColorGeneratorConfig = {
      variablePrefix: '',
      classPrefix: '',
      darkModeStrategy: 'class',
      syncDarkModeToMosaic: false,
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
              format: 'hex',
              shades: { enabled: true, count: 1 },
              tints: { enabled: false, count: 0 },
              transparent: { enabled: false, stops: [] },
            }),
          ],
        },
      ],
    };
    const activeVariants = buildColorVariants(remainingConfig);

    const deletedGroup: PendingDeletedGroup = {
      mosaicGroupId: 'grp-status',
      name: 'Status',
      cssVarNames: collectGroupCssVarNames('', {
        id: 'g-status',
        name: 'Status',
        enabled: true,
        tokens: [createToken({ name: 'success', value: '#16a34a' })],
      }),
    };
    const deletedToken: PendingDeletedToken = {
      groupId: 'g-brand',
      groupName: 'Brand',
      tokenId: 't-secondary',
      name: 'secondary',
      cssVarNames: getAllPossibleTokenCssVarNames('', 'secondary'),
    };

    // Default / Retain choice: no deleted groups and no deleted token/group vars
    const retainPayload = resolveSyncDeletionPayload(
      remainingConfig,
      activeVariants,
      [deletedGroup],
      [deletedToken]
    );
    expect(retainPayload.deletedGroups).toEqual([]);
    expect(retainPayload.removedCssVarNames).not.toContain('--secondary');
    expect(retainPayload.removedCssVarNames).not.toContain('--success');
    // Still computes reduced/disabled variants for remaining tokens (e.g. primary-d-2)
    expect(retainPayload.removedCssVarNames).toContain('--primary-d-2');

    // Auto-delete choice: includes deleted groups and deleted token/group vars
    const deletePayload = resolveSyncDeletionPayload(
      remainingConfig,
      activeVariants,
      [deletedGroup],
      [deletedToken],
      'delete'
    );
    expect(deletePayload.deletedGroups).toEqual([deletedGroup]);
    expect(deletePayload.removedCssVarNames).toContain('--secondary');
    expect(deletePayload.removedCssVarNames).toContain('--success');
    expect(deletePayload.removedCssVarNames).not.toContain('--primary');
    expect(deletePayload.removedCssVarNames).not.toContain('--primary-d-1');
  });
});
