import React, { useState } from 'react';
import type { ColorGroup } from '../types';
import { buildCssVarName, toPickerHex } from '../core';

interface GroupSidebarProps {
  groups: ColorGroup[];
  variablePrefix: string;
  selectedGroupId: string;
  selectedTokenId: string;
  deletedCount: number;
  onSelectToken: (groupId: string, tokenId: string) => void;
  onAddGroup: (name: string) => void;
  onRenameGroup: (groupId: string, name: string) => void;
  onToggleGroup: (groupId: string, enabled: boolean) => void;
  onDeleteGroup: (groupId: string) => void;
  onAddToken: (groupId: string) => void;
  onToggleToken: (groupId: string, tokenId: string, enabled: boolean) => void;
  onDeleteToken: (groupId: string, tokenId: string) => void;
  onOpenDeletedColors: () => void;
}

export const GroupSidebar: React.FC<GroupSidebarProps> = ({
  groups,
  variablePrefix,
  selectedGroupId,
  selectedTokenId,
  deletedCount,
  onSelectToken,
  onAddGroup,
  onRenameGroup,
  onToggleGroup,
  onDeleteGroup,
  onAddToken,
  onToggleToken,
  onDeleteToken,
  onOpenDeletedColors,
}) => {
  const [newGroupName, setNewGroupName] = useState('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState('');

  const handleAddGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    onAddGroup(trimmed);
    setNewGroupName('');
  };

  const commitRename = (groupId: string) => {
    const trimmed = editingGroupName.trim();
    if (trimmed) {
      onRenameGroup(groupId, trimmed);
    }
    setEditingGroupId(null);
  };

  return (
    <aside className="jmt-groups-sidebar" aria-label="Color groups and tokens">
      <div className="jmt-section-header">
        <span className="jmt-section-title">Color Groups</span>
        <span className="jmt-muted">{groups.length}</span>
      </div>

      <div className="jmt-groups-list">
        {groups.map((group) => (
          <div
            key={group.id}
            className={`jmt-group-block ${!group.enabled ? 'jmt-group-block--disabled' : ''}`}
          >
            <div className="jmt-group-row">
              <input
                type="checkbox"
                checked={group.enabled}
                onChange={(e) => onToggleGroup(group.id, e.target.checked)}
                title={`Enable or disable ${group.name} group`}
              />

              {editingGroupId === group.id ? (
                <input
                  type="text"
                  className="jmt-input jmt-input--inline"
                  value={editingGroupName}
                  autoFocus
                  onChange={(e) => setEditingGroupName(e.target.value)}
                  onBlur={() => commitRename(group.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename(group.id);
                    if (e.key === 'Escape') setEditingGroupId(null);
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="jmt-group-name-btn"
                  title="Double-click to rename group"
                  onDoubleClick={() => {
                    setEditingGroupId(group.id);
                    setEditingGroupName(group.name);
                  }}
                  onClick={() => {
                    if (group.tokens[0]) {
                      onSelectToken(group.id, group.tokens[0].id);
                    }
                  }}
                >
                  {group.name}
                </button>
              )}

              <div className="jmt-group-actions">
                <button
                  type="button"
                  className="jmt-icon-btn"
                  title={`Rename ${group.name}`}
                  onClick={() => {
                    setEditingGroupId(group.id);
                    setEditingGroupName(group.name);
                  }}
                >
                  ✎
                </button>
                <button
                  type="button"
                  className="jmt-icon-btn"
                  title={`Add color token to ${group.name}`}
                  onClick={() => onAddToken(group.id)}
                >
                  +
                </button>
                <button
                  type="button"
                  className="jmt-icon-btn jmt-icon-btn--danger"
                  title={`Delete ${group.name} group`}
                  onClick={() => onDeleteGroup(group.id)}
                >
                  ×
                </button>
              </div>
            </div>

            <div className="jmt-token-list">
              {group.tokens.map((token) => {
                const isSelected = group.id === selectedGroupId && token.id === selectedTokenId;
                const cssVar = buildCssVarName(variablePrefix, token.name);

                return (
                  <div
                    key={token.id}
                    className={`jmt-token-item ${isSelected ? 'jmt-token-item--selected' : ''} ${
                      !token.enabled ? 'jmt-token-item--disabled' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={token.enabled}
                      onChange={(e) => onToggleToken(group.id, token.id, e.target.checked)}
                      title={`Enable or disable ${token.name}`}
                    />
                    <button
                      type="button"
                      className="jmt-token-select-btn"
                      onClick={() => onSelectToken(group.id, token.id)}
                    >
                      <span
                        className="jmt-swatch-dot"
                        style={{ backgroundColor: toPickerHex(token.value) }}
                      />
                      <span className="jmt-token-labels">
                        <span className="jmt-token-name">{token.name}</span>
                        <code className="jmt-token-slug">{cssVar}</code>
                      </span>
                    </button>
                    {token.darkMode.enabled && (
                      <span
                        className="jmt-dark-dot"
                        title={`Dark override: ${token.darkMode.value}`}
                        style={{ backgroundColor: toPickerHex(token.darkMode.value) }}
                      />
                    )}
                    <button
                      type="button"
                      className="jmt-icon-btn jmt-icon-btn--danger"
                      title={`Delete ${token.name}`}
                      onClick={() => onDeleteToken(group.id, token.id)}
                    >
                      ×
                    </button>
                  </div>
                );
              })}

              {group.tokens.length === 0 && (
                <button
                  type="button"
                  className="jmt-btn jmt-btn--ghost jmt-btn--xs jmt-full-width"
                  onClick={() => onAddToken(group.id)}
                >
                  + Add color token
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {deletedCount > 0 && (
        <div className="jmt-restore-bar">
          <button
            type="button"
            className="jmt-restore-bar-btn"
            onClick={onOpenDeletedColors}
            title="View and restore deleted colors"
          >
            <span>↺ Restore Deleted</span>
            <span className="jmt-tab-count">{deletedCount}</span>
          </button>
        </div>
      )}

      <form className="jmt-add-group-form" onSubmit={handleAddGroupSubmit}>
        <input
          type="text"
          className="jmt-input"
          placeholder="New group name..."
          value={newGroupName}
          onChange={(e) => setNewGroupName(e.target.value)}
        />
        <button type="submit" className="jmt-btn jmt-btn--secondary jmt-btn--sm">
          Add
        </button>
      </form>
    </aside>
  );
};
