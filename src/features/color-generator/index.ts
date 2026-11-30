import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { MosaicBuilderThemerFeature } from '../registry';
import { isColorCollectionActive } from './bridge/mosaicBridge';
import { ColorGeneratorDialog } from './components/ColorGeneratorDialog';
import './styles/color-generator.css';

const ADD_CONTAINER_SELECTOR =
  '.M--root_sidebar__collection_variables_add_variable_button_container';
const TRIGGER_ATTR = 'data-jmt-color-generator-trigger';
const PORTAL_ID = 'jbook-mosaicbuilder-themer-color-dialog-root';

/**
 * SVG icon representing color palette / color variable generator.
 */
const COLOR_GENERATOR_ICON_SVG = `
<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <circle cx="5.2" cy="5.4" r="2.7" fill="#60A5FA"/>
  <circle cx="10.8" cy="5.4" r="2.7" fill="#C084FC"/>
  <circle cx="8" cy="10.4" r="2.7" fill="#34D399"/>
  <path d="M13.2 10.6L13.7 12L15.1 12.5L13.7 13L13.2 14.4L12.7 13L11.3 12.5L12.7 12L13.2 10.6Z" fill="currentColor"/>
</svg>
`;

class DialogErrorBoundary extends React.Component<
  { onClose: () => void; children?: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { onClose: () => void; children?: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return React.createElement(
        'div',
        { className: 'jmt-dialog-backdrop' },
        React.createElement(
          'div',
          { className: 'jmt-dialog', style: { maxWidth: '480px', height: 'auto', padding: '18px' } },
          React.createElement('h3', { style: { margin: '0 0 8px' } }, 'Color Variable Generator Error'),
          React.createElement(
            'p',
            { className: 'jmt-muted', style: { margin: '0 0 14px' } },
            this.state.error.message
          ),
          React.createElement(
            'button',
            {
              type: 'button',
              className: 'jmt-btn jmt-btn--primary',
              onClick: () => {
                this.setState({ error: null });
                this.props.onClose();
              },
            },
            'Close'
          )
        )
      );
    }

    return this.props.children;
  }
}

export const colorGeneratorFeature: MosaicBuilderThemerFeature = {
  id: 'color-generator',
  title: 'Color Variable Generator',
  mount() {
    let dialogOpen = false;
    let portalEl: HTMLDivElement | null = null;
    let reactRoot: Root | null = null;

    const ensurePortalMounted = () => {
      if (!portalEl) {
        portalEl = document.createElement('div');
        portalEl.id = PORTAL_ID;

        // Stop native DOM events on the portal root so MosaicBuilder's window pointerdown/keydown
        // listeners never auto-close the Style variables sidebar or hijack keyboard input.
        const stopNative = (e: Event) => {
          e.stopPropagation();
        };
        portalEl.addEventListener('pointerdown', stopNative);
        portalEl.addEventListener('mousedown', stopNative);
        portalEl.addEventListener('keydown', stopNative);

        document.body.appendChild(portalEl);
        reactRoot = createRoot(portalEl);
      } else if (!portalEl.isConnected) {
        document.body.appendChild(portalEl);
      }
    };

    const renderDialog = () => {
      ensurePortalMounted();

      const handleClose = () => {
        dialogOpen = false;
        renderDialog();
      };

      reactRoot?.render(
        React.createElement(
          DialogErrorBoundary,
          { onClose: handleClose },
          React.createElement(ColorGeneratorDialog, {
            open: dialogOpen,
            onClose: handleClose,
          })
        )
      );
    };

    const syncTriggerVisibility = (button: HTMLButtonElement) => {
      const show = isColorCollectionActive(document);
      button.classList.toggle('jmt-color-gen-trigger--hidden', !show);
    };

    const ensureTriggerInjected = () => {
      const containers = document.querySelectorAll<HTMLElement>(ADD_CONTAINER_SELECTOR);
      containers.forEach((container) => {
        container.classList.add('jmt-variables-add-row');

        let button = container.querySelector<HTMLButtonElement>(`button[${TRIGGER_ATTR}]`);
        if (!button) {
          button = document.createElement('button');
          button.type = 'button';
          button.setAttribute(TRIGGER_ATTR, 'true');
          button.className = 'jmt-color-gen-trigger';
          button.title = 'Color Variable Generator (JBook.MosaicBuilder.Themer)';
          button.setAttribute('aria-label', 'Open Color Variable Generator');
          button.innerHTML = COLOR_GENERATOR_ICON_SVG;

          // Prevent Mosaic's sidebar/canvas handlers from intercepting pointerdown
          button.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
          });

          button.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dialogOpen = !dialogOpen;
            renderDialog();
          });

          container.appendChild(button);
        }

        syncTriggerVisibility(button);
      });
    };

    // Initial scan + observe dynamic Mosaic Editor sidebar mounts & collection switches
    ensureTriggerInjected();

    const observer = new MutationObserver(() => {
      ensureTriggerInjected();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      document
        .querySelectorAll(`button[${TRIGGER_ATTR}]`)
        .forEach((btn) => btn.remove());
      if (reactRoot) {
        reactRoot.unmount();
        reactRoot = null;
      }
      if (portalEl) {
        portalEl.remove();
        portalEl = null;
      }
    };
  },
};
