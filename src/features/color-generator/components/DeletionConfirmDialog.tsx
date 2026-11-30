import React from 'react';
import type { DeletionHandlingChoice } from '../types';
import type { PendingDeletionAnalysis } from '../core';

interface DeletionConfirmDialogProps {
  open: boolean;
  analysis: PendingDeletionAnalysis;
  connectedToMosaic: boolean;
  choice: DeletionHandlingChoice;
  isApplying: boolean;
  restorableCount?: number;
  onChangeChoice: (choice: DeletionHandlingChoice) => void;
  onOpenDeletedColors?: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export const DeletionConfirmDialog: React.FC<DeletionConfirmDialogProps> = ({
  open,
  analysis,
  connectedToMosaic,
  choice,
  isApplying,
  restorableCount = 0,
  onChangeChoice,
  onOpenDeletedColors,
  onCancel,
  onConfirm,
}) => {
  if (!open || !analysis.hasDeletions) return null;

  const groupCount = analysis.deletedGroups.length;
  const tokenCount = analysis.deletedTokens.length;

  let heading = 'Deleted Colors Detected';
  if (groupCount > 0 && tokenCount > 0) {
    heading = 'Deleted Groups & Colors Detected';
  } else if (groupCount > 0) {
    heading = groupCount === 1 ? 'Deleted Group Detected' : 'Deleted Groups Detected';
  } else if (tokenCount === 1) {
    heading = 'Deleted Color Detected';
  }

  const stopPropagation = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    e.nativeEvent.stopPropagation();
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.target === e.currentTarget && !isApplying) {
      onCancel();
    }
  };

  const impactParts: string[] = [];
  if (analysis.matchingMosaicGroupCount > 0) {
    impactParts.push(
      `${analysis.matchingMosaicGroupCount} existing group${
        analysis.matchingMosaicGroupCount === 1 ? '' : 's'
      }`
    );
  }
  if (analysis.matchingMosaicVariableCount > 0) {
    impactParts.push(
      `${analysis.matchingMosaicVariableCount} existing color variable${
        analysis.matchingMosaicVariableCount === 1 ? '' : 's'
      }`
    );
  }

  return (
    <div
      className="jmt-confirm-backdrop"
      role="presentation"
      onPointerDown={stopPropagation}
      onMouseDown={stopPropagation}
      onClick={handleBackdropClick}
    >
      <div
        className="jmt-confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="jmt-deletion-dialog-title"
        aria-describedby="jmt-deletion-dialog-desc"
        onClick={stopPropagation}
      >
        <header className="jmt-confirm-header">
          <div className="jmt-confirm-title-row">
            <span className="jmt-confirm-icon" aria-hidden="true">
              !
            </span>
            <h3 id="jmt-deletion-dialog-title" className="jmt-confirm-title">
              {heading}
            </h3>
          </div>
          <button
            type="button"
            className="jmt-icon-btn"
            aria-label="Cancel deletion confirmation"
            disabled={isApplying}
            onClick={onCancel}
          >
            ×
          </button>
        </header>

        <div className="jmt-confirm-body">
          <p id="jmt-deletion-dialog-desc" className="jmt-confirm-desc">
            Choose what should happen to the corresponding existing color variables in Mosaic
            Builder before applying your changes.
          </p>

          <div className="jmt-confirm-deleted-box">
            {groupCount > 0 && (
              <div className="jmt-confirm-deleted-row">
                <span className="jmt-confirm-deleted-label">Deleted groups</span>
                <div className="jmt-confirm-chips">
                  {analysis.deletedGroups.map((g, idx) => (
                    <span
                      key={`${g.mosaicGroupId ?? g.name}-${idx}`}
                      className="jmt-confirm-chip"
                    >
                      {g.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {tokenCount > 0 && (
              <div className="jmt-confirm-deleted-row">
                <span className="jmt-confirm-deleted-label">Deleted colors</span>
                <div className="jmt-confirm-chips">
                  {analysis.deletedTokens.map((t) => (
                    <span key={`${t.groupId}-${t.tokenId}`} className="jmt-confirm-chip">
                      {t.name}
                      <span className="jmt-confirm-chip-group">({t.groupName})</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {connectedToMosaic && (
              <div className="jmt-confirm-impact">
                {impactParts.length > 0 ? (
                  <>
                    Matches <strong>{impactParts.join(' and ')}</strong> currently in Mosaic
                    Builder.
                  </>
                ) : (
                  <>No matching color variables were found in Mosaic Builder right now.</>
                )}
              </div>
            )}
          </div>

          <div
            className="jmt-confirm-options"
            role="radiogroup"
            aria-label="Deleted color variables handling"
          >
            <label
              className={`jmt-confirm-option ${
                choice === 'retain' ? 'jmt-confirm-option--selected' : ''
              }`}
            >
              <input
                type="radio"
                name="jmt-deletion-choice"
                value="retain"
                checked={choice === 'retain'}
                disabled={isApplying}
                onChange={() => onChangeChoice('retain')}
              />
              <div className="jmt-confirm-option-content">
                <div className="jmt-confirm-option-title">
                  <span>Retain existing color variables</span>
                  <span className="jmt-badge jmt-badge--info">Default</span>
                </div>
                <p className="jmt-confirm-option-desc">
                  Remove the deleted color or group from the Color Generator only. Existing color
                  variables in Mosaic Builder remain untouched.
                </p>
              </div>
            </label>

            <label
              className={`jmt-confirm-option ${
                choice === 'delete' ? 'jmt-confirm-option--danger-selected' : ''
              }`}
            >
              <input
                type="radio"
                name="jmt-deletion-choice"
                value="delete"
                checked={choice === 'delete'}
                disabled={isApplying}
                onChange={() => onChangeChoice('delete')}
              />
              <div className="jmt-confirm-option-content">
                <div className="jmt-confirm-option-title">
                  <span>Auto-delete existing color variables</span>
                </div>
                <p className="jmt-confirm-option-desc">
                  Delete the matching color variables and groups from Mosaic Builder when applying.
                </p>
              </div>
            </label>
          </div>
        </div>

        <footer className="jmt-confirm-footer">
          {restorableCount > 0 && onOpenDeletedColors && (
            <button
              type="button"
              className="jmt-btn jmt-btn--ghost jmt-confirm-restore-btn"
              disabled={isApplying}
              onClick={onOpenDeletedColors}
            >
              ↺ Restore Deleted ({restorableCount})
            </button>
          )}
          <button
            type="button"
            className="jmt-btn jmt-btn--secondary"
            disabled={isApplying}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`jmt-btn ${choice === 'delete' ? 'jmt-btn--danger' : 'jmt-btn--primary'}`}
            disabled={isApplying}
            onClick={onConfirm}
          >
            {isApplying
              ? 'Applying...'
              : choice === 'delete'
                ? 'Auto-Delete & Apply'
                : 'Retain & Apply'}
          </button>
        </footer>
      </div>
    </div>
  );
};
