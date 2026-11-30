import type {
  MosaicCollectionMResource,
  MosaicColorContext,
  MosaicGroupMResource,
  MosaicModeMResource,
  MosaicVariableMResource,
} from '../features/color-generator/bridge/mosaicBridge';
import {
  EVENT_BREAKPOINT_CHANGE,
  type MosaicBreakpoint,
  type MosaicBreakpointsManager,
} from '../features/breakpoint-icons/bridge/breakpointsBridge';

/**
 * Lightweight dev-only mock of MosaicBuilder's live Style Variables MResource runtime.
 * Lets us visually verify the trigger icon, Existing Variables inspector, and live sync in `npm run dev`.
 */
const modes: MosaicModeMResource[] = [{ ID: 'mode-default', name: 'Default', isPublished: true }];
const skins = [{ ID: 'skin-default', name: 'Default', isPublished: true }];
const groups: MosaicGroupMResource[] = [];
const variables: MosaicVariableMResource[] = [];

function createGroup(id: string, name: string): MosaicGroupMResource {
  const g: MosaicGroupMResource = {
    ID: id,
    name,
    mResourceType: 'collectionGroup',
    isPublished: true,
    isDeleted: false,
    get collectionVariables() {
      return variables.filter((v) => v.collectionGroupMResource?.ID === g.ID && !v.isDeleted);
    },
    data: {
      store: (key, val) => {
        if (key === 'name' && typeof val === 'string') {
          g.name = val;
        }
      },
      get: (key) => (key === 'name' ? g.name : undefined),
    },
    delete: () => {
      g.isDeleted = true;
      g.isPublished = false;
      for (const v of variables) {
        if (v.collectionGroupMResource?.ID === g.ID) {
          v.delete?.(true);
        }
      }
    },
    generateLastOrderingForCollectionVariable: () => `a${variables.length}`,
  };
  return g;
}

function createVar(
  id: string,
  name: string,
  customProperty: string,
  group: MosaicGroupMResource | null,
  modeValues: Record<string, string>
): MosaicVariableMResource {
  const store = { ...modeValues };
  const v: MosaicVariableMResource = {
    ID: id,
    name,
    type: 'color',
    customProperty,
    isPublished: true,
    isDeleted: false,
    collectionGroupMResource: group,
    data: {
      store: (key, val) => {
        if (key === 'customProperty' && typeof val === 'string') {
          v.customProperty = val;
        }
      },
    },
    delete: () => {
      v.isDeleted = true;
      v.isPublished = false;
    },
    getFirstCSSVariableName: () => v.customProperty || `--color--${name.toLowerCase()}`,
    getValueByMode: (modeId) => store[modeId] ?? store[modes[0].ID] ?? '',
    setValueByMode: (modeId, val) => {
      store[modeId] = val;
    },
  };
  return v;
}

const bgGroup = createGroup('grp-bg', 'Background');
const textGroup = createGroup('grp-text', 'Text');
groups.push(bgGroup, textGroup);

variables.push(
  createVar('var-1', 'Primary', '--primary', null, { 'mode-default': '#FFFFFF' }),
  createVar('var-2', 'Primary', '--color--background--primary', bgGroup, { 'mode-default': '#FFFFFF' }),
  createVar('var-3', 'Secondary', '--color--background--secondary', bgGroup, { 'mode-default': '#CECECE' }),
  createVar('var-4', 'Accent', '--color--background--accent', bgGroup, { 'mode-default': '#0D0D0D' }),
  createVar('var-5', 'Heading', '--color--text--heading', textGroup, { 'mode-default': '#0D0D0D' })
);

function renderMockSidebarList(): void {
  const listEl = document.getElementById('mock-vars-list');
  if (!listEl) return;

  const grouped = new Map<string, MosaicVariableMResource[]>();
  for (const v of variables) {
    if (v.isDeleted || v.isPublished === false) continue;
    const label = v.collectionGroupMResource?.name ?? '';
    const arr = grouped.get(label) ?? [];
    arr.push(v);
    grouped.set(label, arr);
  }

  listEl.innerHTML = '';
  for (const [groupName, items] of grouped.entries()) {
    if (groupName) {
      const heading = document.createElement('div');
      heading.className = 'mock-group-heading';
      heading.textContent = `📁 ${groupName}`;
      listEl.appendChild(heading);
    }
    for (const item of items) {
      const val = item.getValueByMode?.(modes[0].ID) ?? '';
      const row = document.createElement('div');
      row.className = 'mock-var-row';
      row.innerHTML = `
        <span class="mock-var-dot" style="background:${val}"></span>
        <span class="mock-var-pill"><strong>${item.name}</strong> / ${val}</span>
      `;
      listEl.appendChild(row);
    }
  }
}

const colorCollection: MosaicCollectionMResource = {
  ID: 'col-color',
  name: 'Color',
  mResourceType: 'collection',
  variableTypes: ['color'],
  isPublished: true,
  publishedCollectionModes: modes,
  publishedCollectionSkins: skins,
  publishedCollectionGroups: groups,
  getAllCollectionVariables: () => variables,
  generateLastOrderingForCollectionGroup: () => `a${groups.length}`,
  generateLastOrderingForCollectionVariable: () => `a${variables.length}`,
  generateLastOrderingForCollectionMode: () => `a${modes.length}`,
};

const collectionsManager = {
  publishedCollectionMResources: [colorCollection],
  styleVariablesSidebar: {
    Qe: colorCollection,
    renderCSSVariables: () => renderMockSidebarList(),
    refreshModeSelectValues: () => {},
  },
};

function parseSvg(markup: string): Node {
  const tpl = document.createElement('template');
  tpl.innerHTML = markup.trim();
  return tpl.content.firstElementChild!.cloneNode(true);
}

const DESKTOP_SVG =
  '<svg width="24" height="24" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10M3.6 3h16.8c.56 0 .84 0 1.054.109a1 1 0 0 1 .437.437C22 3.76 22 4.04 22 4.6v11.8c0 .56 0 .84-.109 1.054a1 1 0 0 1-.437.437C21.24 18 20.96 18 20.4 18H3.6c-.56 0-.84 0-1.054-.109a1 1 0 0 1-.437-.437C2 17.24 2 16.96 2 16.4V4.6c0-.56 0-.84.109-1.054a1 1 0 0 1 .437-.437C2.76 3 3.04 3 3.6 3"/></svg>';
const TABLET_SVG =
  '<svg width="24" height="24" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6.6 3h10.8c.56 0 .84 0 1.054.109a1 1 0 0 1 .437.437C19 3.76 19 4.04 19 4.6v14.8c0 .56 0 .84-.109 1.054a1 1 0 0 1-.437.437C18.24 21 17.96 21 17.4 21H6.6c-.56 0-.84 0-1.054-.109a1 1 0 0 1-.437-.437C5 20.24 5 19.96 5 19.4V4.6c0-.56 0-.84.109-1.054a1 1 0 0 1 .437-.437C5.76 3 6.04 3 6.6 3m5.4 15h.01"/></svg>';
const MOBILE_SVG =
  '<svg width="24" height="24" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.6 4h6.8c.56 0 .84 0 1.054.109a1 1 0 0 1 .437.437C17 4.76 17 5.04 17 5.6v12.8c0 .56 0 .84-.109 1.054a1 1 0 0 1-.437.437C16.24 20 15.96 20 15.4 20H8.6c-.56 0-.84 0-1.054-.109a1 1 0 0 1-.437-.437C7 19.24 7 18.96 7 18.4V5.6c0-.56 0-.84.109-1.054a1 1 0 0 1 .437-.437C7.76 4 8.04 4 8.6 4m3.4 13h.01"/></svg>';

const mockBreakpoints: MosaicBreakpoint[] = [
  { id: '_', name: 'Base', iconName: 'Desktop', details: 'Applies at all breakpoints', icon24: () => parseSvg(DESKTOP_SVG) },
  { id: '_t', name: 'Tablet', iconName: 'TabletPortrait', details: '767px & down', icon24: () => parseSvg(TABLET_SVG) },
  { id: '_m', name: 'Mobile', iconName: 'MobilePortrait', details: '479px & down', icon24: () => parseSvg(MOBILE_SVG) },
];

const mockBreakpointsMap = new Map<string, MosaicBreakpoint>(mockBreakpoints.map((bp) => [bp.id, bp]));
let currentBpId = '_';
const defaultBpBtn = document.getElementById('mock-default-breakpoint-btn');

function renderMockDefaultBreakpointButton(): void {
  const bp = mockBreakpointsMap.get(currentBpId);
  if (defaultBpBtn && bp?.icon24) {
    defaultBpBtn.innerHTML = '';
    defaultBpBtn.appendChild(bp.icon24());
  }
  const labelEl = document.getElementById('mock-active-breakpoint-label');
  if (labelEl && bp) {
    labelEl.textContent = `${bp.name} (${bp.details ?? ''})`;
  }
}

const breakpointsManager: MosaicBreakpointsManager = {
  type: 'breakpoint',
  breakpointsModalOrderedArray: mockBreakpoints,
  breakpoints: mockBreakpoints,
  breakpointsMap: mockBreakpointsMap,
  ssEvent: {},
  _UI: {
    element: defaultBpBtn,
    onBreakpointChange: renderMockDefaultBreakpointButton,
  },
  getBreakpointByID: (id: string) => mockBreakpointsMap.get(id),
  get currentBreakpointID() {
    return currentBpId;
  },
  set currentBreakpointID(nextId: string) {
    if (currentBpId === nextId) return;
    currentBpId = nextId;
    renderMockDefaultBreakpointButton();
    const listeners = breakpointsManager.ssEvent?.[EVENT_BREAKPOINT_CHANGE] ?? [];
    for (const fn of [...listeners]) {
      fn();
    }
  },
};

renderMockDefaultBreakpointButton();

const documentInstance = {
  getMResourceManager: (type: string) => {
    if (type === 'breakpoint') return breakpointsManager;
    if (type === 'collection') return collectionsManager;
    if (type === 'collectionGroup') {
      return {
        createRevisionRecord: (p: unknown) => p,
        createNewMResource: (rec: { data: { name: string } }) => {
          const g = createGroup(`grp-${groups.length + 1}`, rec.data.name);
          groups.push(g);
          return g;
        },
      };
    }
    if (type === 'collectionMode') {
      return {
        createRevisionRecord: (p: unknown) => p,
        createNewMResource: (rec: { data: { name: string } }) => {
          const m: MosaicModeMResource = {
            ID: `mode-${modes.length + 1}`,
            name: rec.data.name,
            isPublished: true,
          };
          modes.push(m);
          return m;
        },
      };
    }
    if (type === 'collectionVariable') {
      return {
        createRevisionRecord: (p: unknown) => p,
        createNewMResource: (rec: {
          parentID: string;
          data: {
            name: string;
            customProperty: string;
            skinsData: Record<string, Record<string, { value: string }>>;
          };
        }) => {
          const parentGroup = groups.find((g) => g.ID === rec.parentID) ?? null;
          const skinModes = rec.data.skinsData['skin-default'] ?? {};
          const flat: Record<string, string> = {};
          for (const [mId, obj] of Object.entries(skinModes)) {
            flat[mId] = obj.value;
          }
          const v = createVar(
            `var-${variables.length + 1}`,
            rec.data.name,
            rec.data.customProperty,
            parentGroup,
            flat
          );
          variables.push(v);
          return v;
        },
      };
    }
    return null;
  },
} as MosaicColorContext['documentInstance'];

window.__JBOOK_MOSAIC_BRIDGE_CONTEXT__ = () => ({
  collectionsManager,
  documentInstance,
  colorCollection,
});

renderMockSidebarList();
