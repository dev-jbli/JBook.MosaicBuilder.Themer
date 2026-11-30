import React, { useMemo, useState } from 'react';
import type { GeneratedColorVariant, RgbaColor } from '../types';
import { evaluateContrast } from '../core';

interface SwatchPreviewCardProps {
  variants: GeneratedColorVariant[];
  selectedTokenId: string | null;
}

const LIGHT_SURFACE: RgbaColor = { r: 255, g: 255, b: 255, a: 1 };
const DARK_SURFACE: RgbaColor = { r: 15, g: 23, b: 42, a: 1 };

export const SwatchPreviewCard: React.FC<SwatchPreviewCardProps> = ({
  variants,
  selectedTokenId,
}) => {
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark'>('light');
  const [scope, setScope] = useState<'selected' | 'all'>('selected');
  const [copiedVar, setCopiedVar] = useState<string | null>(null);

  const surfaceRgba = previewTheme === 'light' ? LIGHT_SURFACE : DARK_SURFACE;

  const groupedByToken = useMemo(() => {
    const filtered =
      scope === 'selected' && selectedTokenId
        ? variants.filter((v) => v.tokenId === selectedTokenId)
        : variants;

    const map = new Map<
      string,
      {
        tokenName: string;
        groupName: string;
        base: GeneratedColorVariant | null;
        shades: GeneratedColorVariant[];
        tints: GeneratedColorVariant[];
        transparents: GeneratedColorVariant[];
      }
    >();

    for (const variant of filtered) {
      let bucket = map.get(variant.tokenId);
      if (!bucket) {
        bucket = {
          tokenName: variant.tokenName,
          groupName: variant.groupName,
          base: null,
          shades: [],
          tints: [],
          transparents: [],
        };
        map.set(variant.tokenId, bucket);
      }

      if (variant.kind === 'base') bucket.base = variant;
      else if (variant.kind === 'shade') bucket.shades.push(variant);
      else if (variant.kind === 'tint') bucket.tints.push(variant);
      else if (variant.kind === 'transparent') bucket.transparents.push(variant);
    }

    return Array.from(map.entries());
  }, [variants, scope, selectedTokenId]);

  const handleCopySwatch = async (variant: GeneratedColorVariant) => {
    const value =
      previewTheme === 'dark' && variant.darkValue !== null ? variant.darkValue : variant.lightValue;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Fallback copy for restricted iframe contexts
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopiedVar(variant.cssVarName);
    window.setTimeout(() => {
      setCopiedVar((prev) => (prev === variant.cssVarName ? null : prev));
    }, 1400);
  };

  const renderSwatch = (variant: GeneratedColorVariant) => {
    const isDarkActive = previewTheme === 'dark' && variant.darkValue !== null;
    const displayValue = isDarkActive && variant.darkValue ? variant.darkValue : variant.lightValue;
    const displayRgba = isDarkActive && variant.darkRgba ? variant.darkRgba : variant.lightRgba;
    const isOpaque = variant.kind !== 'transparent' && displayRgba.a >= 0.99;
    const contrast = isOpaque ? evaluateContrast(displayRgba, surfaceRgba) : null;
    const isCopied = copiedVar === variant.cssVarName;

    return (
      <button
        key={variant.cssVarName}
        type="button"
        className={`jmt-swatch-card ${isCopied ? 'jmt-swatch-card--copied' : ''}`}
        onClick={() => handleCopySwatch(variant)}
        title={`Click to copy: ${displayValue} (${variant.cssVarName})`}
      >
        <div
          className={`jmt-swatch-fill ${
            variant.kind === 'transparent' ? 'jmt-swatch-fill--checker' : ''
          }`}
        >
          <div className="jmt-swatch-color-layer" style={{ backgroundColor: displayValue }}>
            <span
              className="jmt-swatch-label"
              style={{
                color: isOpaque && contrast ? contrast.bestTextColor : undefined,
              }}
            >
              {isCopied ? 'Copied!' : variant.label}
            </span>
            {contrast && (
              <span
                className={`jmt-wcag-pill jmt-wcag-pill--${contrast.level
                  .toLowerCase()
                  .replace(/\s+/g, '-')}`}
                title={`Contrast vs ${previewTheme} surface: ${contrast.ratio}:1 (${contrast.level})`}
              >
                {contrast.ratio}:1 {contrast.level === 'AA Large' ? 'AA+' : contrast.level}
              </span>
            )}
          </div>
        </div>
        <div className="jmt-swatch-meta">
          <code className="jmt-swatch-var">{variant.cssVarName}</code>
          <span className="jmt-swatch-val">{displayValue}</span>
        </div>
      </button>
    );
  };

  return (
    <section className="jmt-card jmt-preview-card" aria-label="Live interactive swatch preview">
      <div className="jmt-card-header">
        <div>
          <h4 className="jmt-card-title">Live Swatch Preview</h4>
          <span className="jmt-muted">Click any swatch to copy its formatted CSS color value</span>
        </div>

        <div className="jmt-card-controls">
          <div className="jmt-segmented" role="group" aria-label="Preview scope">
            <button
              type="button"
              className={scope === 'selected' ? 'is-active' : ''}
              onClick={() => setScope('selected')}
            >
              Selected
            </button>
            <button
              type="button"
              className={scope === 'all' ? 'is-active' : ''}
              onClick={() => setScope('all')}
            >
              All ({variants.length})
            </button>
          </div>

          <div className="jmt-segmented" role="group" aria-label="Surface theme preview">
            <button
              type="button"
              className={previewTheme === 'light' ? 'is-active' : ''}
              onClick={() => setPreviewTheme('light')}
            >
              Light
            </button>
            <button
              type="button"
              className={previewTheme === 'dark' ? 'is-active' : ''}
              onClick={() => setPreviewTheme('dark')}
            >
              Dark
            </button>
          </div>
        </div>
      </div>

      <div
        className={`jmt-preview-surface ${
          previewTheme === 'dark' ? 'jmt-preview-surface--dark' : 'jmt-preview-surface--light'
        }`}
      >
        {groupedByToken.length === 0 ? (
          <p className="jmt-preview-empty">Enable at least one color token to preview swatches.</p>
        ) : (
          groupedByToken.map(([tokenId, group]) => (
            <div key={tokenId} className="jmt-preview-token-block">
              <div className="jmt-preview-token-title">
                <strong>{group.tokenName}</strong>
                <span>{group.groupName}</span>
              </div>

              {group.base && (
                <div className="jmt-swatch-row">
                  <span className="jmt-swatch-row-label">Base</span>
                  <div className="jmt-swatch-grid jmt-swatch-grid--base">
                    {renderSwatch(group.base)}
                  </div>
                </div>
              )}

              {group.shades.length > 0 && (
                <div className="jmt-swatch-row">
                  <span className="jmt-swatch-row-label">Shades</span>
                  <div className="jmt-swatch-grid">{group.shades.map(renderSwatch)}</div>
                </div>
              )}

              {group.tints.length > 0 && (
                <div className="jmt-swatch-row">
                  <span className="jmt-swatch-row-label">Tints</span>
                  <div className="jmt-swatch-grid">{group.tints.map(renderSwatch)}</div>
                </div>
              )}

              {group.transparents.length > 0 && (
                <div className="jmt-swatch-row">
                  <span className="jmt-swatch-row-label">Alpha</span>
                  <div className="jmt-swatch-grid">{group.transparents.map(renderSwatch)}</div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
};
