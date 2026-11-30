/**
 * Bridge utilities for discovering and interacting with MosaicBuilder's live BreakpointsMResourceManager.
 * Mirrors Mosaic's native breakpoint switching (`breakpointsManager.currentBreakpointID = id`)
 * and event subscription (`ssEvent.eventBreakpointChange`, `ssEvent.eventBreakpointsUpdated`).
 */

export const EVENT_BREAKPOINT_CHANGE = 'eventBreakpointChange';
export const EVENT_BREAKPOINTS_UPDATED = 'eventBreakpointsUpdated';

export interface MosaicBreakpoint {
  id: string;
  name: string;
  iconName?: string;
  details?: string;
  isDeleted?: boolean;
  icon24?: () => Node;
  icon?: () => Node;
}

export interface MosaicBreakpointsUI {
  element?: Element | null;
  onBreakpointChange?: () => void;
}

export interface MosaicBreakpointsManager {
  type?: string;
  currentBreakpointID: string;
  breakpointsModalOrderedArray?: MosaicBreakpoint[];
  breakpoints?: MosaicBreakpoint[];
  breakpointsMap?: Map<string, MosaicBreakpoint>;
  _UI?: MosaicBreakpointsUI;
  ssEvent?: Record<string, Array<(payload?: unknown) => void>>;
  getBreakpointByID?(id: string): MosaicBreakpoint | undefined;
}

export interface MosaicTooltipHandle {
  label: string;
}

export interface MosaicTooltipManager {
  createTooltipPointerOver(
    element: Element,
    options?: { priority?: number; label?: string }
  ): MosaicTooltipHandle;
}

export interface MosaicDocument extends Document {
  tooltipManager?: MosaicTooltipManager;
}

interface MosaicDocumentInstanceLike {
  getMResourceManager?(type: string): unknown;
}

interface MosaicAdoptObjectLike {
  documentInstance?: MosaicDocumentInstanceLike;
  _e?: { documentInstance?: MosaicDocumentInstanceLike };
  ss?: { mResourceManager?: unknown };
}

interface MosaicCssRuleLike {
  mosaicType?: string;
  adoptObject?: MosaicAdoptObjectLike;
  collectionMResource?: {
    documentInstance?: MosaicDocumentInstanceLike;
    mResourceManager?: { documentInstance?: MosaicDocumentInstanceLike };
  };
  cssRules?: ArrayLike<MosaicCssRuleLike>;
}

declare global {
  interface Window {
    __JBOOK_MOSAIC_BREAKPOINTS_MANAGER__?: () => MosaicBreakpointsManager | null;
  }
}

export function isBreakpointsManager(candidate: unknown): candidate is MosaicBreakpointsManager {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }
  const obj = candidate as Partial<MosaicBreakpointsManager>;
  return (
    typeof obj.currentBreakpointID === 'string' &&
    (Array.isArray(obj.breakpointsModalOrderedArray) ||
      Array.isArray(obj.breakpoints) ||
      obj.breakpointsMap instanceof Map)
  );
}

function extractBreakpointsManagerFromRule(rule: MosaicCssRuleLike): MosaicBreakpointsManager | null {
  const docInst =
    rule.adoptObject?.documentInstance ??
    rule.adoptObject?._e?.documentInstance ??
    rule.collectionMResource?.documentInstance ??
    rule.collectionMResource?.mResourceManager?.documentInstance;

  if (docInst && typeof docInst.getMResourceManager === 'function') {
    try {
      const manager = docInst.getMResourceManager('breakpoint');
      if (isBreakpointsManager(manager)) {
        return manager;
      }
    } catch {
      // Ignore transient manager lookup failures
    }
  }

  const direct = rule.adoptObject?.ss?.mResourceManager;
  if (isBreakpointsManager(direct)) {
    return direct;
  }

  return null;
}

function scanRuleListForBreakpointsManager(
  rules: ArrayLike<MosaicCssRuleLike> | undefined,
  defaultButton?: Element | null
): { exact: MosaicBreakpointsManager | null; fallback: MosaicBreakpointsManager | null } {
  let fallback: MosaicBreakpointsManager | null = null;
  if (!rules) {
    return { exact: null, fallback: null };
  }

  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];
    if (!rule) continue;

    const manager = extractBreakpointsManagerFromRule(rule);
    if (manager) {
      if (defaultButton && manager._UI?.element === defaultButton) {
        return { exact: manager, fallback: manager };
      }
      if (!fallback) {
        fallback = manager;
      }
    }

    if (rule.cssRules && rule.cssRules.length > 0) {
      const nested = scanRuleListForBreakpointsManager(rule.cssRules, defaultButton);
      if (nested.exact) {
        return nested;
      }
      if (!fallback && nested.fallback) {
        fallback = nested.fallback;
      }
    }
  }

  return { exact: null, fallback };
}

function findBreakpointsManagerFromDocument(
  targetDoc: Document,
  defaultButton?: Element | null
): { exact: MosaicBreakpointsManager | null; fallback: MosaicBreakpointsManager | null } {
  let fallback: MosaicBreakpointsManager | null = null;

  try {
    const sheets = targetDoc.styleSheets;
    for (let i = 0; i < sheets.length; i++) {
      let cssRules: CSSRuleList;
      try {
        cssRules = sheets[i].cssRules;
      } catch {
        // Cross-origin stylesheet — safely ignore
        continue;
      }

      const found = scanRuleListForBreakpointsManager(
        cssRules as unknown as ArrayLike<MosaicCssRuleLike>,
        defaultButton
      );
      if (found.exact) {
        return found;
      }
      if (!fallback && found.fallback) {
        fallback = found.fallback;
      }
    }
  } catch {
    // Ignore restricted document access
  }

  return { exact: null, fallback };
}

/**
 * Discovers the live MosaicBuilder BreakpointsMResourceManager for the active editor document.
 */
export function discoverBreakpointsManager(
  doc: Document = document,
  defaultButton?: Element | null
): MosaicBreakpointsManager | null {
  const win = doc.defaultView ?? (typeof window !== 'undefined' ? window : undefined);

  if (win && typeof win.__JBOOK_MOSAIC_BREAKPOINTS_MANAGER__ === 'function') {
    const injected = win.__JBOOK_MOSAIC_BREAKPOINTS_MANAGER__();
    if (isBreakpointsManager(injected)) {
      return injected;
    }
  }

  if (win && typeof win.__JBOOK_MOSAIC_BRIDGE_CONTEXT__ === 'function') {
    try {
      const ctx = win.__JBOOK_MOSAIC_BRIDGE_CONTEXT__();
      const fromCtx = ctx?.documentInstance?.getMResourceManager('breakpoint');
      if (isBreakpointsManager(fromCtx)) {
        return fromCtx;
      }
    } catch {
      // Ignore fallback hook error
    }
  }

  let fallback: MosaicBreakpointsManager | null = null;

  // 1. Prioritize Mosaic's main page editor preview iframe(s)
  const prioritizedIframes = Array.from(
    doc.querySelectorAll<HTMLIFrameElement>('.M--page_editor_preview__inner iframe, .M--page_editor_preview iframe')
  );
  const allIframes = Array.from(doc.querySelectorAll<HTMLIFrameElement>('iframe'));
  const seenIframes = new Set<HTMLIFrameElement>();
  const orderedIframes: HTMLIFrameElement[] = [];

  for (const frame of [...prioritizedIframes, ...allIframes]) {
    if (!seenIframes.has(frame)) {
      seenIframes.add(frame);
      orderedIframes.push(frame);
    }
  }

  for (const frame of orderedIframes) {
    try {
      const iframeDoc = frame.contentDocument;
      if (!iframeDoc) continue;
      const found = findBreakpointsManagerFromDocument(iframeDoc, defaultButton);
      if (found.exact) {
        return found.exact;
      }
      if (!fallback && found.fallback) {
        fallback = found.fallback;
      }
    } catch {
      // Cross-origin iframe — safely ignore
    }
  }

  // 2. Fallback: scan top-level editor document stylesheets
  const fromTopDoc = findBreakpointsManagerFromDocument(doc, defaultButton);
  if (fromTopDoc.exact) {
    return fromTopDoc.exact;
  }

  return fallback ?? fromTopDoc.fallback;
}

/**
 * Returns published breakpoints in the exact display order used by MosaicBuilder's Breakpoints menu.
 */
export function getOrderedBreakpoints(manager: MosaicBreakpointsManager): MosaicBreakpoint[] {
  const source = Array.isArray(manager.breakpointsModalOrderedArray)
    ? manager.breakpointsModalOrderedArray
    : Array.isArray(manager.breakpoints)
      ? manager.breakpoints
      : manager.breakpointsMap instanceof Map
        ? Array.from(manager.breakpointsMap.values())
        : [];

  return source.filter((bp): bp is MosaicBreakpoint => Boolean(bp && bp.id && !bp.isDeleted));
}

/**
 * Switches MosaicBuilder to the given breakpoint ID (same operation as the built-in Breakpoints menu item).
 */
export function switchBreakpoint(manager: MosaicBreakpointsManager, breakpointId: string): boolean {
  if (!breakpointId) {
    return false;
  }

  const target =
    typeof manager.getBreakpointByID === 'function'
      ? manager.getBreakpointByID(breakpointId)
      : getOrderedBreakpoints(manager).find((bp) => bp.id === breakpointId);

  if (!target || target.isDeleted) {
    return false;
  }

  manager.currentBreakpointID = breakpointId;
  return true;
}

/**
 * Subscribes to MosaicBuilder's native breakpoint change & list update events via `ssEvent`.
 */
export function subscribeBreakpointsManager(
  manager: MosaicBreakpointsManager,
  handlers: {
    onChange?: () => void;
    onUpdate?: () => void;
  }
): () => void {
  if (!manager.ssEvent) {
    manager.ssEvent = {};
  }

  const unsubscribers: Array<() => void> = [];

  const bind = (eventName: string, callback?: () => void) => {
    if (!callback) return;
    const bucket = (manager.ssEvent![eventName] ??= []);
    bucket.push(callback);
    unsubscribers.push(() => {
      const list = manager.ssEvent?.[eventName];
      if (!list) return;
      const idx = list.lastIndexOf(callback);
      if (idx !== -1) {
        list.splice(idx, 1);
      }
    });
  };

  bind(EVENT_BREAKPOINT_CHANGE, handlers.onChange);
  bind(EVENT_BREAKPOINTS_UPDATED, handlers.onUpdate);

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}
