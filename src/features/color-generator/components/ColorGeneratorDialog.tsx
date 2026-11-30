import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ColorGeneratorConfig,
  ColorToken,
  ConflictStrategy,
  DarkModeStrategy,
  DeletionHandlingChoice,
  ExistingMosaicCollectionSnapshot,
  ExistingMosaicVariable,
  PendingDeletedGroup,
  PendingDeletedToken,
  SyncResult,
} from '../types';
import { createDefaultConfig, createId, createToken } from '../defaults';
import {
  DEFAULT_DELETION_CHOICE,
  analyzePendingDeletions,
  buildThemeClassName,
  collectGroupCssVarNames,
  computeRemovedCssVarNames,
  doesGroupMatchExistingMosaic,
  doesTokenMatchExistingMosaic,
  generateColorCssBundle,
  getAllPossibleTokenCssVarNames,
  reconcilePendingDeletionsOnRestore,
  recordDeletedColor,
  recordDeletedGroupColors,
  removeDeletedColorRecord,
  resolveSyncDeletionPayload,
  restoreAllDeletedColorsToConfig,
  restoreDeletedColorToConfig,
  slugifyToken,
} from '../core';
import {
  readExistingMosaicSnapshot,
  syncGeneratedVariablesToMosaic,
} from '../bridge/mosaicBridge';
import { loadInitialColorConfig, persistColorConfig } from '../bridge/wpStorage';
import { DeletedColorsPanel } from './DeletedColorsPanel';
import { DeletionConfirmDialog } from './DeletionConfirmDialog';
import { ExistingVariablesPanel } from './ExistingVariablesPanel';
import { GroupSidebar } from './GroupSidebar';
import { TokenConfigEditor } from './TokenConfigEditor';
import { SwatchPreviewCard } from './SwatchPreviewCard';
import { GeneratedCssCard } from './GeneratedCssCard';

interface ColorGeneratorDialogProps {
  open: boolean;
  onClose: () => void;
}

const SHOW_GENERATED_CSS_CARD = false;
const DIALOG_SIZE_STORAGE_KEY = 'jbook_mosaicbuilder_themer_dialog_size_v1';
const MIN_DIALOG_WIDTH = 640;
const MIN_DIALOG_HEIGHT = 420;

type ResizeDirection = 'left' | 'right' | 'bottom' | 'bottom-left' | 'bottom-right';

interface DialogSize {
  width: number;
  height: number;
}

function loadSavedDialogSize(): DialogSize | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DIALOG_SIZE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DialogSize>;
    if (
      typeof parsed.width === 'number' &&
      typeof parsed.height === 'number' &&
      Number.isFinite(parsed.width) &&
      Number.isFinite(parsed.height)
    ) {
      return { width: parsed.width, height: parsed.height };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function clampDialogSize(width: number, height: number): DialogSize {
  const maxWidth =
    typeof window !== 'undefined'
      ? Math.max(
          MIN_DIALOG_WIDTH,
          window.innerWidth <= 1180 ? window.innerWidth - 32 : window.innerWidth - 352
        )
      : 1120;
  const maxHeight =
    typeof window !== 'undefined' ? Math.max(MIN_DIALOG_HEIGHT, window.innerHeight - 72) : 820;

  return {
    width: Math.round(Math.min(maxWidth, Math.max(MIN_DIALOG_WIDTH, width))),
    height: Math.round(Math.min(maxHeight, Math.max(MIN_DIALOG_HEIGHT, height))),
  };
}

export const ColorGeneratorDialog: React.FC<ColorGeneratorDialogProps> = ({ open, onClose }) => {
  const [config, setConfig] = useState<ColorGeneratorConfig>(() => loadInitialColorConfig());
  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    () => config.groups[0]?.id ?? ''
  );
  const [selectedTokenId, setSelectedTokenId] = useState<string>(
    () => config.groups[0]?.tokens[0]?.id ?? ''
  );
  const [snapshot, setSnapshot] = useState<ExistingMosaicCollectionSnapshot>(() =>
    readExistingMosaicSnapshot()
  );
  const [activeTab, setActiveTab] = useState<'generator' | 'existing' | 'deleted'>('generator');
  const [pendingDeletedGroups, setPendingDeletedGroups] = useState<PendingDeletedGroup[]>([]);
  const [pendingDeletedTokens, setPendingDeletedTokens] = useState<PendingDeletedToken[]>([]);
  const [showDeletionDialog, setShowDeletionDialog] = useState<boolean>(false);
  const [deletionChoice, setDeletionChoice] = useState<DeletionHandlingChoice>(
    DEFAULT_DELETION_CHOICE
  );
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [dialogSize, setDialogSize] = useState<DialogSize | null>(() => loadSavedDialogSize());
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const backdropPointerDownRef = useRef<boolean>(false);
  const knownGroupIdsRef = useRef<Set<string>>(new Set(config.groups.map((g) => g.id)));
  const knownTokenIdsRef = useRef<Set<string>>(
    new Set(config.groups.flatMap((g) => g.tokens.map((t) => t.id)))
  );
  const [syncNotice, setSyncNotice] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
    action?:
      | { kind: 'restore-record'; label: string; recordId: string }
      | { kind: 'restore-records'; label: string; recordIds: string[] }
      | { kind: 'open-deleted'; label: string };
  } | null>(null);

  const syncKnownIdsFromConfig = useCallback((cfg: ColorGeneratorConfig) => {
    knownGroupIdsRef.current = new Set(cfg.groups.map((g) => g.id));
    knownTokenIdsRef.current = new Set(cfg.groups.flatMap((g) => g.tokens.map((t) => t.id)));
  }, []);

  const refreshMosaicSnapshot = useCallback(() => {
    setSnapshot(readExistingMosaicSnapshot());
  }, []);

  useEffect(() => {
    if (open) {
      refreshMosaicSnapshot();
      setSyncNotice(null);
      setShowDeletionDialog(false);
      setDeletionChoice(DEFAULT_DELETION_CHOICE);
    }
  }, [open, refreshMosaicSnapshot]);

  // Close cleanly on Escape without dismissing Mosaic's Style Variables sidebar
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showDeletionDialog) {
          e.preventDefault();
          e.stopPropagation();
          if (!isGenerating) {
            setShowDeletionDialog(false);
          }
          return;
        }
        if (document.activeElement?.classList.contains('jmt-input--inline')) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose, showDeletionDialog, isGenerating]);

  const bundle = useMemo(() => generateColorCssBundle(config), [config]);

  const disabledOrReducedCssVarNames = useMemo(
    () => computeRemovedCssVarNames(config, bundle.variants),
    [config, bundle.variants]
  );

  const deletedColors = config.deletedColors ?? [];

  const pendingDeletedTokenIds = useMemo(() => {
    const ids = new Set<string>(pendingDeletedTokens.map((t) => t.tokenId));
    if (pendingDeletedGroups.length > 0 && deletedColors.length > 0) {
      const groupCssSet = new Set(
        pendingDeletedGroups.flatMap((g) => g.cssVarNames.map((n) => n.trim().toLowerCase()))
      );
      const groupNames = new Set(
        pendingDeletedGroups.map((g) => g.name.trim().toLowerCase()).filter(Boolean)
      );
      for (const rec of deletedColors) {
        if (groupNames.has(rec.groupName.trim().toLowerCase())) {
          const candidates = getAllPossibleTokenCssVarNames(config.variablePrefix, rec.token.name);
          if (candidates.some((c) => groupCssSet.has(c.trim().toLowerCase()))) {
            ids.add(rec.token.id);
          }
        }
      }
    }
    return ids;
  }, [pendingDeletedTokens, pendingDeletedGroups, deletedColors, config.variablePrefix]);

  const deletionAnalysis = useMemo(
    () =>
      analyzePendingDeletions(
        pendingDeletedGroups,
        pendingDeletedTokens,
        bundle.variants,
        snapshot
      ),
    [pendingDeletedGroups, pendingDeletedTokens, bundle.variants, snapshot]
  );

  const selectedGroup = useMemo(
    () => config.groups.find((g) => g.id === selectedGroupId) ?? config.groups[0] ?? null,
    [config.groups, selectedGroupId]
  );

  const selectedToken = useMemo(() => {
    if (!selectedGroup) return null;
    return (
      selectedGroup.tokens.find((t) => t.id === selectedTokenId) ??
      selectedGroup.tokens[0] ??
      null
    );
  }, [selectedGroup, selectedTokenId]);

  const diffSummary = useMemo(() => {
    const existingCssSet = new Set<string>();
    for (const v of snapshot.variables) {
      const name = (v.customProperty || v.effectiveCssVarName || '').trim().toLowerCase();
      if (name) existingCssSet.add(name);
    }

    let createCount = 0;
    let updateCount = 0;
    let skipCount = 0;
    let removeCount = 0;

    for (const variant of bundle.variants) {
      const key = variant.cssVarName.trim().toLowerCase();
      if (existingCssSet.has(key)) {
        if (config.conflictStrategy === 'update') updateCount += 1;
        else skipCount += 1;
      } else {
        createCount += 1;
      }
    }

    for (const cssName of disabledOrReducedCssVarNames) {
      if (existingCssSet.has(cssName.trim().toLowerCase())) {
        removeCount += 1;
      }
    }

    return {
      enabledGroups: config.groups.filter((g) => g.enabled).length,
      totalVariants: bundle.variants.length,
      createCount,
      updateCount,
      skipCount,
      removeCount,
    };
  }, [
    bundle.variants,
    disabledOrReducedCssVarNames,
    snapshot.variables,
    config.conflictStrategy,
    config.groups,
  ]);

  if (!open) return null;

  const handleSelectToken = (groupId: string, tokenId: string) => {
    setSelectedGroupId(groupId);
    setSelectedTokenId(tokenId);
  };

  const handleAddGroup = (name: string) => {
    const newToken = createToken({ name: 'accent', value: '#ec4899' });
    const newGroup = {
      id: createId('grp'),
      name,
      enabled: true,
      tokens: [newToken],
    };
    setConfig((prev) => ({ ...prev, groups: [...prev.groups, newGroup] }));
    setSelectedGroupId(newGroup.id);
    setSelectedTokenId(newToken.id);
  };

  const handleRenameGroup = (groupId: string, name: string) => {
    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => (g.id === groupId ? { ...g, name } : g)),
    }));
  };

  const handleToggleGroup = (groupId: string, enabled: boolean) => {
    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => (g.id === groupId ? { ...g, enabled } : g)),
    }));
  };

  const handleDeleteGroup = (groupId: string) => {
    const groupToDelete = config.groups.find((g) => g.id === groupId);
    if (!groupToDelete) return;

    const absorbedTokens = pendingDeletedTokens.filter((t) => t.groupId === groupId);
    const cssVarNames = collectGroupCssVarNames(
      config.variablePrefix,
      groupToDelete,
      absorbedTokens.flatMap((t) => t.cssVarNames)
    );

    const shouldTrackDeletion =
      knownGroupIdsRef.current.has(groupToDelete.id) ||
      Boolean(groupToDelete.mosaicGroupId) ||
      absorbedTokens.length > 0 ||
      doesGroupMatchExistingMosaic(groupToDelete, cssVarNames, snapshot);

    if (shouldTrackDeletion) {
      setPendingDeletedGroups((prev) => [
        ...prev,
        {
          mosaicGroupId: groupToDelete.mosaicGroupId,
          name: groupToDelete.name,
          cssVarNames,
        },
      ]);
    }

    if (absorbedTokens.length > 0) {
      setPendingDeletedTokens((prev) => prev.filter((t) => t.groupId !== groupId));
    }

    const nextDeletedColors = recordDeletedGroupColors(config.deletedColors, groupToDelete);
    const createdRecordIds = nextDeletedColors
      .slice(0, groupToDelete.tokens.length)
      .map((r) => r.id);

    const nextGroups = config.groups.filter((g) => g.id !== groupId);
    if (selectedGroupId === groupId) {
      const fallback = nextGroups[0];
      setSelectedGroupId(fallback?.id ?? '');
      setSelectedTokenId(fallback?.tokens[0]?.id ?? '');
    }

    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.filter((g) => g.id !== groupId),
      deletedColors: nextDeletedColors,
    }));

    if (createdRecordIds.length > 0) {
      setSyncNotice({
        type: 'info',
        message: `Deleted group "${groupToDelete.name}" (${createdRecordIds.length} color${
          createdRecordIds.length === 1 ? '' : 's'
        }).`,
        action: {
          kind: 'restore-records',
          label: 'Restore',
          recordIds: createdRecordIds,
        },
      });
    }
  };

  const handleAddToken = (groupId: string) => {
    const targetGroup = config.groups.find((g) => g.id === groupId);
    const nextIndex = (targetGroup?.tokens.length ?? 0) + 1;
    const newToken = createToken({
      name: `color-${nextIndex}`,
      value: '#6366f1',
    });
    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId ? { ...g, tokens: [...g.tokens, newToken] } : g
      ),
    }));
    setSelectedGroupId(groupId);
    setSelectedTokenId(newToken.id);
  };

  const handleToggleToken = (groupId: string, tokenId: string, enabled: boolean) => {
    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              tokens: g.tokens.map((t) => (t.id === tokenId ? { ...t, enabled } : t)),
            }
          : g
      ),
    }));
  };

  const handleDeleteToken = (groupId: string, tokenId: string) => {
    const group = config.groups.find((g) => g.id === groupId);
    const tokenIndex = group?.tokens.findIndex((t) => t.id === tokenId) ?? -1;
    const tokenToDelete = tokenIndex >= 0 ? group?.tokens[tokenIndex] : undefined;
    if (!group || !tokenToDelete) return;

    const candidates = getAllPossibleTokenCssVarNames(
      config.variablePrefix,
      tokenToDelete.name
    );
    const shouldTrackDeletion =
      knownTokenIdsRef.current.has(tokenToDelete.id) ||
      doesTokenMatchExistingMosaic(candidates, snapshot);

    if (shouldTrackDeletion) {
      setPendingDeletedTokens((prev) => [
        ...prev,
        {
          groupId: group.id,
          groupName: group.name,
          tokenId: tokenToDelete.id,
          name: tokenToDelete.name,
          cssVarNames: candidates,
        },
      ]);
    }

    const nextDeletedColors = recordDeletedColor(
      config.deletedColors,
      group,
      tokenToDelete,
      tokenIndex
    );
    const createdRecordId = nextDeletedColors[0]?.id;

    const nextGroups = config.groups.map((g) =>
      g.id === groupId ? { ...g, tokens: g.tokens.filter((t) => t.id !== tokenId) } : g
    );
    if (selectedTokenId === tokenId) {
      const updatedGroup = nextGroups.find((g) => g.id === groupId);
      setSelectedTokenId(updatedGroup?.tokens[0]?.id ?? '');
    }

    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId ? { ...g, tokens: g.tokens.filter((t) => t.id !== tokenId) } : g
      ),
      deletedColors: nextDeletedColors,
    }));

    if (createdRecordId) {
      setSyncNotice({
        type: 'info',
        message: `Deleted color "${tokenToDelete.name}" from ${group.name}.`,
        action: {
          kind: 'restore-record',
          label: 'Restore',
          recordId: createdRecordId,
        },
      });
    }
  };

  const handleRestoreDeletedColor = (recordId: string) => {
    const restored = restoreDeletedColorToConfig(config, recordId);
    if (!restored) return;

    const reconciled = reconcilePendingDeletionsOnRestore({
      variablePrefix: config.variablePrefix,
      restoredRecords: [restored.restoredRecord],
      remainingDeletedColors: restored.config.deletedColors ?? [],
      pendingDeletedGroups,
      pendingDeletedTokens,
    });

    setConfig(restored.config);
    setPendingDeletedGroups(reconciled.pendingDeletedGroups);
    setPendingDeletedTokens(reconciled.pendingDeletedTokens);
    if (
      reconciled.pendingDeletedGroups.length === 0 &&
      reconciled.pendingDeletedTokens.length === 0
    ) {
      setShowDeletionDialog(false);
    }
    setSelectedGroupId(restored.restoredGroupId);
    setSelectedTokenId(restored.restoredTokenId);
    setActiveTab('generator');
    setSyncNotice({
      type: 'success',
      message: `Restored "${restored.restoredRecord.token.name}" to ${restored.restoredGroupName}.`,
    });
  };

  const handleRestoreDeletedRecords = (recordIds: string[]) => {
    if (recordIds.length === 0) return;

    let currentConfig = config;
    const restoredRecords = [];
    let lastGroupId: string | null = null;
    let lastGroupName: string | null = null;
    let lastTokenId: string | null = null;

    for (const id of [...recordIds].reverse()) {
      const res = restoreDeletedColorToConfig(currentConfig, id);
      if (res) {
        currentConfig = res.config;
        restoredRecords.push(res.restoredRecord);
        lastGroupId = res.restoredGroupId;
        lastGroupName = res.restoredGroupName;
        lastTokenId = res.restoredTokenId;
      }
    }

    if (restoredRecords.length === 0) return;

    const reconciled = reconcilePendingDeletionsOnRestore({
      variablePrefix: config.variablePrefix,
      restoredRecords,
      remainingDeletedColors: currentConfig.deletedColors ?? [],
      pendingDeletedGroups,
      pendingDeletedTokens,
    });

    setConfig(currentConfig);
    setPendingDeletedGroups(reconciled.pendingDeletedGroups);
    setPendingDeletedTokens(reconciled.pendingDeletedTokens);
    if (
      reconciled.pendingDeletedGroups.length === 0 &&
      reconciled.pendingDeletedTokens.length === 0
    ) {
      setShowDeletionDialog(false);
    }
    if (lastGroupId) setSelectedGroupId(lastGroupId);
    if (lastTokenId) setSelectedTokenId(lastTokenId);
    setActiveTab('generator');
    setSyncNotice({
      type: 'success',
      message:
        restoredRecords.length === 1
          ? `Restored "${restoredRecords[0].token.name}" to ${lastGroupName ?? restoredRecords[0].groupName}.`
          : `Restored ${restoredRecords.length} colors to ${lastGroupName ?? 'Color Generator'}.`,
    });
  };

  const handleRestoreAllDeletedColors = () => {
    const result = restoreAllDeletedColorsToConfig(config);
    if (result.restoredCount === 0) return;

    const reconciled = reconcilePendingDeletionsOnRestore({
      variablePrefix: config.variablePrefix,
      restoredRecords: result.restoredRecords,
      remainingDeletedColors: result.config.deletedColors ?? [],
      pendingDeletedGroups,
      pendingDeletedTokens,
    });

    setConfig(result.config);
    setPendingDeletedGroups(reconciled.pendingDeletedGroups);
    setPendingDeletedTokens(reconciled.pendingDeletedTokens);
    if (
      reconciled.pendingDeletedGroups.length === 0 &&
      reconciled.pendingDeletedTokens.length === 0
    ) {
      setShowDeletionDialog(false);
    }
    if (result.lastRestoredGroupId) setSelectedGroupId(result.lastRestoredGroupId);
    if (result.lastRestoredTokenId) setSelectedTokenId(result.lastRestoredTokenId);
    setActiveTab('generator');
    setSyncNotice({
      type: 'success',
      message: `Restored ${result.restoredCount} deleted color${result.restoredCount === 1 ? '' : 's'}.`,
    });
  };

  const handleRemoveDeletedRecord = (recordId: string) => {
    setConfig((prev) => ({
      ...prev,
      deletedColors: removeDeletedColorRecord(prev.deletedColors, recordId),
    }));
  };

  const handleClearDeletedHistory = () => {
    setConfig((prev) => ({
      ...prev,
      deletedColors: [],
    }));
  };

  const handleNoticeAction = () => {
    const action = syncNotice?.action;
    if (!action) return;
    if (action.kind === 'restore-record') {
      handleRestoreDeletedColor(action.recordId);
    } else if (action.kind === 'restore-records') {
      handleRestoreDeletedRecords(action.recordIds);
    } else if (action.kind === 'open-deleted') {
      setActiveTab('deleted');
      setSyncNotice(null);
    }
  };

  const handleChangeToken = (updated: ColorToken) => {
    if (!selectedGroup) return;
    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === selectedGroup.id
          ? {
              ...g,
              tokens: g.tokens.map((t) => (t.id === updated.id ? updated : t)),
            }
          : g
      ),
    }));
  };

  const handleImportExistingVariable = (existing: ExistingMosaicVariable) => {
    const targetGroupName = existing.groupName || 'Imported';
    const tokenName = slugifyToken(existing.customProperty || existing.name);
    const importedToken = createToken({
      name: tokenName,
      value: existing.value || '#3b82f6',
      format: existing.value.trim().startsWith('#') ? 'hex' : 'hsla',
    });

    setConfig((prev) => {
      const existingGroup = prev.groups.find(
        (g) => g.name.trim().toLowerCase() === targetGroupName.trim().toLowerCase()
      );

      if (existingGroup) {
        setSelectedGroupId(existingGroup.id);
        setSelectedTokenId(importedToken.id);
        return {
          ...prev,
          groups: prev.groups.map((g) =>
            g.id === existingGroup.id ? { ...g, enabled: true, tokens: [...g.tokens, importedToken] } : g
          ),
        };
      }

      const newGroup = {
        id: createId('grp'),
        name: targetGroupName,
        enabled: true,
        mosaicGroupId: existing.groupId ?? undefined,
        tokens: [importedToken],
      };
      setSelectedGroupId(newGroup.id);
      setSelectedTokenId(importedToken.id);
      return {
        ...prev,
        groups: [...prev.groups, newGroup],
      };
    });

    setActiveTab('generator');
  };

  const handleResetDefaults = () => {
    const defaults = createDefaultConfig();
    setConfig(defaults);
    setPendingDeletedGroups([]);
    setPendingDeletedTokens([]);
    setShowDeletionDialog(false);
    setDeletionChoice(DEFAULT_DELETION_CHOICE);
    setSyncNotice(null);
    syncKnownIdsFromConfig(defaults);
    setSelectedGroupId(defaults.groups[0]?.id ?? '');
    setSelectedTokenId(defaults.groups[0]?.tokens[0]?.id ?? '');
  };

  const executeApplyVariables = async (choice: DeletionHandlingChoice) => {
    setIsGenerating(true);
    setSyncNotice(null);

    try {
      const groupMosaicIds: Record<string, string> = {};
      const disabledGroups: Array<{ mosaicGroupId?: string; name: string }> = [];
      for (const g of config.groups) {
        if (g.mosaicGroupId) {
          groupMosaicIds[g.id] = g.mosaicGroupId;
        }
        if (!g.enabled) {
          disabledGroups.push({ mosaicGroupId: g.mosaicGroupId, name: g.name });
        }
      }

      const deletionPayload = resolveSyncDeletionPayload(
        config,
        bundle.variants,
        pendingDeletedGroups,
        pendingDeletedTokens,
        choice
      );

      const result: SyncResult = syncGeneratedVariablesToMosaic(bundle.variants, {
        conflictStrategy: config.conflictStrategy,
        syncDarkModeToMosaic: config.syncDarkModeToMosaic,
        groupMosaicIds,
        deletedGroups: deletionPayload.deletedGroups,
        removedCssVarNames: deletionPayload.removedCssVarNames,
        disabledGroups,
      });

      const updatedConfig: ColorGeneratorConfig = {
        ...config,
        groups: config.groups.map((g) =>
          result.groupIdMap[g.id] ? { ...g, mosaicGroupId: result.groupIdMap[g.id] } : g
        ),
      };

      const isFatalSyncError =
        result.errors.length > 0 &&
        result.createdVariables === 0 &&
        result.updatedVariables === 0 &&
        result.renamedGroups === 0 &&
        result.deletedGroups === 0 &&
        result.deletedVariables === 0;

      setShowDeletionDialog(false);

      if (isFatalSyncError) {
        refreshMosaicSnapshot();
        setSyncNotice({
          type: 'error',
          message: result.errors[0],
        });
        return;
      }

      setConfig(updatedConfig);
      setPendingDeletedGroups([]);
      setPendingDeletedTokens([]);
      setDeletionChoice(DEFAULT_DELETION_CHOICE);
      syncKnownIdsFromConfig(updatedConfig);

      const persistResult = await persistColorConfig(updatedConfig, bundle.fullMinifiedCss);
      refreshMosaicSnapshot();

      if (!persistResult.ok) {
        setSyncNotice({
          type: 'error',
          message: `Synced to MosaicBuilder, but failed saving settings: ${persistResult.error}`,
        });
      } else {
        onClose();
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateVariables = async () => {
    const latestSnapshot = readExistingMosaicSnapshot();
    setSnapshot(latestSnapshot);

    if (pendingDeletedGroups.length > 0 || pendingDeletedTokens.length > 0) {
      setDeletionChoice(DEFAULT_DELETION_CHOICE);
      setShowDeletionDialog(true);
      return;
    }

    await executeApplyVariables(DEFAULT_DELETION_CHOICE);
  };

  // Prevent Mosaic's window pointerdown & keydown listeners from closing the sidebar or hijacking inputs
  const stopMosaicPropagation = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    e.nativeEvent.stopPropagation();
  };

  const handleBackdropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stopMosaicPropagation(e);
    backdropPointerDownRef.current = e.target === e.currentTarget;
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (backdropPointerDownRef.current && e.target === e.currentTarget) {
      if (showDeletionDialog) {
        if (!isGenerating) {
          setShowDeletionDialog(false);
        }
      } else {
        onClose();
      }
    }
    backdropPointerDownRef.current = false;
  };

  const handleResetDialogSize = () => {
    setDialogSize(null);
    try {
      window.localStorage.removeItem(DIALOG_SIZE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const startResize = (direction: ResizeDirection) => (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.nativeEvent.stopPropagation();

    const dialogEl = dialogRef.current;
    if (!dialogEl) return;

    const rect = dialogEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = rect.width;
    const startHeight = rect.height;

    setIsResizing(true);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      let nextWidth = startWidth;
      let nextHeight = startHeight;

      if (direction === 'left' || direction === 'bottom-left') {
        nextWidth = startWidth - dx;
      } else if (direction === 'right' || direction === 'bottom-right') {
        nextWidth = startWidth + dx;
      }

      if (
        direction === 'bottom' ||
        direction === 'bottom-left' ||
        direction === 'bottom-right'
      ) {
        nextHeight = startHeight + dy;
      }

      const clamped = clampDialogSize(nextWidth, nextHeight);
      setDialogSize(clamped);
    };

    const handlePointerUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);

      const finalEl = dialogRef.current;
      if (finalEl) {
        const finalRect = finalEl.getBoundingClientRect();
        const saved = clampDialogSize(finalRect.width, finalRect.height);
        try {
          window.localStorage.setItem(DIALOG_SIZE_STORAGE_KEY, JSON.stringify(saved));
        } catch {
          // Ignore storage errors
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
  };

  const clampedInlineSize = dialogSize
    ? clampDialogSize(dialogSize.width, dialogSize.height)
    : null;

  return (
    <div
      className="jmt-dialog-backdrop"
      onPointerDown={handleBackdropPointerDown}
      onMouseDown={stopMosaicPropagation}
      onKeyDown={stopMosaicPropagation}
      onClick={handleBackdropClick}
      role="presentation"
    >
      <div
        ref={dialogRef}
        className={`jmt-dialog ${isResizing ? 'jmt-dialog--resizing' : ''}`}
        style={
          clampedInlineSize
            ? {
                width: `${clampedInlineSize.width}px`,
                height: `${clampedInlineSize.height}px`,
              }
            : undefined
        }
        role="dialog"
        aria-modal="true"
        aria-labelledby="jmt-color-gen-title"
      >
        {/* Resize Handles (double-click any handle to reset size) */}
        <div
          className="jmt-resize-handle jmt-resize-handle--left"
          title="Drag to resize width (double-click to reset)"
          onPointerDown={startResize('left')}
          onDoubleClick={handleResetDialogSize}
        />
        <div
          className="jmt-resize-handle jmt-resize-handle--right"
          title="Drag to resize width (double-click to reset)"
          onPointerDown={startResize('right')}
          onDoubleClick={handleResetDialogSize}
        />
        <div
          className="jmt-resize-handle jmt-resize-handle--bottom"
          title="Drag to resize height (double-click to reset)"
          onPointerDown={startResize('bottom')}
          onDoubleClick={handleResetDialogSize}
        />
        <div
          className="jmt-resize-handle jmt-resize-handle--bottom-left"
          title="Drag to resize (double-click to reset)"
          onPointerDown={startResize('bottom-left')}
          onDoubleClick={handleResetDialogSize}
        />
        <div
          className="jmt-resize-handle jmt-resize-handle--bottom-right"
          title="Drag to resize (double-click to reset)"
          onPointerDown={startResize('bottom-right')}
          onDoubleClick={handleResetDialogSize}
        />
        {/* Header */}
        <header className="jmt-dialog-header">
          <div className="jmt-dialog-title-wrap">
            <span className="jmt-brand-badge" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="5.5" cy="5.5" r="3" fill="#60A5FA" />
                <circle cx="10.5" cy="5.5" r="3" fill="#A78BFA" />
                <circle cx="8" cy="10.2" r="3" fill="#34D399" />
              </svg>
            </span>
            <div>
              <h2 id="jmt-color-gen-title" className="jmt-dialog-title">
                Color Variable Generator
              </h2>
              <span className="jmt-dialog-subtitle">
                JBook.MosaicBuilder.Themer · Theme Color System
              </span>
            </div>
          </div>

          <div className="jmt-dialog-header-actions">
            <span
              className={`jmt-status-pill ${
                snapshot.connected ? 'jmt-status-pill--ok' : 'jmt-status-pill--warn'
              }`}
            >
              <span className="jmt-status-dot" />
              {snapshot.connected
                ? `Mosaic: ${snapshot.collectionName ?? 'Color'} (${snapshot.variables.length} existing)`
                : 'Standalone Preview'}
            </span>

            <button
              type="button"
              className="jmt-btn jmt-btn--ghost jmt-btn--xs"
              onClick={handleResetDefaults}
              title="Reset starter groups and settings"
            >
              Reset
            </button>

            <button
              type="button"
              className="jmt-icon-btn jmt-icon-btn--lg"
              aria-label="Close Color Variable Generator"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </header>

        {/* Tabs Bar */}
        <nav className="jmt-tabs-bar" role="tablist" aria-label="Color Variable Generator sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'generator'}
            className={`jmt-tab-btn ${activeTab === 'generator' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('generator')}
          >
            <span>Color Generator</span>
            <span className="jmt-tab-count">{bundle.variants.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'existing'}
            className={`jmt-tab-btn ${activeTab === 'existing' ? 'is-active' : ''}`}
            onClick={() => {
              refreshMosaicSnapshot();
              setActiveTab('existing');
            }}
          >
            <span>Existing Colors</span>
            <span className="jmt-tab-count">{snapshot.variables.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'deleted'}
            className={`jmt-tab-btn ${activeTab === 'deleted' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('deleted')}
          >
            <span>Deleted Colors</span>
            <span
              className={`jmt-tab-count ${
                deletedColors.length > 0 && activeTab !== 'deleted' ? 'jmt-tab-count--warn' : ''
              }`}
            >
              {deletedColors.length}
            </span>
          </button>
        </nav>

        {activeTab === 'generator' ? (
          <>
            {/* Global Options Bar */}
            <div className="jmt-global-bar">
              <label className="jmt-global-field">
                <span>Var Prefix</span>
                <input
                  type="text"
                  className="jmt-input jmt-input--sm"
                  placeholder="e.g. site"
                  value={config.variablePrefix}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, variablePrefix: e.target.value }))
                  }
                />
              </label>

              <label className="jmt-global-field">
                <span>Class Prefix</span>
                <input
                  type="text"
                  className="jmt-input jmt-input--sm"
                  placeholder="e.g. site"
                  value={config.classPrefix}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, classPrefix: e.target.value }))
                  }
                />
              </label>

              <label
                className="jmt-global-field"
                title="MosaicBuilder switches Light/Dark natively via Collection Modes (Style panel, custom prefers-color-scheme breakpoints, or Interactions). Choose an option here if you also want optional frontend Dark Mode CSS emitted."
              >
                <span>Dark Mode CSS</span>
                <select
                  className="jmt-select jmt-select--sm"
                  value={config.darkModeStrategy}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      darkModeStrategy: e.target.value as DarkModeStrategy,
                    }))
                  }
                >
                  <option value="mosaic">Mosaic Modes only (no extra CSS)</option>
                  <option value="media">System (@media prefers-color-scheme)</option>
                  <option value="data-theme">Attribute ([data-theme=&quot;dark&quot;])</option>
                  <option value="data-theme-media">
                    Attribute + System ([data-theme=&quot;dark&quot;] + @media)
                  </option>
                  <option value="class">{`Class (.${buildThemeClassName(config.classPrefix, 'dark')})`}</option>
                  <option value="both">{`Class + System (.${buildThemeClassName(config.classPrefix, 'dark')} + @media)`}</option>
                </select>
              </label>

              <label className="jmt-global-field">
                <span>Existing Match</span>
                <select
                  className="jmt-select jmt-select--sm"
                  value={config.conflictStrategy}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      conflictStrategy: e.target.value as ConflictStrategy,
                    }))
                  }
                >
                  <option value="update">Update existing</option>
                  <option value="skip">Skip existing</option>
                </select>
              </label>

              <label
                className="jmt-inline-check"
                title="Creates or updates a Dark mode inside Mosaic's Color collection for tokens with dark overrides"
              >
                <input
                  type="checkbox"
                  checked={config.syncDarkModeToMosaic}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, syncDarkModeToMosaic: e.target.checked }))
                  }
                />
                <span>Sync Mosaic Dark Mode</span>
              </label>

              <label
                className="jmt-inline-check"
                title="Opt-in: automatically enqueue the generated dark-mode and utility class CSS on your WordPress frontend"
              >
                <input
                  type="checkbox"
                  checked={config.enqueueFrontendCss}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, enqueueFrontendCss: e.target.checked }))
                  }
                />
                <span>Enqueue CSS on Frontend</span>
              </label>
            </div>

            {/* Main Workspace: Left (Groups + Token Editor), Right (Swatch Preview) */}
            <div className="jmt-dialog-body" role="tabpanel">
              <div className="jmt-pane-left">
                <GroupSidebar
                  groups={config.groups}
                  variablePrefix={config.variablePrefix}
                  selectedGroupId={selectedGroup?.id ?? ''}
                  selectedTokenId={selectedToken?.id ?? ''}
                  deletedCount={deletedColors.length}
                  onSelectToken={handleSelectToken}
                  onAddGroup={handleAddGroup}
                  onRenameGroup={handleRenameGroup}
                  onToggleGroup={handleToggleGroup}
                  onDeleteGroup={handleDeleteGroup}
                  onAddToken={handleAddToken}
                  onToggleToken={handleToggleToken}
                  onDeleteToken={handleDeleteToken}
                  onOpenDeletedColors={() => setActiveTab('deleted')}
                />

                <TokenConfigEditor
                  groupName={selectedGroup?.name ?? 'Group'}
                  token={selectedToken}
                  variablePrefix={config.variablePrefix}
                  classPrefix={config.classPrefix}
                  onChangeToken={handleChangeToken}
                />
              </div>

              <div className="jmt-pane-right">
                <SwatchPreviewCard
                  variants={bundle.variants}
                  selectedTokenId={selectedToken?.id ?? null}
                />
                {SHOW_GENERATED_CSS_CARD && <GeneratedCssCard bundle={bundle} />}
              </div>
            </div>
          </>
        ) : activeTab === 'existing' ? (
          <div className="jmt-existing-tab-panel" role="tabpanel">
            <ExistingVariablesPanel
              snapshot={snapshot}
              generatedVariants={bundle.variants}
              conflictStrategy={config.conflictStrategy}
              onImportVariable={handleImportExistingVariable}
              onRefresh={refreshMosaicSnapshot}
            />
          </div>
        ) : (
          <div className="jmt-existing-tab-panel" role="tabpanel">
            <DeletedColorsPanel
              deletedColors={deletedColors}
              activeGroups={config.groups}
              variablePrefix={config.variablePrefix}
              pendingTokenIds={pendingDeletedTokenIds}
              onRestoreColor={handleRestoreDeletedColor}
              onRestoreAll={handleRestoreAllDeletedColors}
              onRemoveRecord={handleRemoveDeletedRecord}
              onClearHistory={handleClearDeletedHistory}
            />
          </div>
        )}

        {/* Sync Feedback Banner */}
        {syncNotice && (
          <div
            className={`jmt-notice ${
              syncNotice.type === 'success'
                ? 'jmt-notice--success'
                : syncNotice.type === 'info'
                  ? 'jmt-notice--info'
                  : 'jmt-notice--error'
            }`}
            role="status"
          >
            <span>{syncNotice.message}</span>
            <div className="jmt-notice-actions">
              {syncNotice.action && (
                <button
                  type="button"
                  className="jmt-btn jmt-btn--secondary jmt-btn--xs"
                  onClick={handleNoticeAction}
                >
                  ↺ {syncNotice.action.label}
                </button>
              )}
              <button
                type="button"
                className="jmt-icon-btn"
                aria-label="Dismiss message"
                onClick={() => setSyncNotice(null)}
              >
                ×
              </button>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <footer className="jmt-dialog-footer">
          <div className="jmt-footer-summary">
            <span>
              <strong>{diffSummary.enabledGroups}</strong> groups
            </span>
            <span>·</span>
            <span>
              <strong>{diffSummary.totalVariants}</strong> variables
            </span>
            <span>·</span>
            <span className="jmt-summary-new">{diffSummary.createCount} new</span>
            {diffSummary.updateCount > 0 && (
              <>
                <span>·</span>
                <span className="jmt-summary-update">{diffSummary.updateCount} update</span>
              </>
            )}
            {diffSummary.skipCount > 0 && (
              <>
                <span>·</span>
                <span className="jmt-muted">{diffSummary.skipCount} skip</span>
              </>
            )}
            {diffSummary.removeCount > 0 && (
              <>
                <span>·</span>
                <span className="jmt-summary-delete">{diffSummary.removeCount} remove</span>
              </>
            )}
            {pendingDeletedTokens.length > 0 && (
              <>
                <span>·</span>
                <button
                  type="button"
                  className="jmt-summary-link jmt-summary-update"
                  title="Click to view or restore deleted colors. You will be asked whether to retain or auto-delete existing Builder variables when applying."
                  onClick={() => setActiveTab('deleted')}
                >
                  {pendingDeletedTokens.length} color(s) deleted
                </button>
              </>
            )}
            {pendingDeletedGroups.length > 0 && (
              <>
                <span>·</span>
                <button
                  type="button"
                  className="jmt-summary-link jmt-summary-update"
                  title="Click to view or restore deleted colors. You will be asked whether to retain or auto-delete existing Builder variables when applying."
                  onClick={() => setActiveTab('deleted')}
                >
                  {pendingDeletedGroups.length} group(s) deleted
                </button>
              </>
            )}
          </div>

          <div className="jmt-footer-actions">
            <button type="button" className="jmt-btn jmt-btn--secondary" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="jmt-btn jmt-btn--primary"
              disabled={
                isGenerating ||
                (bundle.variants.length === 0 &&
                  !deletionAnalysis.hasDeletions &&
                  diffSummary.removeCount === 0)
              }
              onClick={handleGenerateVariables}
            >
              {isGenerating
                ? 'Applying...'
                : `Apply Now (${bundle.variants.length})`}
            </button>
          </div>
        </footer>

        <DeletionConfirmDialog
          open={showDeletionDialog}
          analysis={deletionAnalysis}
          connectedToMosaic={snapshot.connected}
          choice={deletionChoice}
          isApplying={isGenerating}
          restorableCount={deletedColors.length}
          onChangeChoice={setDeletionChoice}
          onOpenDeletedColors={() => {
            setShowDeletionDialog(false);
            setActiveTab('deleted');
          }}
          onCancel={() => setShowDeletionDialog(false)}
          onConfirm={() => {
            void executeApplyVariables(deletionChoice);
          }}
        />
      </div>
    </div>
  );
};
