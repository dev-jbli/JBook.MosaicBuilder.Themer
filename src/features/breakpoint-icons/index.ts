import type { MosaicBuilderThemerFeature } from '../registry';
import {
  discoverBreakpointsManager,
  getOrderedBreakpoints,
  subscribeBreakpointsManager,
  switchBreakpoint,
  type MosaicBreakpoint,
  type MosaicBreakpointsManager,
  type MosaicDocument,
  type MosaicTooltipHandle,
} from './bridge/breakpointsBridge';
import './styles/breakpoint-icons.css';

export const DEFAULT_BREAKPOINT_BTN_SELECTOR = '.M--root_topbar_breakpoints_settings_button';
export const BREAKPOINT_ICONS_CONTAINER_ATTR = 'data-jmt-breakpoint-icons';
export const BREAKPOINT_ICON_BTN_ATTR = 'data-jmt-breakpoint-id';

const RETRY_INTERVAL_MS = 150;
const MAX_RETRY_ATTEMPTS = 80;

interface RenderedBreakpointButton {
  id: string;
  button: HTMLButtonElement;
  iconKey: string;
  tooltip: MosaicTooltipHandle | null;
}

function createBreakpointIconNode(bp: MosaicBreakpoint): Node | null {
  try {
    if (typeof bp.icon24 === 'function') {
      const node = bp.icon24();
      if (node) return node;
    }
  } catch {
    // Fall back to 16px icon if icon24 fails
  }

  try {
    if (typeof bp.icon === 'function') {
      const node = bp.icon();
      if (node) return node;
    }
  } catch {
    // Ignore icon factory failure
  }

  return null;
}

export interface MountBreakpointIconsOptions {
  doc?: Document;
}

export function mountBreakpointIcons(options: MountBreakpointIconsOptions = {}): () => void {
  const doc = (options.doc ?? document) as MosaicDocument;

  let container: HTMLDivElement | null = null;
  let boundDefaultButton: Element | null = null;
  let boundManager: MosaicBreakpointsManager | null = null;
  let unsubscribeManager: (() => void) | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryCount = 0;
  let scheduledSync = false;
  let disposed = false;

  const renderedButtons = new Map<string, RenderedBreakpointButton>();

  const clearRetryTimer = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const detachManager = () => {
    if (unsubscribeManager) {
      unsubscribeManager();
      unsubscribeManager = null;
    }
    boundManager = null;
  };

  const removeContainer = () => {
    renderedButtons.clear();
    if (container) {
      container.remove();
      container = null;
    }
    boundDefaultButton = null;
  };

  const syncActiveState = () => {
    if (!boundManager) return;
    const activeId = boundManager.currentBreakpointID;
    for (const entry of renderedButtons.values()) {
      const isActive = entry.id === activeId;
      entry.button.classList.toggle('M--button--active', isActive);
      entry.button.classList.toggle('jmt-breakpoint-icon-btn--active', isActive);
      entry.button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  };

  const createButtonEntry = (bp: MosaicBreakpoint): RenderedBreakpointButton => {
    const label = bp.name?.trim() || bp.id;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'M--button M--button--naked M--button--icon-36 jmt-breakpoint-icon-btn';
    button.setAttribute(BREAKPOINT_ICON_BTN_ATTR, bp.id);
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', 'false');

    const iconNode = createBreakpointIconNode(bp);
    if (iconNode) {
      button.appendChild(iconNode);
    } else {
      button.textContent = label.slice(0, 1).toUpperCase();
    }

    let tooltip: MosaicTooltipHandle | null = null;
    if (doc.tooltipManager && typeof doc.tooltipManager.createTooltipPointerOver === 'function') {
      tooltip = doc.tooltipManager.createTooltipPointerOver(button);
      tooltip.label = label;
      button.removeAttribute('title');
    } else {
      button.title = label;
    }

    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!boundManager) return;
      switchBreakpoint(boundManager, bp.id);
      syncActiveState();
    });

    return {
      id: bp.id,
      button,
      iconKey: bp.iconName ?? '',
      tooltip,
    };
  };

  const renderBreakpoints = () => {
    if (disposed || !boundManager || !boundDefaultButton || !boundDefaultButton.parentElement) {
      return;
    }

    const breakpoints = getOrderedBreakpoints(boundManager);
    if (breakpoints.length === 0) {
      return;
    }

    if (!container) {
      container = doc.createElement('div');
      container.className = 'jmt-breakpoint-icons';
      container.setAttribute(BREAKPOINT_ICONS_CONTAINER_ATTR, 'true');
      container.setAttribute('role', 'group');
      container.setAttribute('aria-label', 'Breakpoints');
    }

    const parent = boundDefaultButton.parentElement;
    if (container.parentElement !== parent || container.nextElementSibling !== boundDefaultButton) {
      parent.insertBefore(container, boundDefaultButton);
    }

    const activeIds = new Set<string>();
    for (const bp of breakpoints) {
      activeIds.add(bp.id);
      const label = bp.name?.trim() || bp.id;
      const iconKey = bp.iconName ?? '';
      let entry = renderedButtons.get(bp.id);

      if (!entry) {
        entry = createButtonEntry(bp);
        renderedButtons.set(bp.id, entry);
      } else {
        // Update label/tooltip in place if breakpoint was renamed
        if (entry.button.getAttribute('aria-label') !== label) {
          entry.button.setAttribute('aria-label', label);
        }
        if (entry.tooltip) {
          if (entry.tooltip.label !== label) {
            entry.tooltip.label = label;
          }
          entry.button.removeAttribute('title');
        } else if (doc.tooltipManager && typeof doc.tooltipManager.createTooltipPointerOver === 'function') {
          entry.tooltip = doc.tooltipManager.createTooltipPointerOver(entry.button);
          entry.tooltip.label = label;
          entry.button.removeAttribute('title');
        } else if (entry.button.title !== label) {
          entry.button.title = label;
        }

        // Update icon SVG if the user changed the breakpoint's icon
        if (entry.iconKey !== iconKey) {
          entry.iconKey = iconKey;
          entry.button.innerHTML = '';
          const iconNode = createBreakpointIconNode(bp);
          if (iconNode) {
            entry.button.appendChild(iconNode);
          } else {
            entry.button.textContent = label.slice(0, 1).toUpperCase();
          }
        }
      }
    }

    // Remove buttons for breakpoints that were deleted
    for (const [id, entry] of renderedButtons.entries()) {
      if (!activeIds.has(id)) {
        entry.button.remove();
        renderedButtons.delete(id);
      }
    }

    // Ensure DOM order matches MosaicBuilder's breakpoint order without disrupting unchanged nodes
    breakpoints.forEach((bp, index) => {
      const entry = renderedButtons.get(bp.id);
      if (!entry || !container) return;
      const currentChildAtIndex = container.children[index];
      if (currentChildAtIndex !== entry.button) {
        container.insertBefore(entry.button, currentChildAtIndex ?? null);
      }
    });

    syncActiveState();
  };

  const scheduleRetry = () => {
    if (disposed || retryTimer !== null || retryCount >= MAX_RETRY_ATTEMPTS) {
      return;
    }
    retryCount += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      ensureMounted();
    }, RETRY_INTERVAL_MS);
  };

  const ensureMounted = () => {
    if (disposed) return;

    const defaultButton = doc.querySelector(DEFAULT_BREAKPOINT_BTN_SELECTOR);
    if (!defaultButton || !defaultButton.parentElement) {
      if (boundDefaultButton) {
        detachManager();
        removeContainer();
      }
      return;
    }

    const manager = discoverBreakpointsManager(doc, defaultButton);
    if (!manager) {
      scheduleRetry();
      return;
    }

    const breakpoints = getOrderedBreakpoints(manager);
    if (breakpoints.length === 0) {
      scheduleRetry();
      return;
    }

    clearRetryTimer();
    retryCount = 0;

    const managerChanged = boundManager !== manager;
    const buttonChanged = boundDefaultButton !== defaultButton;

    if (managerChanged) {
      detachManager();
      boundManager = manager;
      unsubscribeManager = subscribeBreakpointsManager(manager, {
        onChange: () => syncActiveState(),
        onUpdate: () => renderBreakpoints(),
      });
    }

    if (buttonChanged) {
      boundDefaultButton = defaultButton;
    }

    if (
      managerChanged ||
      buttonChanged ||
      !container ||
      !container.isConnected ||
      container.nextElementSibling !== defaultButton
    ) {
      renderBreakpoints();
    }
  };

  const scheduleEnsureMounted = () => {
    if (disposed || scheduledSync) return;
    scheduledSync = true;
    queueMicrotask(() => {
      scheduledSync = false;
      ensureMounted();
    });
  };

  // Initial pass
  ensureMounted();

  // Observe dynamic Mosaic topbar mounts & document switches
  let observer: MutationObserver | null = null;
  const MutationObserverCtor =
    doc.defaultView?.MutationObserver ??
    (typeof MutationObserver !== 'undefined' ? MutationObserver : null);

  if (MutationObserverCtor && doc.body) {
    observer = new MutationObserverCtor((mutations) => {
      for (const mutation of mutations) {
        if (container && (mutation.target === container || container.contains(mutation.target))) {
          continue;
        }
        scheduleEnsureMounted();
        return;
      }
    });

    observer.observe(doc.body, {
      childList: true,
      subtree: true,
    });
  }

  return () => {
    disposed = true;
    clearRetryTimer();
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    detachManager();
    removeContainer();
  };
}

export const breakpointIconsFeature: MosaicBuilderThemerFeature = {
  id: 'breakpoint-icons',
  title: 'Breakpoint Icons',
  mount() {
    return mountBreakpointIcons();
  },
};
