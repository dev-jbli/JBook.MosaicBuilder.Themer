import React, { useMemo } from 'react';
import type { ColorGroup, DeletedColorRecord } from '../types';
import { buildCssVarName, toPickerHex } from '../core';

interface DeletedColorsPanelProps {
  deletedColors: DeletedColorRecord[];
  activeGroups: ColorGroup[];
  variablePrefix: string;
  pendingTokenIds: Set<string>;
  onRestoreColor: (recordId: string) => void;
  onRestoreAll: () => void;
  onRemoveRecord: (recordId: string) => void;
  onClearHistory: () => void;
}

function formatDeletedTimestamp(iso: string): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return 'Just now';
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;

  try {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function summarizeTokenVariants(record: DeletedColorRecord): string {
  const { token } = record;
  const parts: string[] = [];

  if (token.shades.enabled && token.shades.count > 0) {
    parts.push(`${token.shades.count} shade${token.shades.count === 1 ? '' : 's'}`);
  }
  if (token.tints.enabled && token.tints.count > 0) {
    parts.push(`${token.tints.count} tint${token.tints.count === 1 ? '' : 's'}`);
  }
  if (token.transparent.enabled && token.transparent.stops.length > 0) {
    parts.push(`${token.transparent.stops.length} alpha`);
  }
  if (token.darkMode.enabled) {
    parts.push('Dark mode');
  }

  return parts.length > 0 ? parts.join(' · ') : 'Base color only';
}

export const DeletedColorsPanel: React.FC<DeletedColorsPanelProps> = ({
  deletedColors,
  activeGroups,
  variablePrefix,
  pendingTokenIds,
  onRestoreColor,
  onRestoreAll,
  onRemoveRecord,
  onClearHistory,
}) => {
  const activeGroupIds = useMemo(() => new Set(activeGroups.map((g) => g.id)), [activeGroups]);
  const activeGroupNames = useMemo(
    () => new Set(activeGroups.map((g) => g.name.trim().toLowerCase())),
    [activeGroups]
  );

  return (
    <div className="jmt-existing-panel jmt-deleted-panel">
      <div className="jmt-existing-header">
        <div className="jmt-existing-title-row">
          <span className="jmt-existing-title">
            Deleted Colors ({deletedColors.length})
          </span>
          <span className="jmt-pill jmt-pill--subtle">
            Restores full shades, tints, opacity stops &amp; dark mode
          </span>
        </div>

        {deletedColors.length > 0 && (
          <div className="jmt-deleted-header-actions">
            <button
              type="button"
              className="jmt-btn jmt-btn--secondary jmt-btn--xs"
              onClick={onRestoreAll}
            >
              Restore All ({deletedColors.length})
            </button>
            <button
              type="button"
              className="jmt-btn jmt-btn--ghost jmt-btn--xs"
              onClick={onClearHistory}
            >
              Clear History
            </button>
          </div>
        )}
      </div>

      {deletedColors.length === 0 ? (
        <div className="jmt-deleted-empty">
          <p className="jmt-muted">
            No deleted colors yet. When you delete a color or group in the Color Generator, it will
            appear here so you can restore it at any time.
          </p>
        </div>
      ) : (
        <div className="jmt-deleted-list">
          {deletedColors.map((record) => {
            const cssVar = buildCssVarName(variablePrefix, record.token.name);
            const groupStillExists =
              activeGroupIds.has(record.groupId) ||
              activeGroupNames.has(record.groupName.trim().toLowerCase());
            const isPending = pendingTokenIds.has(record.token.id);
            const timeLabel = formatDeletedTimestamp(record.deletedAt);

            return (
              <div key={record.id} className="jmt-deleted-row">
                <div className="jmt-deleted-swatches">
                  <span
                    className="jmt-swatch-dot jmt-swatch-dot--lg"
                    style={{ backgroundColor: toPickerHex(record.token.value) }}
                    title={`Light color: ${record.token.value}`}
                  />
                  {record.token.darkMode.enabled && (
                    <span
                      className="jmt-dark-dot"
                      style={{ backgroundColor: toPickerHex(record.token.darkMode.value) }}
                      title={`Dark override: ${record.token.darkMode.value}`}
                    />
                  )}
                </div>

                <div className="jmt-deleted-info">
                  <div className="jmt-deleted-title-line">
                    <strong className="jmt-deleted-name">{record.token.name}</strong>
                    <code className="jmt-existing-chip-var">{cssVar}</code>
                    <span className="jmt-pill jmt-pill--subtle">
                      {record.groupName}
                      {!groupStillExists ? ' · will recreate group' : ''}
                    </span>
                    {isPending && (
                      <span
                        className="jmt-badge jmt-badge--warn"
                        title="Deleted in this session and not yet applied to MosaicBuilder"
                      >
                        Unapplied
                      </span>
                    )}
                  </div>

                  <div className="jmt-deleted-meta-line">
                    <span className="jmt-existing-chip-val">{record.token.value}</span>
                    <span>·</span>
                    <span>{record.token.format.toUpperCase()}</span>
                    <span>·</span>
                    <span>{summarizeTokenVariants(record)}</span>
                    {timeLabel && (
                      <>
                        <span>·</span>
                        <span>Deleted {timeLabel}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="jmt-deleted-row-actions">
                  <button
                    type="button"
                    className="jmt-btn jmt-btn--primary jmt-btn--xs"
                    onClick={() => onRestoreColor(record.id)}
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    className="jmt-icon-btn jmt-icon-btn--danger"
                    title={`Permanently remove ${record.token.name} from deleted history`}
                    aria-label={`Permanently remove ${record.token.name} from deleted history`}
                    onClick={() => onRemoveRecord(record.id)}
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
