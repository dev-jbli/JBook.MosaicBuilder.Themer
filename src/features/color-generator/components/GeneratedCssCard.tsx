import React, { useState } from 'react';
import type { GeneratedColorBundle } from '../types';

interface GeneratedCssCardProps {
  bundle: GeneratedColorBundle;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB`;
}

export const GeneratedCssCard: React.FC<GeneratedCssCardProps> = ({ bundle }) => {
  const [cssMode, setCssMode] = useState<'full' | 'vars'>('full');
  const [formatMode, setFormatMode] = useState<'readable' | 'minified'>('readable');
  const [copied, setCopied] = useState(false);

  const activeCss =
    cssMode === 'full'
      ? formatMode === 'readable'
        ? bundle.fullReadableCss
        : bundle.fullMinifiedCss
      : formatMode === 'readable'
        ? bundle.varsOnlyReadableCss
        : bundle.varsOnlyMinifiedCss;

  const activeRuleCount =
    cssMode === 'full' ? bundle.metadata.fullRuleCount : bundle.metadata.varsOnlyRuleCount;
  const rawBytes =
    cssMode === 'full' ? bundle.metadata.fullRawBytes : bundle.metadata.varsOnlyRawBytes;
  const minBytes =
    cssMode === 'full' ? bundle.metadata.fullMinifiedBytes : bundle.metadata.varsOnlyMinifiedBytes;

  const handleCopyCss = async () => {
    try {
      await navigator.clipboard.writeText(activeCss);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = activeCss;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadCss = () => {
    const filename = formatMode === 'minified' ? 'theme-colors.min.css' : 'theme-colors.css';
    const blob = new Blob([activeCss], { type: 'text/css;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="jmt-card jmt-css-card" aria-label="Colors Generated CSS">
      <div className="jmt-card-header">
        <div>
          <h4 className="jmt-card-title">Colors Generated CSS</h4>
          <div className="jmt-css-stats">
            <span>
              <strong>{bundle.metadata.variableCount}</strong> vars
              {bundle.metadata.darkVariableCount > 0 && (
                <> (+{bundle.metadata.darkVariableCount} dark)</>
              )}
            </span>
            <span>·</span>
            <span>
              <strong>{activeRuleCount}</strong> rules
            </span>
            <span>·</span>
            <span>
              Raw <strong>{formatBytes(rawBytes)}</strong>
            </span>
            <span>·</span>
            <span>
              Min <strong>{formatBytes(minBytes)}</strong>
            </span>
          </div>
        </div>

        <div className="jmt-card-controls">
          <div className="jmt-segmented" role="group" aria-label="CSS scope">
            <button
              type="button"
              className={cssMode === 'full' ? 'is-active' : ''}
              onClick={() => setCssMode('full')}
            >
              Full CSS
            </button>
            <button
              type="button"
              className={cssMode === 'vars' ? 'is-active' : ''}
              onClick={() => setCssMode('vars')}
            >
              Vars Only
            </button>
          </div>

          <div className="jmt-segmented" role="group" aria-label="CSS formatting">
            <button
              type="button"
              className={formatMode === 'readable' ? 'is-active' : ''}
              onClick={() => setFormatMode('readable')}
            >
              Readable
            </button>
            <button
              type="button"
              className={formatMode === 'minified' ? 'is-active' : ''}
              onClick={() => setFormatMode('minified')}
            >
              Minified
            </button>
          </div>
        </div>
      </div>

      <div className="jmt-css-toolbar">
        <span className="jmt-muted">
          {formatMode === 'minified' ? 'theme-colors.min.css' : 'theme-colors.css'}
        </span>
        <div className="jmt-css-actions">
          <button type="button" className="jmt-btn jmt-btn--secondary jmt-btn--xs" onClick={handleCopyCss}>
            {copied ? '✓ Copied CSS' : 'Copy CSS'}
          </button>
          <button type="button" className="jmt-btn jmt-btn--secondary jmt-btn--xs" onClick={handleDownloadCss}>
            Download .css
          </button>
        </div>
      </div>

      <pre className="jmt-css-code">
        <code>{activeCss || '/* Enable at least one color token to generate CSS */'}</code>
      </pre>
    </section>
  );
};
