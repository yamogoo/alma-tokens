import type { ImageContent } from '../../../imageAsset';
import type { Condition, Projection } from './binding';
export type { Condition } from './binding';

// JSON contracts. IDs, unlike display labels and API names, never change on rename.
export type Value = string | number | boolean;
export type Values = Record<string, Value>;
export type Assignment = Value | { token: string };
export type Result = Assignment | { ref: string };
export type Overrides = Record<string, Assignment>;
export interface Domain {
  scalar?: 'text' | 'number' | 'textOrNumber';
  range?: { min: number; max: number; unit: string };
  choices: Value[];
  dimension?: boolean;
  description?: string;
}
export interface Axis extends Domain {
  capability?: { id: string; property: string; value: Value };
  recipeLocked?: boolean; initial?: Assignment; display?: string }
export interface CatalogEntry {
  nonInteractiveHost?:boolean;
  structure?: import('./uiKit').ComponentStructure;
  passesThemes?: boolean;
  themeDomains?: import('../../../themeScopes').Domain[];
  name: string;
  group: string;
  publish?: string[];
  members?: { events: string[]; slots: string[]; models: string[] };
  axes: Record<string, Axis>;
  props?: Record<string, { type: string; required?: boolean; default?: string; input?: Axis }>;
  requiredOutlets?:string[];
  outletLimits?: Record<string, number>;
  outlets: Record<string, string[]>; // anatomy, using catalog IDs
  required: string[];
}
export type Catalog = Record<string, CatalogEntry>;
export interface Context {
  mediaInstance?:string
  mediaTokens?:Record<string,number>
  environment?:import('./environment').EnvironmentBuild
  capabilities?: import('@alma-tokens/core-tokens/product').ResolvedPlatformContext['capabilities'];
  surfaceMaterials?: import('@alma-tokens/tokens/materials').MaterialConfig;
  catalog: Catalog;
  dimensions: Record<string, number>;
  variants: Record<string, { name: string; component: string; axes: Group }>;
  density?: string;
  appearance?: string;
  colorMode?: 'light' | 'dark';
}
export interface Branch { id: string; if: Condition; then: Result }
export interface Formula { branches: Branch[]; else: Result }
export interface Facet extends Axis {
  required?: boolean;
  group?: string;
  order?: number;
  deprecated?: string;
  projectionInput?: boolean;
  private?: boolean;
  /** Derived by componentApi, never written into authored definitions. */
  automatic?: boolean;
  hint?: string;
  name: string;
  label?: string;
  target?: string;
  compute?: Formula;
  state?: boolean;
  /** Native interaction state of this part, before applying the component's bindings. */
  interactionPart?: string;
}
export interface Binding {
  mode?:'oneWay'|'twoWay';
  write?:{from:Value;to:Value}[];
  source: string;
  map?: { from: Value; to: Value }[];
  fallback?: Value;
}
export type Group = Record<string, Value[]>;
export interface Policy {
  component: string;
  when?: Condition;
  variants: 'all' | Group[];
  named?: string[];
  preferred?: Values;
}
export type ConstraintOrigin = 'legacyUnknown' | 'inherited' | 'authored';
export const unlimitedItems = Number.MAX_SAFE_INTEGER;
export interface Slot {
  contractId?: import('./uiKit').FieldSlotContractId;
  constraints?: { max: ConstraintOrigin; accept: ConstraintOrigin };
  locked?: boolean;
  reorder?: boolean;
  provide?: Record<string, string>;
  filter?: { category?: string; capability?: string; archetype?: string; content?: string };

  id: string;
  name?: string;
  owner: string;
  outlet: string;
  min: number;
  max: number;
  when?: Condition;
  accept: Policy[];
  fallback: string[];
  content?: string[];
}
export interface Item {
  interaction?: import('./interactions').Interaction;
  identity?: import('./identity').Identity;
  id: string;
  component: string;
  label?: string;
  glyph?: string;
  image?: ImageContent;
  search?: boolean;
  props?: Values;
  slots?: Record<string, Item[]>;
}
export interface Part extends Omit<Item, 'props' | 'slots'> {
  spatial?:import('./spatial').SpatialLayout;
  name: string;
  visibleWhen?:Condition;
  settings?: Values;
  when?: Condition;
}
export interface Definition {
  communication?:import('./communication').Communication;
  pattern?: boolean;
  id: string;
  name: string;
  parts: Part[];
  facets: Record<string, Facet>;
  privateProps?: string[];
  directProps?: string[];
  /** Optional extension to v1. Keys are stable edge IDs, independent of API names. */
  projections?: Record<string, Projection>;
  motion?: import('../../motion/rules').MotionRule[];
  kitOwner?: string;
  inheritedApi?: string;
  slots: Slot[];
  bindings: Record<string, Binding>;
  /** Sparse per-facet exceptions. Missing rows continue to use the ordinary target owner. */
  variantOverrides?: Record<string, Required<Pick<Binding, 'source' | 'map'>>>;
  locks: Record<string, 'value' | 'binding'>;
  events: Record<string, { part: string; on: 'click' | 'submit' }>;
  host?: { input: string; hasValue?: string; description: string };
}
export interface Layer {
  matrix?:import('./responsive').ResponsiveMatrix
  definitions: Record<string, Definition>;
  overrides: Record<string, Overrides>;
  defaults: Record<string, Overrides>;
}
export interface Product extends Layer {
  excluded?: string[];
  buildExcluded?: string[];
  intents?: Record<string,import('../../../intentPolicy').IntentSelection>;
  validation?: 'strict' | 'extended';
  layoutPresets?: Record<string, import('@alma-tokens/tokens/layout').Preset>;
  responsive?: import('@alma-tokens/core-tokens/product').Responsive;
  schemaVersion: 1;
  base: { id: string; revision: string };
  extends?: Layer & { id: string; revision: string };
}
export interface Call {
  shared?:import('./communication').SharedValues;
  record?:{key:string;values:Values};
  environment?:Values;
  runtime?:import('./environment').EnvironmentInput;
  responsive?:Values;
  interactions?: import('./interactions').InteractionOverrides;
  identity?: import('./identity').Identity;
  props?: Values;
  state?: Values;
  slots?: Record<string, Item[]>;
  children?: Record<string, Pick<Call, 'state' | 'shared' | 'children'>>;
}
export interface Diagnostic {
  code: string;
  address: string;
  reason: string;
  chain: string[];
  fix: string;
  warning?: boolean;
}
export interface Trace {
  value: Value;
  source: 'Configured' | 'Projected' | 'Inherited' | 'Local' | 'Exposed' | 'Bound' | 'Computed' | 'Caller' | 'State' | 'Environment' | 'Responsive';
  chain: string[];
  branch?: string;
  inherited?: Assignment;
  inheritedFrom?: string[];
}
export interface Node {
  models?:Record<string,import('./communication').ModelLink>;
  hidden?:boolean;
  interaction?: import('./interactions').Interaction;
  identity?: import('./identity').Identity;
  spatial?:import('./spatial').SpatialLayout;
  mediaStyle?:Record<string,string>
  envVars?: { themes:import('../../../themeScopes').ThemeContext };
  presets?: Product['layoutPresets'];
  material?: ReturnType<typeof import('../../../materials').partMaterials>;
  id: string;
  path: string;
  component: string;
  label?: string;
  glyph?: string;
  image?: ImageContent;
  search?: boolean;
  props: Values;
  slots: Record<string, Node[]>;
  event?: string;
  scope: string;
}
export interface Instance {
  media?:Record<string,ReturnType<typeof import('./responsive').resolveResponsive>>
  environment?:Record<string,import('./environment').EnvironmentReading>
  identity?: import('./identity').Identity;
  rootThemes?:import('../../../themeScopes').ThemeContext;
  scopeStyles?:import('../../../scopeColors').ScopeStyles;
  id: string;
  path: string;
  values: Values;
  traces: Record<string, Trace>;
  active: Record<string, boolean>;
  roots: Node[];
  children: Record<string, Instance>;
  issues: Diagnostic[];
}
export const core = { id: '@alma-tokens/ds-vue', revision: '1.0.0' };
export const emptyProduct = (): Product => ({
  schemaVersion: 1, base: { ...core }, definitions: {}, overrides: {}, defaults: {},
});
export const definition = (id: string, name: string, parts: Part[] = []): Definition => ({
  id, name, parts, facets: {}, slots: [], bindings: {}, locks: {}, events: {},
});
export const copy = <T>(source: T): T => JSON.parse(JSON.stringify(source));
export const validId = (id: string) => typeof id === 'string' && /^[a-z0-9_-]+$/i.test(id) && !(id in Object.prototype);
export const get = <T>(obj: Record<string, T> | undefined, id: string) =>
  obj && Object.hasOwn(obj, id) ? obj[id] : undefined;
export const address = (part: string, key: string) => part + '.' + key;
export const exposed = (def: Definition, target: string) =>
  Object.keys(def.facets).find(key => def.facets[key].target === target);
export function accepts(axis: Domain | undefined, value: unknown): value is Value {
  if (!axis) return false;
  if (axis.scalar) return (axis.scalar !== 'number' && typeof value === 'string') ||
    (axis.scalar !== 'text' && typeof value === 'number' && Number.isFinite(value));
  if (axis.range) return typeof value === 'number' && value >= axis.range.min && value <= axis.range.max;
  return axis.choices.includes(value as Value) || (!!axis.dimension && typeof value === 'number' && Number.isFinite(value) && value >= 0);
}
export const compatible = (source: Domain, target: Domain) =>
  (!source.scalar || target.scalar === source.scalar || target.scalar === 'textOrNumber') &&
  (!source.range || !!target.range && source.range.min >= target.range.min && source.range.max <= target.range.max) &&
  (!source.dimension || !!target.dimension) && source.choices.every(v => accepts(target, v));
export const isPublic = (facet: Facet) => !facet.compute && !facet.state && !facet.private;
export const publicAxes = (def: Definition): Record<string, Facet> =>
  Object.fromEntries(Object.entries(def.facets).filter(([, f]) => isPublic(f)));
export const mergeLayer = (p: Product): Layer => {
  function join(key: 'overrides' | 'defaults') {
    const result = { ...p.extends?.[key] };
    for (const [id, patch] of Object.entries(p[key])) result[id] = { ...get(result, id), ...patch };
    return result;
  }
  return { definitions: { ...p.extends?.definitions, ...p.definitions }, defaults: join('defaults'), overrides: join('overrides') };
};
// A promoted specimen keeps its root ID when parts are renamed or reordered.
// Hand-authored compositions can also have a single unambiguous root.
export function baseProperties(def: Definition, ctx: Context) {
  const children = new Set(def.slots.flatMap(s => [...s.content ?? [], ...s.fallback]));
  const roots = def.parts.filter(p => !children.has(p.id));
  const base = roots.find(p => p.id === 'root') ?? (roots.length === 1 ? roots[0] : undefined);
  const entry = base && get(ctx.catalog, base.component);
  if (!base || !entry) return [];
  const reserved = new Set([...Object.values(def.facets).map(f => f.name), ...Object.keys(def.events), ...def.slots.map(s => s.name)]);
  const names = new Set([...Object.keys(entry.axes), ...Object.keys(entry.props ?? {})]);
  return [...names].map(name => {
    const target = address(base.id, name);
    const id = 'prop_' + base.id + '_' + name;
    const meta = get(entry.props, name);
    const axis: Axis | undefined = get(entry.axes, name) ?? meta?.input;
    const owner = exposed(def, target);
    const source = get(def.bindings, target)?.source;
    const projected = Object.values(def.projections ?? {}).find(route => {
      if (route.target === target) return true;
      const [part, key] = route.target.split('.');
      const adapter = get(entry.axes, key)?.capability;
      return part === base.id && adapter && route.behavior === adapter.id && adapter.property === name;
    });
    const reason = owner ? 'Exposed as ' + def.facets[owner].name :
      projected && (projected.behavior && axis?.capability?.property === name || !def.directProps?.includes(target) && !def.privateProps?.includes(target)) ? 'Projected by ' + (def.facets[projected.source]?.name ?? projected.source) :
      source ? 'From ' + (def.facets[source]?.name ?? source) :
      axis?.recipeLocked || get(def.locks, target) ? 'Locked' :
      !axis ? 'Managed by component' :
      !validId(name) || reserved.has(name) || get(def.facets, id) ? 'Name in use' : '';
    return { id, name, target, axis, meta, reason, owner, source, private: Array.isArray(def.privateProps) && def.privateProps.includes(target) };
  });
}

// Generated inputs stay out of the authored facet map and the project JSON.
// Only explicit exceptions are stored. Bindings and Expose always take precedence.
export function componentApi(def: Definition, ctx: Context): Definition {
  const facets = { ...def.facets };
  for (const row of baseProperties(def, ctx)) {
    if (row.reason || !row.axis) continue;
    facets[row.id] = { ...row.axis, name: row.name, target: row.target, private: row.private,
      hint: row.meta?.default, required: row.meta?.required, automatic: true };
  }
  return { ...def, facets: Object.fromEntries(Object.entries(facets).sort(([, a], [, b]) =>
    (a.order ?? 100) - (b.order ?? 100))) };
}

export const axesFor = (layer: Layer, ctx: Context, component: string): Record<string, Axis> => {
  const def = get(layer.definitions, component);
  return def ? publicAxes(componentApi(def, ctx)) : get(ctx.catalog, component)?.axes ?? {};
};
export function sources(def: Definition, layer: Layer, ctx: Context): Record<string, Axis> {
  const result: Record<string, Axis> = Object.fromEntries(Object.entries(def.facets).map(([key, f]) =>
    [key, { ...f, display: f.name }]));
  for(const [id,field] of Object.entries(def.communication?.fields??{}))
    result['@'+id]={...field,initial:field.initial??undefined,display:field.kind+' · '+field.name}
  for (const part of def.parts) {
    const entry=get(ctx.catalog,part.component)
    for(const name of entry?.members?.models??[]){
      const key=address(part.id,name)
      const meta=get(entry?.props,name)?.input
      if(meta&&get(def.bindings,key))result[key]=meta
    }
    for (const [key, axis] of Object.entries(axesFor(layer, ctx, part.component))) {
      const name = 'name' in axis ? String(axis.name) : key;
      result[address(part.id, key)] = { ...axis, display: address(part.name, name) };
    }
  }
  for (const slot of def.slots) result['slot.' + slot.id] = { choices: [false, true], display: 'Supplied · ' + (slot.name ?? slot.outlet) };
  return result;
}
export const slotIcons = ['check', 'arrow-right', 'arrow-down', 'arrow-up', 'close', 'delete', 'eye', 'eye-off', 'help',
  'play', 'reset', 'moon', 'sun', 'menu', 'shuffle', 'lamp', 'function', 'console', 'drag-handle'] as const;
export const glyphs = ['search','dashedCircle','arrowDown','cross','eyeOff','heart','plus','settings', ...slotIcons];
