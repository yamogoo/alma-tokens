import { mapValue, test, type Condition } from './binding.ts';

export * from './platform.ts'
export { controlCalibration, densityReference } from './controlCalibration.ts';

export type Platform = 'desktop' | 'mobile' | 'web' | 'hmi';
export type Density = 'compact' | 'default' | 'comfortable';
export type Presentation = 'Sheet' | 'Popover';
export const controlProfile = {
  desktop: { baseSize: 16 }, mobile: { baseSize: 17 },
  web: { baseSize: 16 }, hmi: { baseSize: 21 },
} as const;
export type Environment = {
  viewport: number; container?: number; platform?: Platform; profile?: Platform;
  density?: Density; appearance?: string;
  touch?: boolean; pointer?: boolean; hover?: boolean; keyboard?: boolean;
  pixelRatio?: number; textScale?: number; reducedMotion?: boolean; safeArea?: number; keyboardHeight?: number;
  supported?: Presentation[];
};
type Cell = Presentation | 'self';
export interface PresentationRule {
  id: string; priority: number; if: Condition; then: Cell; lock?: string;
}
export interface Responsive {
  version: 1;
  templates: Record<string, { extends?: string; rules: PresentationRule[] }>;
  select: {
    extends: string;
    breakpoint: string;
    overrides: Record<string, Cell>;
    binding: { source: 'presentation' };
    fallback?: Presentation;
    slot: {
      id: 'overlay'; owner: 'select'; outlet: 'overlay'; min: 1; max: 1;
      accept: { component: 'sheet' | 'popover'; variants: Record<string, string[]>[] }[];
      fallback: string[];
    };
  };
}
export const adaptiveSelect = (): Responsive => ({
  version: 1,
  templates: { compactList: { rules: [
    { id: 'touchList', priority: 1, if: { all: [{ equals: ['narrow', true] }, { equals: ['touch', true] }] }, then: 'Sheet' },
  ] } },
  select: {
    extends: 'compactList', breakpoint: 'breakpoint/sm', overrides: {}, fallback: 'Popover',
    binding: { source: 'presentation' },
    slot: { id: 'overlay', owner: 'select', outlet: 'overlay', min: 1, max: 1, fallback: [],
      accept: [{ component: 'sheet', variants: [{ side: ['bottom'] }] },
        { component: 'popover', variants: [{ placement: ['bottom-start'] }] }] },
  },
});
export const inputs = ['narrow', 'touch', 'pointer', 'hover', 'keyboard'] as const;
const views = { Sheet: { side: 'bottom' }, Popover: { placement: 'bottom-start' } } as const;
const isView = (value: string): value is Presentation => Object.hasOwn(views, value);
function predicate(c: Condition): void {
  if (!c || typeof c !== 'object' || Object.keys(c).length !== 1) throw Error('Select.overlay invalid Condition');
  if ('not' in c) return predicate(c.not);
  if ('all' in c || 'any' in c) {
    const group = 'all' in c ? c.all : c.any;
    if (!Array.isArray(group) || !group.length) throw Error('Select.overlay empty Condition');
    return group.forEach(predicate);
  }
  if (!(('in' in c && Array.isArray(c.in) && c.in.length === 2) ||
    ('equals' in c && Array.isArray(c.equals) && c.equals.length === 2))) throw Error('Select.overlay invalid comparison');
  const [key, values] = 'in' in c ? c.in : [c.equals[0], [c.equals[1]]];
  if (!(inputs as readonly string[]).includes(key) || !Array.isArray(values) || !values.length || values.some(v => typeof v !== 'boolean'))
    throw Error('Select.overlay invalid operand ' + key);
}

export function presentationRules(doc: Responsive) {
  const { select: s } = doc;
  if (doc.version !== 1 || s?.binding?.source !== 'presentation' || s.slot?.id !== 'overlay' ||
      s.slot.owner !== 'select' || s.slot.outlet !== 'overlay' || s.slot.min !== 1 || s.slot.max !== 1 ||
      !/^breakpoint\/(sm|md|lg|xl)$/.test(s.breakpoint)) throw Error('Select.overlay invalid slot, breakpoint or Bind');
  const seen = new Set<string>(), rules = new Map<string, PresentationRule & { owner: string }>();
  function visit(id: string) {
    if (seen.has(id)) throw Error('Select.overlay extends cycle ' + [...seen, id].join(' → '));
    if (!Object.hasOwn(doc.templates, id)) throw Error('Select.overlay missing template ' + id);
    seen.add(id);
    const t = doc.templates[id];
    if (t.extends) visit(t.extends);
    for (const r of t.rules) {
      if (!/^[a-z0-9_-]+$/i.test(r.id) || r.id in Object.prototype || rules.has(r.id) || !Number.isFinite(r.priority) || (!isView(r.then) && r.then !== 'self'))
        throw Error('Select.overlay invalid or duplicate rule ' + r.id);
      predicate(r.if);
      rules.set(r.id, { ...r, owner: id });
    }
  }
  visit(s.extends);
  for (const [id, cell] of Object.entries(s.overrides)) {
    const r = rules.get(id);
    if (!r || (!isView(cell) && cell !== 'self')) throw Error('Select.overlay invalid override ' + id);
    if (r.lock) throw Error('Select.overlay.' + id + ' locked by ' + r.lock);
  }
  const allowed = new Set<Presentation>();
  for (const policy of s.slot.accept) {
    const view = policy.component === 'sheet' ? 'Sheet' : policy.component === 'popover' ? 'Popover' : undefined;
    const [axis, value] = view ? Object.entries(views[view])[0] : ['', ''];
    if (!view || allowed.has(view) || !policy.variants.length || policy.variants.some(group =>
      Object.keys(group).length !== 1 || !Array.isArray(group[axis]) || group[axis].length !== 1 || group[axis][0] !== value))
      throw Error('Select.overlay forbidden variant ' + policy.component);
    allowed.add(view);
  }
  if (s.fallback && !allowed.has(s.fallback)) throw Error('Select.overlay forbidden fallback ' + s.fallback);
  return { rules: [...rules.values()].sort((a,b) => b.priority - a.priority || a.id.localeCompare(b.id)), allowed };
}

// Only the five boolean sources are legal here. Check ties on save, including
// contexts other than the preview, without building a matrix during render.
export function validatePresentation(doc: Responsive) {
  const { rules } = presentationRules(doc);
  if (new Set(rules.map(rule => rule.priority)).size === rules.length) return;
  for (let mask = 0; mask < 2 ** inputs.length; mask++) {
    const facts = Object.fromEntries(inputs.map((key,i) => [key, Boolean(mask & (1 << i))]));
    const matches = rules.filter(rule => test(rule.if, key => facts[key]));
    if (matches.length > 1 && matches[0].priority === matches[1].priority)
      throw Error('Select.overlay conflict ' + matches[0].id + ' / ' + matches[1].id + ' ' + JSON.stringify(facts));
  }
}

export function resolvePresentation(doc: Responsive, env: Environment, threshold: number, self: Presentation = 'Popover') {
  const { rules, allowed } = presentationRules(doc);
  const width = env.container ?? env.viewport;
  if (!Number.isFinite(width) || width < 0 || !(threshold > 0)) throw Error('Select.overlay invalid width or ' + doc.select.breakpoint);
  const facts: Record<string,boolean> = { narrow: width < threshold, touch: env.touch ?? false,
    pointer: env.pointer ?? false, hover: env.hover ?? false, keyboard: env.keyboard ?? false };
  const matches = rules.filter(r => test(r.if, key => facts[key]));
  const winner = matches[0];
  const context = JSON.stringify({ width, threshold, ...facts });
  if (winner && matches[1]?.priority === winner.priority)
    throw Error('Select.overlay conflict ' + winner.id + ' / ' + matches[1].id + ' ' + context);
  const local = winner && doc.select.overrides[winner.id];
  const cell = local ?? winner?.then ?? 'self';
  const requested = mapValue(doc.select.binding, cell === 'self' ? self : cell) as Presentation;
  const supported = env.supported ?? ['Popover'];
  const reason = !allowed.has(requested) ? 'forbidden by slot' : !supported.includes(requested) ? 'unsupported by adapter' : undefined;
  const view = reason ? doc.select.fallback : requested;
  if (!view || !supported.includes(view) || !allowed.has(view))
    throw Error('Select.overlay ' + requested + ' ' + reason + ', no usable fallback ' + context);
  return { view, variant: views[view], requested, reason, width, threshold, facts, rule: winner?.id ?? 'self',
    source: local ? 'Select.overlay.' + winner.id : winner?.owner ?? 'Select', cell,
    overridden: [...matches.slice(1).map(r => r.id + ' lower priority'), ...(local ? [winner.owner + '.' + winner.id + ' local override'] : [])],
    inactive: rules.filter(r => !matches.includes(r)).map(r => r.id) };
}

export type Pilot = 'Button' | 'Input' | 'Select';
export type Dimension = number | string;
export interface ProductRules {
  version: 1 | 2;
  platformContext?:import('./platform.ts').ResolvedPlatformContext;
  authoredPlatform?:import('./platform.ts').PlatformContext;
  core: number; preset?: string;
  target: string; adapter: string; platform: Platform; profile: Platform; profileSource: string;
  density: Density; appearance: string;
  responsive?: Responsive;
  profiles: Partial<Record<Platform, { version: number; values: Record<string, Dimension> }>>;
  tokens: Record<string, { value: Dimension; profileDensity?: Partial<Record<Platform,Partial<Record<Density,string>>>>; density?: Partial<Record<Density, Dimension>>; appearance?: Record<string, number> }>;
  minimum: Record<Platform, number>;
  recipes: Record<Pilot, {
    facets: Record<string, string[]>;
    conditions: { when: Record<string,string>; bindings: Record<string,string>; color?: Record<string,string> }[];
    stateBindings: Record<string,Record<string,string>>;
    bindings: Record<string, string>; defaults: Record<string,string>; states: string[];
    slots: string[]; actions: string[];
  }>;
}
export const required = {
  Button: ['root.height','root.fontSize','root.lineHeight','hit.minTouch','hit.minTargetSize'],
  Input: ['root.height','root.minHeight','root.paddingBlock','root.paddingInlineStart','root.paddingInlineEnd',
    'input.fontSize','input.lineHeight','input.paddingInlineStart','input.paddingInlineEnd','label.fontSize','label.lineHeight','message.fontSize','message.lineHeight','root.borderWidth'],
  Select: ['trigger.height','trigger.fontSize','trigger.lineHeight','item.minHeight'],
} as const;
export function requiredProperties(name:Pilot, version:ProductRules['version']): readonly string[] {
  if (version === 1 || name !== 'Input') return required[name]
  return required.Input.flatMap(field => field === 'root.paddingBlock'
    ? ['root.paddingBlockStart','root.paddingBlockEnd'] : [field])
}
export function resolveProduct(data: ProductRules, env: Environment, trace = false) {
  if (data.version !== 1 && data.version !== 2) throw Error('Unsupported ProductDS rules version');
  if (!data.minimum)
    throw Error('Missing platform minimum');
  if((data.version===2 || data.platformContext) && (env.profile && env.profile!==data.profile || env.platform && env.platform!==data.platform))
    throw Error('Changing the ProductDS platform requires a separate build')
  const profile = env.profile ?? data.profile, platform = env.platform ?? data.platform;
  const density = env.density ?? data.density, appearance = env.appearance ?? data.appearance;
  if (!Object.hasOwn(data.profiles,profile) || !Object.hasOwn(data.minimum,platform))
    throw Error('Unsupported profile or platform ' + profile + '/' + platform);
  const scale = env.textScale ?? 1, source = data.profiles[profile];
  if (!source || !(scale > 0 && Number.isFinite(scale)) || !['compact','default','comfortable'].includes(density))
    throw Error('Unsupported context ' + JSON.stringify(env));
  if (!Number.isFinite(env.viewport) || env.viewport < 0 || (env.container != null && (!Number.isFinite(env.container) || env.container < 0)))
    throw Error('Invalid viewport or container ' + JSON.stringify(env));
  for (const key of ['touch','pointer','hover','keyboard'] as const)
    if (env[key] !== undefined && typeof env[key] !== 'boolean') throw Error('Select.overlay invalid input ' + key);
  const unsupported = (['safeArea', 'keyboardHeight', 'reducedMotion'] as const).filter(key => env[key] !== undefined);
  const context = { ...env, unsupported, profileVersion: source.version, preset: data.preset, profile, profileSource: data.version===1 && env.profile ? 'runtime' : data.profileSource, platform, density,
    appearance, textScale: scale, target: data.target, adapter: data.adapter };
  const dependencies: Record<string, Dimension> = {};
  function read(id: string, path: string[] = []): number {
    if (path.includes(id)) throw Error('Alias cycle ' + [...path,id].join(' → ') + ' ' + profile + '/' + density);
    if (typeof id !== 'string' || id in Object.prototype) throw Error('Invalid dimension reference ' + id);
    const node = data.tokens[id];
    if (node?.appearance && !Object.hasOwn(node.appearance, profile + '/' + appearance))
      throw Error('Missing appearance ' + profile + '/' + appearance + ' for ' + id);
    const value = id === 'platform/interaction/minTargetSize' ? data.minimum[platform] :
      source!.values[id] ?? node?.profileDensity?.[profile]?.[density] ?? node?.appearance?.[profile + '/' + appearance] ?? node?.density?.[density] ?? node?.value;
    if (typeof value !== 'string' && !Number.isFinite(value)) throw Error('Missing px dimension ' + [...path,id].join(' → ') + ' ' + profile + '/' + density);
    dependencies[id] = value;
    return typeof value === 'string' ? read(value, [...path,id]) : value;
  }
  const responsive = data.responsive;
  const overlay = responsive && resolvePresentation(responsive, env, read(responsive.select.breakpoint));
  function resolveRecipe(name: Pilot) {
    const recipe = data.recipes[name];
    if (!recipe) throw Error('Missing recipe ' + name);
    const selected: Record<string,string> = { ...recipe.defaults, density, appearance };
    for (const [axis, domain] of Object.entries(recipe.facets)) {
      if (selected[axis] !== undefined && !domain.includes(selected[axis]))
        throw Error(name + '.md invalid ' + axis + ' ' + selected[axis]);
    }
    const matches = recipe.conditions.filter(c => Object.entries(c.when).every(([key,value]) => selected[key] === value));
    const properties: Record<string, { token: string; raw: number; value: number; unit: 'px'; chain?: string[]; source?: string; overridden?: string[] }> = {};
    for (const key of requiredProperties(name,data.version)) {
      const edits = matches.filter(c => c.bindings[key]);
      const token = edits.at(-1)?.bindings[key] ?? recipe.bindings[key];
      if (!token) throw Error('Missing binding ' + name + '.md.' + key);
      const raw = read(token);
      const value = /\.(fontSize|lineHeight)$/.test(key) ? raw * scale : raw;
      const chain = [token];
      if (trace) while (typeof dependencies[chain.at(-1)!] === 'string') chain.push(String(dependencies[chain.at(-1)!]));
      properties[key] = { token, raw, value, unit: 'px', ...(trace ? { chain,
        source: edits.length ? JSON.stringify(edits.at(-1)!.when) : name + '.md.' + key,
        overridden: edits.length ? [recipe.bindings[key], ...edits.slice(0,-1).map(edit => edit.bindings[key])] : [],
      } : {}) };
    }
    const state = recipe.defaults.state;
    const paint = { ...recipe.stateBindings[state] };
    for (const rule of matches) Object.assign(paint, rule.color);
    return { properties, state, facets: selected, paint, slots: recipe.slots, actions: recipe.actions,
      ...(trace ? { matched: matches.map(rule => rule.when) } : {}) };
  }
  const Button = resolveRecipe('Button'), Input = resolveRecipe('Input'), Select = resolveRecipe('Select');
  const b = Button.properties, i = Input.properties;
  const minimum = Math.max(b['hit.minTargetSize'].value, env.touch ? b['hit.minTouch'].value : 0);
  const height = b['root.height'].value;
  const border = i['root.borderWidth'];
  const ratio = env.pixelRatio ?? 1;
  if (!(ratio > 0 && Number.isFinite(ratio))) throw Error('Invalid pixel ratio');
  if (border.raw > 0) border.value = Math.max(1, Math.floor(border.raw * ratio)) / ratio;
  const padding = data.version === 1 ? 2 * i['root.paddingBlock'].value
    : i['root.paddingBlockStart'].value + i['root.paddingBlockEnd'].value;
  const content = i['input.lineHeight'].value + padding + 2 * border.value;
  const inputHeight = Math.max(content, i['root.minHeight'].value, i['root.height'].value);
  const presentation = overlay?.view ?? 'Popover';
  const components = {
    Button: { ...Button, minimum, hitInset: Math.max(0, minimum - height) / 2,
      minimumSource: env.touch && minimum > b['hit.minTargetSize'].value ? 'hit.minTouch' : 'hit.minTargetSize',
      layoutHeight: Math.max(height, minimum), reason: minimum > height ? 'reserve hit area' : 'visual height sufficient' },
    Input: { ...Input, borderCorrection: border.value !== border.raw ? 'CSS border snaps to device pixels' : undefined, contentHeight: content, height: inputHeight,
      reason: inputHeight === i['root.height'].value ? 'intrinsic height' : inputHeight === content ? 'grow for content' : 'minimum height' },
    Select: { ...Select, presentation, overlay, slots: [...Select.slots, presentation === 'Sheet' ? 'dialog' : 'positioner'] },
  };
  const instructions = Object.entries(components).map(([name, c]) =>
    name + '.md · ' + (name === 'Select' ? presentation + ' ' + (overlay?.rule ?? 'self') :
      name === 'Button' ? height + 'px, reserve ' + components.Button.layoutHeight + 'px' : inputHeight + 'px minimum') + ' · ' + c.slots.join(', ') + ' · ' + c.actions.join(', ')).join('\n');
  return { context, components, dependencies, instructions };
}
