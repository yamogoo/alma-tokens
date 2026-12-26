import { definition, emptyProduct, type Facet, type Part, type Condition, type Product } from './model';

export function part(id: string, component: string, label?: string): Part {
  return { id, name: id, component, ...(label ? { label } : {}),
    ...(['icon', 'iconButton'].includes(component) ? { glyph: 'check' } : {}) };
}
const equals = (key: string, value: string | boolean): Condition => ({ equals: [key, value] });
const flag = (name: string, initial = false): Facet => ({ name, choices: [true, false], initial, state: !initial });
const layout = (): Facet => ({ name: 'layout', choices: ['compact', 'regular'], initial: 'regular' });

export function examples(): Product {
  const search = definition('searchBar', 'SearchBar', [
    { ...part('field', 'input', 'Search'), search: true },
    { ...part('searchGlyph', 'icon'), glyph: 'search' },
    { ...part('clearAction', 'iconButton', 'Clear search'), glyph: 'close', when: equals('trailingMode', 'clear') },
    { ...part('progress', 'spinner', 'Searching'), when: equals('trailingMode', 'progress') },
  ]);
  search.facets = {
    size: { name: 'size', target: 'field.size', choices: ['sm', 'md', 'lg'] },
    appearance: { name: 'appearance', target: 'field.treatment', choices: ['solid', 'subtle'] },
    disabled: { name: 'disabled', choices: [false, true], initial: false },
    clearable: flag('clearable', true), hasValue: flag('hasValue'), busy: flag('busy'),
    trailingMode: { name: 'trailingMode', choices: ['progress', 'clear', 'empty'], compute: {
      branches: [
        { id: 'showProgress', if: equals('busy', true), then: 'progress' },
        { id: 'showClear', if: { all: [equals('clearable', true), equals('hasValue', true)] }, then: 'clear' },
      ], else: 'empty',
    } },
  };
  search.projections = {
    disableField: { source: 'disabled', target: 'field.disabled', value: true, behavior: 'disabled' },
    disableClear: { source: 'disabled', target: 'clearAction.state', value: 'disabled', behavior: 'disabled' },
  };
  search.bindings['clearAction.size'] = { source: 'size', map: [
    { from: 'sm', to: 'xs' }, { from: 'md', to: 'sm' }, { from: 'lg', to: 'md' },
  ] };
  search.locks['clearAction.treatment'] = 'value';
  search.events.clear = { part: 'clearAction', on: 'click' };
  search.host = { input: 'field', hasValue: 'hasValue',
    description: 'Own the search value. Update hasValue on input. On clear, empty the field and restore focus. Return focus when the focused action disappears.' };
  search.slots = [
    { id: 'leading', name: 'leading', owner: 'field', outlet: 'leading-slot', min: 0, max: 1,
      accept: [{ component: 'icon', variants: 'all' }], fallback: ['searchGlyph'] },
    { id: 'trailing', owner: 'field', outlet: 'trailing-slot', min: 0, max: 1,
      accept: [{ component: 'iconButton', variants: 'all' }, { component: 'spinner', variants: 'all' }],
      content: ['clearAction', 'progress'], fallback: [] },
  ];
  const group = definition('actionGroup', 'ActionGroup', [part('primary', 'button', 'Save')]);
  group.facets = {
    layout: layout(), emphasis: { name: 'emphasis', choices: ['normal', 'strong'], initial: 'normal' },
    actionTreatment: { name: 'actionTreatment', choices: ['transparent', 'solid', 'subtle'], compute: {
      branches: [
        { id: 'compact', if: equals('layout', 'compact'), then: 'transparent' },
        { id: 'strong', if: equals('emphasis', 'strong'), then: 'solid' },
      ], else: 'subtle',
    } },
  };
  group.bindings['primary.treatment'] = { source: 'actionTreatment' };
  const toolbar = definition('toolbar', 'Toolbar', [part('row', 'inline')]);
  toolbar.facets.layout = layout();
  toolbar.slots = [{ id: 'actions', name: 'actions', owner: 'row', outlet: 'default', min: 0, max: 3, fallback: [],
    accept: [
      { component: 'iconButton', variants: [{ size: ['sm'], treatment: ['transparent'] }, { size: ['md'], treatment: ['subtle'] }] },
      { component: 'button', when: equals('layout', 'regular'), variants: [{ size: ['sm', 'md'], treatment: ['subtle'], intent: ['action', 'neutral'] }] },
      { component: 'searchBar', when: equals('layout', 'regular'), variants: [{ size: ['sm'], appearance: ['subtle'] }] },
    ] }];
  for(const d of [search,group,toolbar])for(const s of d.slots)s.constraints={max:'authored',accept:'authored'};
  return { ...emptyProduct(), definitions: { searchBar: search, actionGroup: group, toolbar },
    defaults: { input: { treatment: 'subtle' } },
    overrides: { searchBar: { 'field.treatment': 'subtle', 'clearAction.treatment': 'transparent' } } };
}

/** The container owns the only lens. Action styling remains independent. */
export function floatingToolbar(choices: string[]): Product {
  const d = definition('floatingToolbar', 'FloatingToolbar', [
    part('chrome', 'surface'), part('actions', 'inline'),
    part('undo', 'button', 'Undo'), part('save', 'button', 'Save'),
  ]);
  d.facets.material = { name: 'material', target: 'chrome.material', choices };
  d.slots = [
    { id: 'layout', owner: 'chrome', outlet: 'default', min: 1, max: 1,
      accept: [{ component: 'inline', variants: 'all' }], fallback: ['actions'] },
    { id: 'buttons', owner: 'actions', outlet: 'default', min: 2, max: 2,
      accept: [{ component: 'button', variants: [{ material: ['none'] }] }], fallback: ['undo', 'save'] },
  ];
  for(const s of d.slots)s.constraints={max:'authored',accept:'authored'};
  d.locks['undo.material'] = 'value';
  d.locks['save.material'] = 'value';
  return { ...emptyProduct(), definitions: { floatingToolbar: d }, overrides: { floatingToolbar: {
    'chrome.material': 'floatingChrome', 'undo.material': 'none', 'save.material': 'none',
    'undo.intent': 'action', 'undo.treatment': 'transparent', 'save.intent': 'accent',
  } } };
}
