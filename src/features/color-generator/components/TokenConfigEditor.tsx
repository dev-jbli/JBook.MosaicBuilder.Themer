import React from 'react';
import {
  TRANSPARENT_STOP_OPTIONS,
  type ColorOutputFormat,
  type ColorToken,
  type TransparentStop,
} from '../types';
import { buildCssVarName, buildUtilityClassName, parseColor, slugifyToken, toPickerHex } from '../core';

interface TokenConfigEditorProps {
  groupName: string;
  token: ColorToken | null;
  variablePrefix: string;
  classPrefix: string;
  onChangeToken: (updated: ColorToken) => void;
}

export const TokenConfigEditor: React.FC<TokenConfigEditorProps> = ({
  groupName,
  token,
  variablePrefix,
  classPrefix,
  onChangeToken,
}) => {
  if (!token) {
    return (
      <div className="jmt-token-editor jmt-token-editor--empty">
        <p className="jmt-muted">Select or add a color token on the left to configure its variants.</p>
      </div>
    );
  }

  const lightValid = parseColor(token.value) !== null;
  const darkValid = !token.darkMode.enabled || parseColor(token.darkMode.value) !== null;
  const slug = slugifyToken(token.name);
  const cssVarName = buildCssVarName(variablePrefix, slug);

  const toggleTransparentStop = (stop: TransparentStop) => {
    const exists = token.transparent.stops.includes(stop);
    const nextStops = exists
      ? token.transparent.stops.filter((s) => s !== stop)
      : [...token.transparent.stops, stop].sort((a, b) => a - b);

    onChangeToken({
      ...token,
      transparent: {
        ...token.transparent,
        stops: nextStops,
      },
    });
  };

  return (
    <section className="jmt-token-editor" aria-label="Color token configuration">
      <div className="jmt-section-header">
        <div>
          <span className="jmt-section-eyebrow">{groupName}</span>
          <h3 className="jmt-token-editor-heading">
            {token.name} <code className="jmt-code-chip">{cssVarName}</code>
          </h3>
        </div>
        <label className="jmt-switch-label">
          <input
            type="checkbox"
            checked={token.enabled}
            onChange={(e) => onChangeToken({ ...token, enabled: e.target.checked })}
          />
          <span>Enabled</span>
        </label>
      </div>

      {/* Name & Output Format */}
      <div className="jmt-field-grid jmt-field-grid--2">
        <label className="jmt-field">
          <span className="jmt-field-label">Token Name</span>
          <input
            type="text"
            className="jmt-input"
            value={token.name}
            placeholder="e.g. primary, bg-surface"
            onChange={(e) => onChangeToken({ ...token, name: e.target.value })}
          />
        </label>

        <label className="jmt-field">
          <span className="jmt-field-label">Output Format</span>
          <select
            className="jmt-select"
            value={token.format}
            onChange={(e) =>
              onChangeToken({ ...token, format: e.target.value as ColorOutputFormat })
            }
          >
            <option value="hsla">HSLA — hsla(h, s%, l%, a)</option>
            <option value="hex">HEX — #rrggbb / #rrggbbaa</option>
            <option value="rgb">RGB — rgb() / rgba()</option>
          </select>
        </label>
      </div>

      {/* Base Light Color */}
      <div className="jmt-field">
        <span className="jmt-field-label">Base Light Color (Hex, RGB, or HSL)</span>
        <div className="jmt-color-input-row">
          <input
            type="color"
            className="jmt-color-picker"
            value={toPickerHex(token.value)}
            onChange={(e) => onChangeToken({ ...token, value: e.target.value })}
            aria-label="Pick base light color"
          />
          <input
            type="text"
            className={`jmt-input ${!lightValid ? 'jmt-input--error' : ''}`}
            value={token.value}
            placeholder="#3b82f6, rgb(59, 130, 246), hsl(217, 91%, 60%)"
            onChange={(e) => onChangeToken({ ...token, value: e.target.value })}
          />
          {!lightValid && <span className="jmt-error-tag">Invalid color</span>}
        </div>
      </div>

      {/* Shades & Tints */}
      <div className="jmt-field-grid jmt-field-grid--2">
        <div className="jmt-subcard">
          <div className="jmt-subcard-header">
            <label className="jmt-switch-label">
              <input
                type="checkbox"
                checked={token.shades.enabled}
                onChange={(e) =>
                  onChangeToken({
                    ...token,
                    shades: { ...token.shades, enabled: e.target.checked },
                  })
                }
              />
              <strong>Shades (Darker)</strong>
            </label>
            <code className="jmt-muted">-d-1..{token.shades.count}</code>
          </div>
          {token.shades.enabled && (
            <div className="jmt-range-row">
              <input
                type="range"
                min={1}
                max={10}
                value={token.shades.count}
                onChange={(e) =>
                  onChangeToken({
                    ...token,
                    shades: { ...token.shades, count: Number(e.target.value) },
                  })
                }
              />
              <input
                type="number"
                className="jmt-input jmt-input--num"
                min={1}
                max={10}
                value={token.shades.count}
                onChange={(e) => {
                  const val = Math.min(10, Math.max(1, Number(e.target.value) || 1));
                  onChangeToken({
                    ...token,
                    shades: { ...token.shades, count: val },
                  });
                }}
              />
            </div>
          )}
        </div>

        <div className="jmt-subcard">
          <div className="jmt-subcard-header">
            <label className="jmt-switch-label">
              <input
                type="checkbox"
                checked={token.tints.enabled}
                onChange={(e) =>
                  onChangeToken({
                    ...token,
                    tints: { ...token.tints, enabled: e.target.checked },
                  })
                }
              />
              <strong>Tints (Lighter)</strong>
            </label>
            <code className="jmt-muted">-l-1..{token.tints.count}</code>
          </div>
          {token.tints.enabled && (
            <div className="jmt-range-row">
              <input
                type="range"
                min={1}
                max={10}
                value={token.tints.count}
                onChange={(e) =>
                  onChangeToken({
                    ...token,
                    tints: { ...token.tints, count: Number(e.target.value) },
                  })
                }
              />
              <input
                type="number"
                className="jmt-input jmt-input--num"
                min={1}
                max={10}
                value={token.tints.count}
                onChange={(e) => {
                  const val = Math.min(10, Math.max(1, Number(e.target.value) || 1));
                  onChangeToken({
                    ...token,
                    tints: { ...token.tints, count: val },
                  });
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Transparent Variants */}
      <div className="jmt-subcard">
        <div className="jmt-subcard-header">
          <label className="jmt-switch-label">
            <input
              type="checkbox"
              checked={token.transparent.enabled}
              onChange={(e) =>
                onChangeToken({
                  ...token,
                  transparent: { ...token.transparent, enabled: e.target.checked },
                })
              }
            />
            <strong>Transparent Variants</strong>
          </label>
          <code className="jmt-muted">{cssVarName}-{'{percent}'}</code>
        </div>

        {token.transparent.enabled && (
          <div className="jmt-stop-pills">
            {TRANSPARENT_STOP_OPTIONS.map((stop) => {
              const active = token.transparent.stops.includes(stop);
              return (
                <button
                  key={stop}
                  type="button"
                  className={`jmt-stop-pill ${active ? 'jmt-stop-pill--active' : ''}`}
                  onClick={() => toggleTransparentStop(stop)}
                >
                  {stop}%
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Dark Mode Override */}
      <div className="jmt-subcard">
        <div className="jmt-subcard-header">
          <label className="jmt-switch-label">
            <input
              type="checkbox"
              checked={token.darkMode.enabled}
              onChange={(e) =>
                onChangeToken({
                  ...token,
                  darkMode: { ...token.darkMode, enabled: e.target.checked },
                })
              }
            />
            <strong>Dark Mode Override</strong>
          </label>
          <span className="jmt-muted">Auto-generates dark shades, tints &amp; alphas</span>
        </div>

        {token.darkMode.enabled && (
          <div className="jmt-color-input-row">
            <input
              type="color"
              className="jmt-color-picker"
              value={toPickerHex(token.darkMode.value)}
              onChange={(e) =>
                onChangeToken({
                  ...token,
                  darkMode: { ...token.darkMode, value: e.target.value },
                })
              }
              aria-label="Pick dark mode override color"
            />
            <input
              type="text"
              className={`jmt-input ${!darkValid ? 'jmt-input--error' : ''}`}
              value={token.darkMode.value}
              placeholder="Dark mode Hex, RGB, or HSL"
              onChange={(e) =>
                onChangeToken({
                  ...token,
                  darkMode: { ...token.darkMode, value: e.target.value },
                })
              }
            />
            {!darkValid && <span className="jmt-error-tag">Invalid color</span>}
          </div>
        )}
      </div>

      {/* Utility Classes */}
      <div className="jmt-subcard">
        <div className="jmt-subcard-header">
          <strong>Utility Classes</strong>
          <label className="jmt-switch-label jmt-switch-label--sm">
            <input
              type="checkbox"
              checked={token.utilities.includeVariants}
              onChange={(e) =>
                onChangeToken({
                  ...token,
                  utilities: { ...token.utilities, includeVariants: e.target.checked },
                })
              }
            />
            <span>Include shades, tints &amp; transparent</span>
          </label>
        </div>

        <div className="jmt-utility-toggles">
          <label className="jmt-check-pill">
            <input
              type="checkbox"
              checked={token.utilities.bg}
              onChange={(e) =>
                onChangeToken({
                  ...token,
                  utilities: { ...token.utilities, bg: e.target.checked },
                })
              }
            />
            <code>.{buildUtilityClassName(classPrefix, 'bg', slug)}</code>
          </label>
          <label className="jmt-check-pill">
            <input
              type="checkbox"
              checked={token.utilities.text}
              onChange={(e) =>
                onChangeToken({
                  ...token,
                  utilities: { ...token.utilities, text: e.target.checked },
                })
              }
            />
            <code>.{buildUtilityClassName(classPrefix, 'text', slug)}</code>
          </label>
          <label className="jmt-check-pill">
            <input
              type="checkbox"
              checked={token.utilities.border}
              onChange={(e) =>
                onChangeToken({
                  ...token,
                  utilities: { ...token.utilities, border: e.target.checked },
                })
              }
            />
            <code>.{buildUtilityClassName(classPrefix, 'border', slug)}</code>
          </label>
        </div>
      </div>
    </section>
  );
};
