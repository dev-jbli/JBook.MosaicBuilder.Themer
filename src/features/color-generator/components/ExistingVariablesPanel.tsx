import React, { useMemo } from 'react';
import type {
  ExistingMosaicCollectionSnapshot,
  ExistingMosaicVariable,
  GeneratedColorVariant,
} from '../types';
import { parseColor } from '../core';

interface ExistingVariablesPanelProps {
  snapshot: ExistingMosaicCollectionSnapshot;
  generatedVariants: GeneratedColorVariant[];
  conflictStrategy: 'update' | 'skip';
  onImportVariable: (variable: ExistingMosaicVariable) => void;
  onRefresh: () => void;
}

export const ExistingVariablesPanel: React.FC<ExistingVariablesPanelProps> = ({
  snapshot,
  generatedVariants,
  conflictStrategy,
  onImportVariable,
  onRefresh,
}) => {
  const generatedVarSet = useMemo(() => {
    const set = new Set<string>();
    for (const v of generatedVariants) {
      set.add(v.cssVarName.trim().toLowerCase());
    }
    return set;
  }, [generatedVariants]);

  const grouped = useMemo(() => {
    const map = new Map<string, ExistingMosaicVariable[]>();
    for (const variable of snapshot.variables) {
      const label = variable.groupName || 'Ungrouped';
      const list = map.get(label) ?? [];
      list.push(variable);
      map.set(label, list);
    }
    return Array.from(map.entries());
  }, [snapshot.variables]);

  if (!snapshot.connected) {
    return (
      <div className="jmt-existing-panel jmt-existing-panel--empty">
        <div className="jmt-existing-header">
          <span className="jmt-existing-title">Existing Mosaic Variables</span>
          <button type="button" className="jmt-btn jmt-btn--ghost jmt-btn--xs" onClick={onRefresh}>
            Reconnect
          </button>
        </div>
        <p className="jmt-muted">
          No live MosaicBuilder Color collection detected yet. Open the Style variables panel in Mosaic Editor and click Reconnect.
        </p>
      </div>
    );
  }

  return (
    <div className="jmt-existing-panel">
      <div className="jmt-existing-header">
        <div className="jmt-existing-title-row">
          <span className="jmt-existing-title">
            Existing Mosaic Variables ({snapshot.variables.length})
          </span>
          {snapshot.modes.length > 0 && (
            <span className="jmt-pill jmt-pill--subtle">
              Modes: {snapshot.modes.map((m) => m.name).join(', ')}
            </span>
          )}
        </div>
        <button type="button" className="jmt-btn jmt-btn--ghost jmt-btn--xs" onClick={onRefresh}>
          Refresh
        </button>
      </div>

      {snapshot.variables.length === 0 ? (
        <p className="jmt-muted">
          No color variables exist in Mosaic&apos;s {snapshot.collectionName ?? 'Color'} collection yet.
          Click <strong>Apply Now</strong> to create them automatically.
        </p>
      ) : (
        <div className="jmt-existing-groups">
          {grouped.map(([groupLabel, vars]) => (
            <div key={groupLabel} className="jmt-existing-group">
              <div className="jmt-existing-group-title">
                <span>{groupLabel}</span>
                <span className="jmt-muted">{vars.length}</span>
              </div>
              <div className="jmt-existing-chips">
                {vars.map((item) => {
                  const cssName = (item.customProperty || item.effectiveCssVarName || '').toLowerCase();
                  const isMatch = cssName !== '' && generatedVarSet.has(cssName);
                  const canImport = parseColor(item.value) !== null;

                  return (
                    <div
                      key={item.id}
                      className={`jmt-existing-chip ${isMatch ? 'jmt-existing-chip--match' : ''}`}
                      title={`${item.name} (${item.effectiveCssVarName || 'auto'}) = ${item.value}`}
                    >
                      <span
                        className="jmt-swatch-dot"
                        style={{ backgroundColor: item.value || 'transparent' }}
                      />
                      <span className="jmt-existing-chip-text">
                        <strong>{item.name}</strong>
                        <span className="jmt-existing-chip-val">{item.value || '—'}</span>
                        {item.effectiveCssVarName && (
                          <code className="jmt-existing-chip-var">{item.effectiveCssVarName}</code>
                        )}
                      </span>
                      {isMatch && (
                        <span
                          className={`jmt-badge ${
                            conflictStrategy === 'update' ? 'jmt-badge--warn' : 'jmt-badge--muted'
                          }`}
                        >
                          {conflictStrategy === 'update' ? 'Update' : 'Skip'}
                        </span>
                      )}
                      {canImport && (
                        <button
                          type="button"
                          className="jmt-btn jmt-btn--ghost jmt-btn--xxs"
                          title="Import into Generator as a base token"
                          onClick={() => onImportVariable(item)}
                        >
                          + Import
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
