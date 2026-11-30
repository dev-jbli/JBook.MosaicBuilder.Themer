import { describe, expect, it, vi } from 'vitest';
import {
  discoverBreakpointsManager,
  EVENT_BREAKPOINT_CHANGE,
  EVENT_BREAKPOINTS_UPDATED,
  getOrderedBreakpoints,
  subscribeBreakpointsManager,
  switchBreakpoint,
  type MosaicBreakpoint,
  type MosaicBreakpointsManager,
  type MosaicTooltipHandle,
} from '../features/breakpoint-icons/bridge/breakpointsBridge';
import {
  BREAKPOINT_ICON_BTN_ATTR,
  BREAKPOINT_ICONS_CONTAINER_ATTR,
  DEFAULT_BREAKPOINT_BTN_SELECTOR,
  mountBreakpointIcons,
} from '../features/breakpoint-icons';

class FakeNode {
  parentElement: FakeElement | null = null;
  nodeName: string;
  textContent = '';

  constructor(nodeName: string) {
    this.nodeName = nodeName;
  }

  remove(): void {
    if (this.parentElement) {
      this.parentElement.removeChild(this);
    }
  }
}

class FakeElement extends FakeNode {
  tagName: string;
  children: FakeElement[] = [];
  childNodes: FakeNode[] = [];
  attributes = new Map<string, string>();
  listeners = new Map<string, Array<(event: Event) => void>>();
  title = '';
  type = '';
  private _classes = new Set<string>();

  classList = {
    add: (...names: string[]) => names.forEach((n) => this._classes.add(n)),
    remove: (...names: string[]) => names.forEach((n) => this._classes.delete(n)),
    contains: (name: string) => this._classes.has(name),
    toggle: (name: string, force?: boolean) => {
      if (force === undefined) {
        if (this._classes.has(name)) {
          this._classes.delete(name);
          return false;
        }
        this._classes.add(name);
        return true;
      }
      if (force) {
        this._classes.add(name);
        return true;
      }
      this._classes.delete(name);
      return false;
    },
  };

  constructor(tagName: string) {
    super(tagName.toUpperCase());
    this.tagName = tagName.toUpperCase();
  }

  get className(): string {
    return Array.from(this._classes).join(' ');
  }

  set className(val: string) {
    this._classes = new Set(val.split(/\s+/).filter(Boolean));
  }

  get isConnected(): boolean {
    let curr: FakeElement | null = this;
    while (curr) {
      if (curr.tagName === 'BODY') return true;
      curr = curr.parentElement;
    }
    return false;
  }

  get nextElementSibling(): FakeElement | null {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return idx >= 0 ? this.parentElement.children[idx + 1] ?? null : null;
  }

  set innerHTML(val: string) {
    if (val === '') {
      for (const child of [...this.childNodes]) {
        child.parentElement = null;
      }
      this.childNodes = [];
      this.children = [];
    }
  }

  get innerHTML(): string {
    return '';
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
    if (name === 'title') this.title = value;
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
    if (name === 'title') this.title = '';
  }

  appendChild<T extends FakeNode>(node: T): T {
    if (node.parentElement) {
      node.parentElement.removeChild(node);
    }
    node.parentElement = this;
    this.childNodes.push(node);
    if (node instanceof FakeElement) {
      this.children.push(node);
    }
    return node;
  }

  insertBefore<T extends FakeNode>(node: T, referenceNode: FakeNode | null): T {
    if (node.parentElement) {
      node.parentElement.removeChild(node);
    }
    node.parentElement = this;
    if (!referenceNode) {
      this.childNodes.push(node);
      if (node instanceof FakeElement) {
        this.children.push(node);
      }
      return node;
    }
    const nodeIdx = this.childNodes.indexOf(referenceNode);
    if (nodeIdx === -1) {
      this.childNodes.push(node);
    } else {
      this.childNodes.splice(nodeIdx, 0, node);
    }
    if (node instanceof FakeElement) {
      const elIdx = this.children.indexOf(referenceNode as FakeElement);
      if (elIdx === -1) {
        this.children.push(node);
      } else {
        this.children.splice(elIdx, 0, node);
      }
    }
    return node;
  }

  removeChild<T extends FakeNode>(node: T): T {
    const nIdx = this.childNodes.indexOf(node);
    if (nIdx !== -1) this.childNodes.splice(nIdx, 1);
    if (node instanceof FakeElement) {
      const eIdx = this.children.indexOf(node);
      if (eIdx !== -1) this.children.splice(eIdx, 1);
    }
    node.parentElement = null;
    return node;
  }

  contains(target: FakeNode | null): boolean {
    let curr = target;
    while (curr) {
      if (curr === this) return true;
      curr = curr.parentElement;
    }
    return false;
  }

  addEventListener(type: string, handler: (event: Event) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(handler);
    this.listeners.set(type, list);
  }

  click(): void {
    const evt = {
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as unknown as Event;
    for (const handler of this.listeners.get('click') ?? []) {
      handler(evt);
    }
  }
}

function createFakeSvg(iconName: string): FakeElement {
  const svg = new FakeElement('svg');
  svg.setAttribute('data-icon', iconName);
  return svg;
}

function createMockManager(
  initialBreakpoints: MosaicBreakpoint[],
  defaultBtn: FakeElement | null = null
) {
  let currentId = initialBreakpoints[0]?.id ?? '_';
  let list = [...initialBreakpoints];
  const map = new Map<string, MosaicBreakpoint>(list.map((bp) => [bp.id, bp]));
  const onUiBreakpointChange = vi.fn();

  const emit = (eventName: string) => {
    const handlers = manager.ssEvent?.[eventName] ?? [];
    for (const fn of [...handlers]) {
      fn();
    }
  };

  const manager: MosaicBreakpointsManager = {
    type: 'breakpoint',
    ssEvent: {},
    _UI: {
      element: defaultBtn as unknown as Element | null,
      onBreakpointChange: onUiBreakpointChange,
    },
    get breakpointsModalOrderedArray() {
      return list;
    },
    get breakpoints() {
      return list;
    },
    get breakpointsMap() {
      return map;
    },
    getBreakpointByID: (id: string) => map.get(id),
    get currentBreakpointID() {
      return currentId;
    },
    set currentBreakpointID(nextId: string) {
      if (currentId === nextId) return;
      currentId = nextId;
      onUiBreakpointChange();
      emit(EVENT_BREAKPOINT_CHANGE);
    },
  };

  const setBreakpoints = (next: MosaicBreakpoint[]) => {
    list = [...next];
    map.clear();
    for (const bp of list) {
      map.set(bp.id, bp);
    }
    emit(EVENT_BREAKPOINTS_UPDATED);
  };

  return { manager, setBreakpoints, emit, onUiBreakpointChange };
}

function createFakeEditorDocument(
  manager: MosaicBreakpointsManager,
  defaultBtn: FakeElement,
  options: { withTooltipManager?: boolean } = {}
) {
  const body = new FakeElement('body');
  const topbar = new FakeElement('div');
  topbar.className = 'M--root__webpageeditor_topbar_primary';
  const previewBtn = new FakeElement('div');
  previewBtn.className = 'M--root_topbar_preview_button';
  defaultBtn.className = 'M--root_topbar_breakpoints_settings_button M--button M--button--naked M--button--icon-36';
  const separator = new FakeElement('div');
  separator.className = 'M--root__webpageeditor_topbar_primary__separator';

  topbar.appendChild(previewBtn);
  topbar.appendChild(defaultBtn);
  topbar.appendChild(separator);
  body.appendChild(topbar);

  const iframeDoc = {
    styleSheets: [
      {
        cssRules: [
          {
            mosaicType: 'Collections',
            adoptObject: {
              documentInstance: {
                getMResourceManager: (type: string) => (type === 'breakpoint' ? manager : null),
              },
            },
          },
        ],
      },
    ],
  };

  const iframe = {
    contentDocument: iframeDoc,
  };

  const tooltips = new Map<FakeElement, MosaicTooltipHandle>();

  const fakeDoc: Record<string, unknown> = {
    body,
    styleSheets: [],
    defaultView: {},
    createElement: (tag: string) => new FakeElement(tag),
    querySelector: (selector: string) => {
      if (selector === DEFAULT_BREAKPOINT_BTN_SELECTOR) {
        return defaultBtn.isConnected ? defaultBtn : null;
      }
      return null;
    },
    querySelectorAll: (selector: string) => {
      if (selector.includes('iframe')) {
        return [iframe];
      }
      return [];
    },
  };

  if (options.withTooltipManager !== false) {
    fakeDoc.tooltipManager = {
      createTooltipPointerOver: (el: FakeElement) => {
        const handle: MosaicTooltipHandle = { label: '' };
        tooltips.set(el, handle);
        return handle;
      },
    };
  }

  return {
    doc: fakeDoc as unknown as Document,
    topbar,
    previewBtn,
    defaultBtn,
    tooltips,
  };
}

describe('breakpointsBridge', () => {
  it('discovers BreakpointsMResourceManager from preview iframe stylesheets and matches _UI.element', () => {
    const defaultBtn = new FakeElement('div');
    const bpList: MosaicBreakpoint[] = [
      { id: '_', name: 'Base', iconName: 'Desktop', icon24: () => createFakeSvg('Desktop') as unknown as Node },
      { id: '_t', name: 'Tablet', iconName: 'TabletPortrait', icon24: () => createFakeSvg('TabletPortrait') as unknown as Node },
    ];
    const { manager } = createMockManager(bpList, defaultBtn);
    const { doc } = createFakeEditorDocument(manager, defaultBtn);

    const discovered = discoverBreakpointsManager(doc, defaultBtn as unknown as Element);
    expect(discovered).toBe(manager);
  });

  it('returns non-deleted breakpoints in modal order and switches breakpoints cleanly', () => {
    const bpList: MosaicBreakpoint[] = [
      { id: '_', name: 'Base', iconName: 'Desktop' },
      { id: '_t', name: 'Tablet', iconName: 'TabletPortrait' },
      { id: '_del', name: 'Removed', iconName: 'Laptop', isDeleted: true },
      { id: '_m', name: 'Mobile', iconName: 'MobilePortrait' },
    ];
    const { manager } = createMockManager(bpList);

    const ordered = getOrderedBreakpoints(manager);
    expect(ordered.map((b) => b.id)).toEqual(['_', '_t', '_m']);

    const onChange = vi.fn();
    const unsub = subscribeBreakpointsManager(manager, { onChange });

    expect(switchBreakpoint(manager, '_t')).toBe(true);
    expect(manager.currentBreakpointID).toBe('_t');
    expect(onChange).toHaveBeenCalledTimes(1);

    expect(switchBreakpoint(manager, '_del')).toBe(false);
    expect(switchBreakpoint(manager, 'non-existent')).toBe(false);
    expect(manager.currentBreakpointID).toBe('_t');

    unsub();
    expect(switchBreakpoint(manager, '_m')).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('mountBreakpointIcons', () => {
  it('renders breakpoint icons to the left of the default breakpoint button with tooltips and switches on click', () => {
    const defaultBtn = new FakeElement('div');
    const bpList: MosaicBreakpoint[] = [
      { id: '_', name: 'Base', iconName: 'Desktop', icon24: () => createFakeSvg('Desktop') as unknown as Node },
      { id: '_t', name: 'Tablet', iconName: 'TabletPortrait', icon24: () => createFakeSvg('TabletPortrait') as unknown as Node },
      { id: '_m', name: 'Mobile', iconName: 'MobilePortrait', icon24: () => createFakeSvg('MobilePortrait') as unknown as Node },
    ];
    const { manager, onUiBreakpointChange } = createMockManager(bpList, defaultBtn);
    const { doc, topbar, previewBtn, tooltips } = createFakeEditorDocument(manager, defaultBtn);

    const cleanup = mountBreakpointIcons({ doc });

    // Container must be placed immediately to the left of the default breakpoint button (after preview button)
    const defaultIdx = topbar.children.indexOf(defaultBtn);
    const container = topbar.children[defaultIdx - 1];
    expect(topbar.children[0]).toBe(previewBtn);
    expect(container.getAttribute(BREAKPOINT_ICONS_CONTAINER_ATTR)).toBe('true');
    expect(container.nextElementSibling).toBe(defaultBtn);

    // Verify rendered buttons, icons, native tooltips, and initial active state
    expect(container.children).toHaveLength(3);
    expect(container.children.map((b) => b.getAttribute(BREAKPOINT_ICON_BTN_ATTR))).toEqual(['_', '_t', '_m']);
    expect(container.children.map((b) => b.getAttribute('aria-label'))).toEqual(['Base', 'Tablet', 'Mobile']);
    expect(container.children.map((b) => tooltips.get(b)?.label)).toEqual(['Base', 'Tablet', 'Mobile']);
    expect(container.children.map((b) => b.title)).toEqual(['', '', '']);
    expect(container.children.map((b) => b.children[0]?.getAttribute('data-icon'))).toEqual([
      'Desktop',
      'TabletPortrait',
      'MobilePortrait',
    ]);

    expect(container.children[0].classList.contains('M--button--active')).toBe(true);
    expect(container.children[0].getAttribute('aria-pressed')).toBe('true');
    expect(container.children[1].classList.contains('M--button--active')).toBe(false);

    // Click Tablet icon -> switches Mosaic breakpoint & updates active highlight
    container.children[1].click();
    expect(manager.currentBreakpointID).toBe('_t');
    expect(onUiBreakpointChange).toHaveBeenCalledTimes(1);
    expect(container.children[0].classList.contains('M--button--active')).toBe(false);
    expect(container.children[1].classList.contains('M--button--active')).toBe(true);
    expect(container.children[1].getAttribute('aria-pressed')).toBe('true');

    // External breakpoint change (e.g. shortcut or built-in menu) syncs active highlight
    manager.currentBreakpointID = '_m';
    expect(container.children[1].classList.contains('M--button--active')).toBe(false);
    expect(container.children[2].classList.contains('M--button--active')).toBe(true);

    // Cleanup removes injected container and unsubscribes listeners
    cleanup();
    expect(topbar.children.includes(container)).toBe(false);
    expect(manager.ssEvent?.[EVENT_BREAKPOINT_CHANGE]).toHaveLength(0);
    expect(manager.ssEvent?.[EVENT_BREAKPOINTS_UPDATED]).toHaveLength(0);
  });

  it('reacts live when breakpoints are added, renamed, icon-changed, or deleted', () => {
    const defaultBtn = new FakeElement('div');
    const baseBp: MosaicBreakpoint = {
      id: '_',
      name: 'Base',
      iconName: 'Desktop',
      icon24: () => createFakeSvg('Desktop') as unknown as Node,
    };
    const tabletBp: MosaicBreakpoint = {
      id: '_t',
      name: 'Tablet',
      iconName: 'TabletPortrait',
      icon24: () => createFakeSvg('TabletPortrait') as unknown as Node,
    };
    const mobileBp: MosaicBreakpoint = {
      id: '_m',
      name: 'Mobile',
      iconName: 'MobilePortrait',
      icon24: () => createFakeSvg('MobilePortrait') as unknown as Node,
    };

    const { manager, setBreakpoints } = createMockManager([baseBp, tabletBp, mobileBp], defaultBtn);
    const { doc, topbar, tooltips } = createFakeEditorDocument(manager, defaultBtn);

    const cleanup = mountBreakpointIcons({ doc });
    const container = topbar.children[topbar.children.indexOf(defaultBtn) - 1];
    const originalTabletBtn = container.children[1];

    // Add a wide desktop breakpoint before Base, rename Tablet & change its icon, delete Mobile
    const wideBp: MosaicBreakpoint = {
      id: '_wide',
      name: 'Wide Desktop',
      iconName: 'Landscape1',
      icon24: () => createFakeSvg('Landscape1') as unknown as Node,
    };
    tabletBp.name = 'Tablet Landscape';
    tabletBp.iconName = 'TabletLandscape';
    tabletBp.icon24 = () => createFakeSvg('TabletLandscape') as unknown as Node;

    setBreakpoints([wideBp, baseBp, tabletBp]);

    expect(container.children.map((b) => b.getAttribute(BREAKPOINT_ICON_BTN_ATTR))).toEqual([
      '_wide',
      '_',
      '_t',
    ]);
    // Reused button node updated in place
    expect(container.children[2]).toBe(originalTabletBtn);
    expect(originalTabletBtn.getAttribute('aria-label')).toBe('Tablet Landscape');
    expect(tooltips.get(originalTabletBtn)?.label).toBe('Tablet Landscape');
    expect(originalTabletBtn.children[0]?.getAttribute('data-icon')).toBe('TabletLandscape');

    cleanup();
  });

  it('falls back to native title tooltip when document.tooltipManager is unavailable', () => {
    const defaultBtn = new FakeElement('div');
    const bpList: MosaicBreakpoint[] = [
      { id: '_', name: 'Base', iconName: 'Desktop', icon24: () => createFakeSvg('Desktop') as unknown as Node },
      { id: '_m', name: 'Mobile', iconName: 'MobilePortrait', icon24: () => createFakeSvg('MobilePortrait') as unknown as Node },
    ];
    const { manager } = createMockManager(bpList, defaultBtn);
    const { doc, topbar } = createFakeEditorDocument(manager, defaultBtn, {
      withTooltipManager: false,
    });

    const cleanup = mountBreakpointIcons({ doc });
    const container = topbar.children[topbar.children.indexOf(defaultBtn) - 1];

    expect(container.children.map((b) => b.title)).toEqual(['Base', 'Mobile']);
    cleanup();
  });
});
