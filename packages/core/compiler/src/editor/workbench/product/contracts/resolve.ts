import {effectiveMatrix,mediaInputs,mediaTarget,resolveResponsive} from './responsive'
import {spatialIssues,isExpansion} from './spatial'
import {environmentValue,environmentOwners,type EnvironmentFrame} from './environment'
import {checkCommunication,scopeChannels,modelInputs,type Provided} from './communication';
import {resolveInteraction,checkNativeNesting} from './interactions';
import {availabilityIssues} from './availability';
import {identityErrors,instanceIdentities,registeredScreens} from './identity';
import {nodeContext,rebaseSlot,type ScopeInput} from './scopeContext';
import type {ThemeContext} from '../../../themeScopes';
import { partMaterials } from '../../../materials';
import { mapValue, projected } from './binding';
import { checkProjections, routesFor } from './projection';
import { componentContract, fieldSlotContract } from './uiKit';
import { unlimitedItems, accepts, address, axesFor, compatible, componentApi, core, exposed, get, glyphs, isPublic, mergeLayer,
  publicAxes, sources, validId, type Assignment, type Axis, type Call, type Condition, type Context, type Definition,
  type Diagnostic, type Instance, type Item, type Layer, type Node, type Part, type Product, type Result,
  type Slot, type Trace, type Value, type Values } from './model';
import { isImageContent } from '../../../imageAsset';
import { dependencies, choices, groups, matches, operands, test, validPair } from './rules';

type Report = (code: string, address: string, reason: string, fix?: string, chain?: string[], warning?: boolean) => void;

export function availableOutlets(component: string, layer: Layer, ctx: Context) {
  const nested = get(layer.definitions, component);
  if (!nested) {
    const outlets = get(ctx.catalog, component)?.outlets ?? {};
    return Object.fromEntries(Object.entries(outlets).map(([key, allowed]) => [key, [...allowed,
      ...Object.values(layer.definitions).filter(d => {
        const attached = new Set(d.slots.flatMap(s => [...s.fallback, ...s.content ?? []]));
        const roots = d.parts.filter(p => !attached.has(p.id));
        return roots.length > 0 && roots.every(p => allowed.includes(p.component));
      }).map(d => d.id)]])) as Record<string, string[]>;
  }
  return Object.fromEntries(nested.slots.filter(s => s.name).map(s => [s.id, effectiveSlot(nested,s,layer,ctx).accept.map(rule => rule.component)]));
}
export function inheritedSlot(contractId?:Slot['contractId']): Pick<Slot,'contractId'|'constraints'|'max'|'accept'> {
  return { ...(contractId && {contractId}), constraints: {max:'inherited', accept:'inherited'}, max:unlimitedItems, accept:[] };
}

// Read through to the current outlet. Stored occupants never participate in policy.
export function effectiveSlot(d:Definition, slot:Slot, layer:Layer, ctx:Context, visited=new Set<Slot>()):Slot {
  const origin = slot.constraints ?? {max:'legacyUnknown',accept:'legacyUnknown'} as const;
  if(visited.has(slot))return {...slot,accept:[],max:0};
  visited.add(slot);
  const host=d.parts.find(part=>part.id===slot.owner)?.component ?? '';
  const nested=get(layer.definitions,host);
  const source=nested?.slots.find(s=>s.name && s.id===slot.outlet);
  if(nested && !source)return {...slot,accept:[],max:0,constraints:origin};
  const parent=nested && source && effectiveSlot(nested,source,layer,ctx,visited);
  const min=parent?.min ?? (get(ctx.catalog,host)?.requiredOutlets?.includes(slot.outlet)?1:0);
  const field=fieldSlotContract(host,slot.outlet,slot.contractId);
  const max=field?.max ?? parent?.max ?? get(get(ctx.catalog,host)?.outletLimits,slot.outlet) ?? unlimitedItems;
  let accept=slot.accept;
  if(origin.accept==='inherited'){
    accept=parent?.accept ?? (availableOutlets(host,layer,ctx)[slot.outlet]??[])
      .filter(component=>!recursive(layer,d.id,component) && (!field || field.accept==='outlet' || field.accept.some(id=>id===component)))
      .map(component=>({component,variants:'all' as const}));
  }
  if(slot.filter)accept=accept.filter(({component})=>{
    const filter=slot.filter!;
    const entry=get(ctx.catalog,component);
    if(filter.content && filter.content!==(entry?'UIKit':'ProductDS'))return false;
    if(!filter.category && !filter.archetype && !filter.capability)return true;
    if(!entry?.structure)return false;
    const contract=componentContract(component,entry);
    return (!filter.category || filter.category===contract.category) &&
      (!filter.capability || contract.capabilities.includes(filter.capability)) &&
      (!filter.archetype || contract.archetype.some(type=>type===filter.archetype));
  });
  return {...slot,constraints:origin,accept,min:Math.max(min,slot.min),max:origin.max==='inherited'?max:slot.max,
    ...(parent?.locked && {locked:true}),...(parent?.reorder===false && {reorder:false})};
}

export function recursive(layer: Layer, owner: string, component: string, seen = new Set<string>()): boolean {
  if (component === owner) return true;
  const def = get(layer.definitions, component);
  if (!def || seen.has(component)) return false;
  seen.add(component);
  return def.parts.some(p => recursive(layer, owner, p.component, seen))
    || def.slots.some(s => s.accept.some(rule => recursive(layer, owner, rule.component, seen)));
}

function checkItem(item: Part | Item, ctx: Context, layer: Layer, fail: Report) {
  const entry = get(ctx.catalog, item.component);
  if (!validId(item.id) || (!entry && !get(layer.definitions, item.component))) fail('component', item.id, 'Unknown component or invalid instance ID');
  const missing = entry?.required.filter(key => !('settings' in item && get(item.settings, key) !== undefined));
  if (missing?.length) fail('adapter', item.id, 'Missing required inputs: ' + missing.join(', '), 'Choose a component with a supported adapter');
  if (['iconButton', 'input', 'button', 'switch'].includes(item.component) && !item.label?.trim()) fail('name', item.id, 'Supply an accessible name');
  if (['iconButton', 'icon'].includes(item.component) && !glyphs.includes(item.glyph ?? '')) fail('glyph', item.id, 'Choose a known glyph');
  if (item.component === 'icon' && item.label) fail('decorative', item.id, 'Decorative icons cannot have a label');
  if (item.image !== undefined && (item.component !== 'image' || !isImageContent(item.image))) fail('image', item.id, 'Choose a valid embedded image');
  if (item.search && item.component !== 'input') fail('role', item.id, 'Search requires Input');
}

// Validate all edges, including inactive branches. Presence nodes are distinct from
// "slot supplied", which is a raw input and never depends on the selected fallback.
function graph(d: Definition, layer: Layer, ctx: Context, domains: Record<string, Axis>, fail: Report) {
  for(const {key,reason} of identityErrors(d.parts))fail('identity',key,reason);
  const parts = new Map(d.parts.map(p => [p.id, p]));
  const parents = new Map<string, Slot>();
  const edges = new Map<string, Set<string>>();
  const edge = (to: string, from: string) => {
    if (!edges.has(to)) edges.set(to, new Set());
    edges.get(to)!.add(from);
  };
  const ref = (owner: string, id: string) => {
    const axis = get(domains, id);
    if (!axis) fail('reference', owner, 'Unknown or private input ' + id, 'Select a public source', [owner, id]);
    edge(owner, id);
    const [part, key] = id.split('.');
    if (key && part !== 'slot') edge(owner, '?' + part);
    return axis;
  };
  function condition(owner: string, c?: Condition) {
    if (c === undefined) return;
    if (!c || typeof c !== 'object' || Object.keys(c).length !== 1) throw Error(owner + ' invalid condition');
    if ('not' in c) return condition(owner, c.not);
    if ('all' in c || 'any' in c) {
      const group = 'all' in c ? c.all : c.any;
      if (!Array.isArray(group) || !group.length) fail('condition', owner, 'Empty condition group');
      else group.forEach(check => condition(owner, check));
      return;
    }
    if('compare' in c){
      const [key,op,value]=c.compare
      const domain=ref(owner,key)
      const valid=op==='exists'||op==='isEmpty'||(op==='isTrue'||op==='isFalse')&&accepts(domain,true)||
        op==='notEquals'&&accepts(domain,value)||op==='includes'&&typeof value==='string'&&accepts(domain,'')||
        ['greaterThan','greaterThanOrEqual','lessThan','lessThanOrEqual'].includes(op)&&typeof value==='number'&&
          !!(domain?.range||domain?.scalar==='number'||domain?.choices.every(v=>typeof v==='number'))
      if(!valid)fail('condition',owner,'Invalid typed comparison','Choose a compatible operator')
      return
    }
    if (!('equals' in c || 'in' in c)) throw Error(owner + ' unknown operator');
    const [key, values] = operands(c)[0];
    if (!Array.isArray('in' in c ? c.in : c.equals) || ('in' in c ? c.in : c.equals).length !== 2 || typeof key !== 'string')
      throw Error(owner + ' invalid comparison');
    const axis = ref(owner, key);
    if (!Array.isArray(values) || !values.length || values.some(v => !accepts(axis, v)))
      fail('operand', owner, 'Invalid comparison for ' + key, 'Choose a value from the source domain', [owner, key]);
  }
  function literal(key: string, axis: Axis | undefined, value: Assignment) {
    if (value && typeof value === 'object') {
      if (!axis?.dimension || typeof value.token !== 'string' || !accepts(axis, get(ctx.dimensions, value.token)))
        fail('token', key, 'Missing or incompatible dimension ' + value.token, 'Relink to a current size token or reset');
    } else if (!accepts(axis, value)) fail('domain', key, 'Unsupported value ' + JSON.stringify(value), 'Set a valid local override or reset');
  }
  if (!parts.size || parts.size !== d.parts.length) fail('parts', d.id, 'Provide parts with unique IDs');
  for (const p of d.parts) {
    checkItem(p, ctx, layer, fail);
    for(const issue of spatialIssues(d,p,ctx))fail('INVALID_SPATIAL',p.id,issue)
    if (p.id === 'slot' || 'props' in p || 'slots' in p) fail('part', p.id, 'Use addressed overrides and slots');
    for (const [key, value] of Object.entries(p.settings ?? {})) {
      const target = address(p.id, key);
      if (!accepts(get(domains, target), value) || ['modelValue','defaultValue'].includes(key)) fail('property', target, 'Unsupported property or value');
    }
    condition('?' + p.id, p.when);
    condition('visible/' + p.id, p.visibleWhen);
  }
  const outlets = new Set<string>();
  const names = new Set<string>();
  const unique = (name: string) => {
    if (!validId(name) || names.has(name)) fail('name', name, 'Invalid or duplicate public name');
    names.add(name);
  };
  for (const s of d.slots) {
    const key = 'slot.' + s.id;
    if (s.name !== undefined) unique(s.name);
    const outlet = address(s.owner, s.outlet);
    const host = parts.get(s.owner);
    const allowed = host && get(availableOutlets(host.component, layer, ctx), s.outlet);
    if (!allowed || outlets.has(outlet) || !validId(s.id) || d.slots.filter(x => x.id === s.id).length !== 1)
      fail('outlet', key, 'Unknown, private or duplicated insertion point ' + outlet);
    outlets.add(outlet);
    const hostDef=host&&get(layer.definitions,host.component);
    const inherited=hostDef?.slots.find(slot=>slot.id===s.outlet&&slot.name);
    const field=host && fieldSlotContract(host.component,s.outlet,s.contractId);
    if(s.contractId!==undefined && !field)fail('outlet',key,'Unknown or misplaced Field contract');
    const limit=field?.max ?? (hostDef&&inherited?effectiveSlot(hostDef,inherited,layer,ctx).max:
      host && get(get(ctx.catalog,host.component)?.outletLimits,s.outlet));
    if(limit!==undefined && s.max>limit)
      fail('count',key,'Saved maximum exceeds the UIKit limit of '+limit,'Review the slot contract', [key],s.constraints?.max==='legacyUnknown');
    if(s.constraints && ![s.constraints.max,s.constraints.accept].every(v=>['legacyUnknown','inherited','authored'].includes(v)))
      fail('policy',key,'Unknown constraint origin');
    if (!Number.isSafeInteger(s.min) || s.min < 0 || !Number.isSafeInteger(s.max) || s.max < s.min)
      fail('count', key, 'Invalid slot limits');
    edge('?' + key, '?' + s.owner);
    condition('?' + key, s.when);
    for (const id of [...s.fallback, ...s.content ?? []]) {
      if (!parts.has(id) || parents.has(id)) fail('tree', key, 'Unknown or repeated part ' + id);
      parents.set(id, s);
      edge('?' + id, '?' + key);
      if (!s.accept.some(rule => rule.component === parts.get(id)?.component)) fail('type', key, 'Forbidden child ' + id);
    }
    if(s.constraints?.accept==='inherited')continue;
    const policies=new Set<string>();
    for (const rule of s.accept) {
      const component = rule.component;
      const where = key + '/' + component;
      if (!allowed?.includes(component) || policies.has(component) ||
          field && field.accept!=='outlet' && !field.accept.some(id=>id===component))
        fail('anatomy', where, 'Unsupported or duplicate component at ' + outlet);
      policies.add(component);
      condition(where, rule.when);
      const axes = axesFor(layer, ctx, component);
      for (const id of rule.named ?? []) if (get(ctx.variants, id)?.component !== component)
        fail('variant', where, 'Missing named variant ' + id, 'Select another named set');
      for (const group of groups(rule, ctx)) {
        if (rule.variants !== 'all' && !Object.keys(group).length) fail('variant', where, 'Choose an axis or explicitly allow all variants');
        for (const [axis, values] of Object.entries(group)) {
          if (!Array.isArray(values) || !values.length || values.some(v => !accepts(get(axes, axis), v)))
            fail('variant', where, 'Invalid or private axis ' + axis, 'Choose a supported public combination');
        }
      }
      if (rule.preferred && !choices(rule, ctx, layer, rule.preferred).length) fail('preferred', where, 'Preferred values are outside the policy');
    }
  }
  for (const [key, e] of Object.entries(d.events)) {
    unique(key);
    if (e.on === 'submit' && parts.get(e.part)?.component === 'form' && parts.get(e.part)?.settings?.native === true) continue;
    if (e.on !== 'click' || !['button', 'iconButton'].includes(parts.get(e.part)?.component ?? '')) fail('event', key, 'Select a button click');
  }
  if (d.host && (parts.get(d.host.input)?.component !== 'input' || (d.host.hasValue &&
    (!get(d.facets, d.host.hasValue)?.state || d.facets[d.host.hasValue].interactionPart))))
    fail('host', d.id, 'Missing input or state for the host');
  const locals = get(layer.overrides, d.id) ?? {};
  const targets = new Set<string>();
  const interactions = new Set<string>();
  if (d.privateProps !== undefined && (!Array.isArray(d.privateProps) || d.privateProps.some(key => typeof key !== 'string')))
    fail('private', d.id, 'Expected a list of private property addresses');
  for (const [key, f] of Object.entries(d.facets)) {
    if (f.automatic !== undefined || f.private !== undefined && (typeof f.private !== 'boolean' || f.compute))
      fail('private', key, 'Invalid facet visibility');
    unique(f.name);
    if (!validId(key) || !f.choices.length || new Set(f.choices).size !== f.choices.length ||
      f.choices.some(v => !['number','boolean','string'].includes(typeof v))) fail('domain', key, 'Invalid facet domain');
    if (f.interactionPart !== undefined) {
      const native = get(domains, address(f.interactionPart, 'state'));
      if (!f.state || !parts.has(f.interactionPart) || interactions.has(f.interactionPart) ||
        !native || !compatible(f, native) || !compatible(native, f)) fail('state', key, 'Expected the states of a single component part');
      interactions.add(f.interactionPart);
    }
    if (f.target !== undefined) {
      if (get(d.bindings, f.target)) fail('source', key, 'Expose conflicts with Bind');
      const target = get(domains, f.target);
      if (!target || !parts.has(f.target.split('.')[0]) || !compatible(f, target)) fail('expose', key, 'Cannot widen ' + f.target);
      if (targets.has(f.target) || f.compute || f.state || f.initial !== undefined) fail('source', key, 'Expose owns a single target default');
      targets.add(f.target);
      edge(f.target, key);
    } else if (f.compute) {
      if (f.state || f.initial !== undefined) fail('source', key, 'Computed is read-only');
      const ids = new Set<string>();
      const result = (value: Result, at: string) => {
        if (value && typeof value === 'object' && 'ref' in value) {
          const axis = ref(key, value.ref);
          if (!axis || !compatible(axis, f)) fail('result', at, 'Incompatible result ' + value.ref);
        } else literal(at, f, value);
      };
      for (const branch of f.compute.branches) {
        if (!validId(branch.id) || ids.has(branch.id) || branch.id === 'else') fail('branch', key, 'Invalid or duplicate branch ID');
        ids.add(branch.id);
        condition(key, branch.if);
        result(branch.then, key + '/' + branch.id);
      }
      result(f.compute.else, key + '/else');
    } else {
      if (f.state && !f.interactionPart && !isExpansion(d,key) && f.choices.some(v => typeof v !== 'boolean')) fail('state', key, 'Expected a boolean state');
      literal(key, f, f.initial!);
    }
  }
  for (const [key, value] of Object.entries(locals)) {
    if (!parts.has(key.split('.')[0]) || !key.includes('.') || !get(domains, key)) fail('private', key, 'Unknown or private override');
    literal(key, get(domains, key), value);
  }
  for (const [key, b] of Object.entries(d.bindings)) {
    const target = get(domains, key);
    const source = ref(key, b.source);
    if (!target || !parts.has(key.split('.')[0]) || !key.includes('.') || targets.has(key) || get(locals, key) !== undefined)
      fail('source', key, 'Target requires exactly one owner', 'Remove Expose or use Unbind and override');
    if (!target || !source) continue;
    if (b.fallback !== undefined) literal(key, target, b.fallback);
    if (b.map) {
      const seen = new Set<Value>();
      for (const row of b.map) {
        if (seen.has(row.from) || !accepts(source, row.from)) fail('map', key, 'Invalid mapping for ' + row.from);
        seen.add(row.from);
        literal(key, target, row.to);
      }
      if (b.fallback === undefined && (source.dimension || source.range || source.choices.some(v => !seen.has(v)))) fail('map', key, 'Incomplete mapping', 'Map every value or provide fallback');
    } else if (!compatible(source, target)) fail('type', key, 'Incompatible domains', 'Use an explicit map');
    const from = parts.get(b.source.split('.')[0]);
    const to = parts.get(key.split('.')[0]);
    if (from && from !== to && b.fallback === undefined && (
      (from.when && JSON.stringify(from.when) !== JSON.stringify(to?.when)) ||
      (parents.has(from.id) && (parents.get(from.id) !== parents.get(to?.id ?? '') ||
        parents.get(from.id)!.fallback.includes(from.id) !== parents.get(from.id)!.fallback.includes(to?.id ?? '')))))
      fail('presence', key, 'Source may be absent', 'Add fallback or share the presence condition');
  }
  for (const [key, override] of Object.entries(d.variantOverrides ?? {})) {
    const target = get(domains, key);
    const source = get(d.facets, override.source);
    if (!source || !target || !parts.has(key.split('.')[0]) || !key.includes('.') ||
      !Array.isArray(override.map) || 'fallback' in override) {
      fail('map', key, 'Expected a facet and a property for this override');
      continue;
    }
    if (d.locks[key] || target.recipeLocked) fail('lock', key, 'Cannot override a locked property');
    edge(key, override.source);
    const seen = new Set<Value>();
    for (const row of override.map) {
      if (!accepts(source, row.from) || seen.has(row.from)) fail('map', key, 'Invalid override for ' + row.from);
      seen.add(row.from);
      literal(key, target, row.to);
    }
  }
  for (const [key, kind] of Object.entries(d.locks)) {
    if (targets.has(key) || !get(domains, key) || !(kind === 'value' ? get(locals, key) !== undefined : kind === 'binding' && get(d.bindings, key)))
      fail('lock', key, 'Lock requires its own value or binding', 'Remove Expose or unlock');
  }
  checkCommunication(d,ctx,domains,fail);
  for(const [id,f] of Object.entries(d.communication?.fields??{})){
    if(f.kind!=='environment'||!f.environment||!f.key)continue
    const route=ancestry(f.environment.consumer,parts,parents,'',()=>undefined)
    const frame=environmentOwners(f.key,f.environment,route,ctx)[0]
    if(frame&&/^env\.(parent|surface)\./.test(f.key)){
      const axis=f.key.split('.')[2]
      for(const key of new Set([axis,'material','intent','treatment','state','prominence'])){
        const prop=address(frame.path,key)
        if(get(domains,prop))edge('@'+id,prop)
      }
    }
  }
  checkProjections(d, domains, fail, edge);
  const done = new Set<string>();
  function visit(id: string, route: string[]) {
    if (done.has(id)) return;
    if (route.includes(id)) {
      const cycle = [...route.slice(route.indexOf(id)), id];
      fail('cycle', id, cycle.join(' → '), 'Break the circular dependency', cycle);
      return;
    }
    for (const next of edges.get(id) ?? []) visit(next, [...route, id]);
    done.add(id);
  }
  for (const id of edges.keys()) visit(id, []);
  return parents;
}

function ancestry(id:string,parts:Map<string,Part>,parents:Map<string,Slot>,prefix:string,read:(key:string)=>Value|undefined){
  const frames:EnvironmentFrame[]=[]
  const seen=new Set<string>()
  for(let owner=parents.get(id)?.owner;owner&&!seen.has(owner);owner=parents.get(owner)?.owner){
    seen.add(owner)
    const part=parts.get(owner)
    if(!part)break
    frames.push({path:prefix+part.id,component:part.component,read:key=>read(address(part.id,key))})
  }
  return frames
}

export function resolve(p: Product, ctx: Context, id: string, call: Call = {}, scopes?:ScopeInput): Instance {
  if (p.layoutPresets && ctx.catalog.container) {
    const entry = ctx.catalog.container;
    const preset = { choices: [...new Set([...entry.axes.preset.choices, ...Object.keys(p.layoutPresets)])] };
    ctx = { ...ctx, catalog: { ...ctx.catalog, container: { ...entry, axes: { ...entry.axes, preset } } } };
  }
  const layer = mergeLayer(p);
  const cache = new Map<Definition, Definition>();
  function apiOf(d: Definition) {
    if (!cache.has(d)) cache.set(d, componentApi(d, ctx));
    return cache.get(d)!;
  }
  const issues: Diagnostic[] = availabilityIssues(p,ctx,id,id,call);
  function report(path: string): Report {
    return (code, key, reason, fix = 'Edit the definition', chain = [key], warning) =>
      issues.push({ code, address: path + '/' + key, reason, fix, chain, ...(warning ? { warning } : {}) });
  }
  const problem = report(id);
  const base = p.extends ?? core;
  if (p.schemaVersion !== 1 || p.base.id !== base.id || p.base.revision !== base.revision)
    problem('base', p.base.id, 'Incompatible base revision ' + p.base.revision, 'Restore the pinned base or migrate references explicitly',
      [...Object.keys(layer.definitions), ...Object.keys(layer.defaults), ...Object.keys(layer.overrides)]);
  for (const [component, values] of Object.entries(layer.defaults)) {
    const entry = get(ctx.catalog, component);
    if (!entry || !values || typeof values !== 'object' || Array.isArray(values)) problem('default', component, 'Unknown default owner or invalid defaults');
    for (const [key, value] of Object.entries(values)) {
      const axis = get(entry?.axes, key);
      if (!axis || axis.range || (typeof value === 'object' && (!axis.dimension || !value)) ||
        !accepts(axis, typeof value === 'object' && value ? get(ctx.dimensions, value.token) : value))
        problem('default', address(component, key), 'Invalid ProductDS default', 'Reset or relink the value');
    }
  }
  for (const key of Object.keys(layer.overrides)) if (!get(layer.definitions, key)) problem('reference', key, 'Unknown override owner');
  for (const [name, def] of Object.entries(p.extends?.definitions ?? {})) {
    const current = layer.definitions[name];
    for(const part of def.parts)for(const [id,region] of Object.entries(part.spatial?.regions??{}))
      if(region.locked&&JSON.stringify(current.parts.find(p=>p.id===part.id)?.spatial?.regions[id])!==JSON.stringify(region))
        problem('lock',name+'/'+id,'Cannot replace an inherited region lock')
    for (const [key, lock] of Object.entries(def.locks)) if (get(current.locks, key) !== lock ||
      get(p.overrides[name], key) !== undefined || JSON.stringify(current.bindings[key]) !== JSON.stringify(def.bindings[key]))
      problem('lock', name + '/' + key, 'Cannot replace a base lock', 'Edit the owning product');
  }
  const visited = new Set<string>();
  function inspect(key: string, route: string[]) {
    if (route.includes(key)) {
      const cycle = [...route.slice(route.indexOf(key)), key];
      problem('recursive', key, cycle.join(' → '), 'Remove recursive content', cycle);
      return;
    }
    if (visited.has(key)) return;
    visited.add(key);
    const d = get(layer.definitions, key);
    if (!d) return;
    if (!validId(key) || get(ctx.catalog, key) || d.id !== key || typeof d.name !== 'string' || !d.name.trim()) problem('id', key, 'Duplicate or invalid component ID');
    if (d.inheritedApi) {
      const parent = get(layer.definitions, d.inheritedApi);
      if (!parent?.kitOwner || parent.kitOwner !== d.parts[0]?.component)
        problem('inheritance', d.id, 'Missing or incompatible parent API ' + d.inheritedApi);
      inspect(d.inheritedApi, [...route, key]);
    }
    for (const child of [...d.parts, ...d.slots.flatMap(s => s.accept)]) inspect(child.component, [...route, key]);
  }
  inspect(id, []);
  function run(key: string, path: string, input: Call, enabled: boolean, stack: string[], incoming: Record<string, Trace> = {},
    supplied: Record<string, Node[]> = {}, parentThemes=scopes?.registry.root, provided:Provided=new Map(), outer:EnvironmentFrame[]=[]): Instance {
    const values: Values = {}, traces: Record<string, Trace> = {}, active: Record<string, boolean> = {};
    const instance: Instance = { id: key, path, values, traces, active, roots: [], children: {}, issues: [] };
    const fail = report(path);
    const saved = get(layer.definitions, key)!;
    const d = saved && {...saved,slots:saved.slots.map(slot=>effectiveSlot(saved,slot,layer,ctx))};
    if (!d) { fail('reference', key, 'Unknown definition'); return instance; }
    if (stack.includes(key)) return instance;
    const api = apiOf(d);
    const domains = sources(d, layer, ctx);
    const before = issues.length;
    const parents = graph(d, layer, ctx, domains, fail);
    if (issues.slice(before).some(i => ['cycle', 'tree', 'parts', 'outlet', 'component'].includes(i.code))) return instance;
    const routes = routesFor(d, domains);
    if (routes.length && issues.slice(before).some(issue => !issue.warning)) return instance;
    const parts = new Map(d.parts.map(part => [part.id, part]));
    for(const id of Object.keys(input.interactions??{}))if(!parts.has(id))
      fail('INVALID_INTERACTION_TARGET',id,'Unknown interaction owner','Reset the instance override');
    for(const part of p.extends?.definitions[key]?.parts??[])if(part.interaction?.locked&&
      JSON.stringify(parts.get(part.id)?.interaction)!==JSON.stringify(part.interaction))
      fail('LOCKED_INTERACTION',part.id,'Inherited interaction is locked','Restore the pinned configuration');
    // Layout ownership is independent of facet decisions and material selection.
    const contexts=new Map<string,ThemeContext>();
    function contextFor(part:Part):ThemeContext|undefined {
      if(!scopes||!parentThemes)return;
      const cached=contexts.get(part.id);
      if(cached)return cached;
      const owner=parents.get(part.id)?.owner;
      const parent=owner&&parts.has(owner)?contextFor(parts.get(owner)!)!:parentThemes;
      const themes=nodeContext(scopes,parent,ctx.catalog,path+'/'+part.id,part.component);
      contexts.set(part.id,themes);
      return themes;
    }
    if(scopes)for(const part of d.parts)contextFor(part);
    const locals = get(layer.overrides, key);
    const resolveAssignment = (v?: Assignment) => typeof v === 'object' && v ? get(ctx.dimensions, v.token) : v;
    const token = (v?: Assignment) => v && typeof v === 'object' ? [v.token] : [];
    function inherited(part: Part, axis: string): { value?: Assignment; chain: string[] } {
      const component = part.component;
      const nested = get(layer.definitions, component);
      if (nested) {
        const f = get(apiOf(nested).facets, axis);
        if (f?.target) {
          const local = get(layer.overrides[component], f.target);
          const [pid, prop] = f.target.split('.');
          const child = nested.parts.find(p => p.id === pid);
          if (local !== undefined || !child || recursive(layer, component, child.component))
            return { value: local, chain: [component + '/' + f.target] };
          const configured = get(child.settings, prop);
          if (configured !== undefined) return { value: configured, chain: [component + '/settings/' + f.target] };
          const base = inherited(child, prop);
          return { value: base.value, chain: [component + '/' + f.target, ...base.chain] };
        }
        return { value: f?.initial, chain: [address(component, axis)] };
      }
      const patch = get(get(layer.defaults, component), axis);
      const builtin = get(get(ctx.catalog, component)?.axes, axis)?.initial;
      return { value: patch ?? builtin, chain: [(patch === undefined ? 'UIKit' : get(p.defaults[component], axis) !== undefined ? 'ProductDS' : p.base.id)
        + '/' + address(component, axis)] };
    }
    function put(name: string, value: Value | undefined, source: Trace['source'], chain: string[], extra: Partial<Trace> = {}) {
      if (value === undefined) return;
      if (!accepts(get(domains, name), value)) {
        fail('domain', name, 'Value outside domain: ' + value, 'Set a permitted local default', chain);
        return;
      }
      values[name] = value;
      traces[name] = { value, source, chain, ...extra };
    }
    for (const [name, child] of Object.entries(input.children ?? {})) {
      if (!parts.has(name) || Object.keys(child).some(k => k !== 'state' && k !== 'shared' && k !== 'children'))
        fail('private', name, 'Only host state can cross a nested boundary', 'Use the published API');
    }
    const frames=(pid:string)=>[...ancestry(pid,parts,parents,path+'/',read),...outer]
    function consume(name:string){
      const id=name.slice(1)
      const f=get(d.communication?.fields,id)
      if(f?.kind!=='environment'||!f.environment||!f.key||get(instance.environment,id))return
      const part=parts.get(f.environment.consumer)
      if(!part)return
      const runtime=input.runtime
      const snap=runtime?.snapshot
      const result=environmentValue(f,ctx,path+'/'+part.id,frames(part.id),d.communication?.isolate?new Map():provided,
        contextFor(part),scopes,runtime,input.environment)
      if(!result)return
      if(snap){
        const row=get(snap.values,path+'/'+id)
        if(snap.schemaVersion!==1||snap.revision!==p.base.revision||snap.scope!==stack[0]&&snap.scope!==path||
          !row||row.key!==f.key||row.kind!==result.kind||!['resolved','fallback','unavailable'].includes(row.status)||
          (row.status==='unavailable'?f.required||row.value!==undefined:!accepts(f,row.value))){
          fail('INVALID_ENVIRONMENT_SNAPSHOT',id,'Missing or incompatible hydration value')
          return
        }
        result.status=row.status;result.value=row.value;result.origin=row.origin
        result.deferred=row.deferred;result.provider=row.provider
      }
      ;(instance.environment??={})[id]=result
      if(result.status==='invalid'||result.status==='blocked')fail('ENVIRONMENT_'+result.status.toUpperCase(),id,'Unavailable or incompatible '+f.key,'Provide a compatible value or fallback')
      else put(name,result.value,'Environment',[f.key,result.provider,result.origin])
      return get(values,name)
    }
    const channels=scopeChannels(d,path,input,provided,fail)
    if(input.record&&!input.record.key?.trim())fail('INVALID_RECORD',path,'Stable record key required')
    for(const [name,value] of Object.entries(channels.values))put(name,value,'State',channels.chains.get(name)!)
    const args: Values = {};
    const direct = new Map<string, string>();
    for (const [name, f] of Object.entries(api.facets)) {
      if (f.automatic && f.target) direct.set(f.target, name);
    }
    for (const [name, val] of Object.entries(input.props ?? {})) {
      const f = get(api.facets, name);
      if (!f || !isPublic(f) || val !== undefined && !accepts(f, val)) fail('private', name, 'Private, locked, computed or invalid public input', 'Use a declared editable facet');
      else if (val !== undefined) args[name] = val;
    }
    for (const [name, val] of Object.entries(input.state ?? {})) {
      const f = get(d.facets, name);
      if (!f?.state || !accepts(f, val)) fail('state', name, 'Undeclared or invalid state');
    }
    for (const name of [...Object.keys(input.slots ?? {}), ...Object.keys(supplied)]) {
      if (!d.slots.some(s => s.id === name && s.name)) fail('slot', name, 'Unknown or private slot');
    }
    for (const [name, list] of Object.entries(input.slots ?? {})) {
      if (!Array.isArray(list)) {
        fail('content', name, 'Opaque content cannot be verified', 'Use a typed list of catalog instances');
        return instance;
      }
    }
    const content = (s: Slot) => get(input.slots, s.id) ?? get(supplied, s.id);
    for (const s of d.slots) put('slot.' + s.id, (content(s)?.length ?? s.content?.length ?? 0) > 0, 'Caller', ['supplied/' + s.id]);
    if(p.matrix||p.extends?.matrix){
      const providers=effectiveMatrix(p).providers
      for(const part of d.parts){
        const target=path+'/'+part.id
        const meta=mediaTarget(p,ctx,target)
        const env=mediaInputs(ctx,input,target,meta?.ancestors,providers)
        for(const [name,facet] of Object.entries(d.facets)){
          const value=get(args,name)??get(input.state,name)??resolveAssignment(facet.initial)
          if(value!==undefined)env[name]=value
        }
        const result=resolveResponsive(p,ctx,target,env)
        for(const issue of result.issues)fail('RESPONSIVE',target,issue)
        for(const key of result.unavailable)fail('MISSING_MEDIA_CONTEXT',target,key,'Provide the declared environment',[key],true)
        if(result.issues.length)continue
        ;(instance.media??={})[part.id]=result
        for(const [axis,value] of Object.entries(result.props)){
          if(!get(domains,address(part.id,axis)))continue
          const winner=result.winners[axis]
          const id=address(part.id,axis)
          if(!get(d.bindings,id)&&!get(d.locks,id)){
            put(id,value,'Responsive',[...winner.chain,winner.rule.id])
            const facet=exposed(d,id)
            if(facet)put(facet,value,'Responsive',[...winner.chain,winner.rule.id])
          }
        }
      }
    }
    function present(pid: string): boolean {
      if (Object.hasOwn(active, pid)) return active[pid];
      const part = parts.get(pid);
      const slot = parents.get(pid);
      if (!part) return false;
      const included = !slot || (slotActive(slot) && (content(slot) === undefined && (slot.content ?? slot.fallback).includes(pid)));
      return active[pid] = !!(enabled && included && instance.media?.[pid]?.props.render!==false && (!part.when || test(part.when, readActive)));
    }
    function slotActive(slot: Slot) {
      return active['slot.' + slot.id] = present(slot.owner) && (!slot.when || test(slot.when, readActive));
    }
    function readActive(name: string): Value | undefined {
      const [pid, prop] = name.split('.');
      return prop && pid !== 'slot' && !present(pid) ? undefined : read(name);
    }
    function read(name: string): Value | undefined {
      if (Object.hasOwn(values, name)) return values[name];
      if(name.startsWith('@'))return consume(name)
      const f = get(d.facets, name);
      const projection = projected(name, routes, read);
      if (projection) {
        put(name, projection.value, 'Projected', [name, projection.source, ...traces[projection.source]?.chain ?? []]);
      } else if (f?.compute) {
        const b = f.compute.branches.find(row => test(row.if, readActive));
        const result = b ? b.then : f.compute.else;
        const branch = b?.id ?? 'else';
        const refs = [...new Set(f.compute.branches.slice(0, b ? f.compute.branches.indexOf(b) + 1 : undefined)
          .flatMap(row => operands(row.if).map(([id]) => id)))];
        const linked = result && typeof result === 'object' && 'ref' in result;
        const value = linked ? readActive(result.ref) : resolveAssignment(result);
        if (value === undefined) fail('result', name, 'Unavailable computation result', 'Choose an active source');
        put(name, value, 'Computed', [name + '/' + branch, ...refs, ...linked ? [result.ref] : token(result)], { branch });
      } else if (f?.state) {
        put(name, get(input.state, name) ?? resolveAssignment(f.initial), 'State', ['host/' + name]);
      } else if (f && !f.target) {
        const arg = get(args, name);
        put(name, arg ?? resolveAssignment(f.initial), arg === undefined ? 'Local' : 'Caller', get(incoming, name)?.chain ?? [name, ...token(f.initial)]);
      } else {
        const target = f?.target ?? name;
        const [pid, axis] = target.split('.');
        const part = parts.get(pid);
        if (!part || !axis) return;
        const parent = inherited(part, axis);
        const local = get(locals, target);
        const configured = get(part.settings, axis);
        const selected = local ?? configured ?? parent.value;
        const binding = get(d.bindings, target);
        const pub = exposed(d, target);
        const inheritedTrace = local !== undefined && configured !== undefined
          ? { inheritedFrom: ['settings/' + target], inherited: configured }
          : { inheritedFrom: parent.chain, ...(parent.value === undefined ? {} : { inherited: parent.value }) };
        // Read the incoming state, never the remapped output. Unspecified
        // properties keep their normal binding, exposure or inherited value.
        const override = !f && get(d.variantOverrides, target);
        const replacement = override && get(d.facets, override.source) && Array.isArray(override.map)
          ? mapValue(override, read(override.source)) : undefined;
        if (override && replacement !== undefined) {
          put(name, replacement, 'Bound', [target, override.source, ...traces[override.source]?.chain ?? []], inheritedTrace);
        } else if (binding) {
          const source = readActive(binding.source);
          const value = mapValue(binding, source);
          if (value === undefined && present(pid)) fail('binding', target, 'Unresolved binding', 'Supply a fallback');
          put(name, value, 'Bound', [target, binding.source, ...traces[binding.source]?.chain ?? ['fallback']], inheritedTrace);
        } else if (pub && !f) {
          put(name, read(pub), 'Exposed', [target, pub, ...traces[pub]?.chain ?? []], inheritedTrace);
        } else {
          const inputId = f ? name : direct.get(target);
          const arg = inputId && get(args, inputId);
          const value = arg ?? resolveAssignment(selected);
          if (f && value === undefined) fail('default', name, 'No effective default', 'Set a local override on ' + target);
          put(name, value, arg !== undefined ? 'Caller' : local !== undefined ? 'Local' : configured !== undefined ? 'Configured' : 'Inherited',
            arg !== undefined ? get(incoming, inputId!)?.chain ?? ['caller/' + inputId] :
              [...local !== undefined ? [key + '/' + target] : configured !== undefined ? ['settings/' + target] : parent.chain, ...token(selected)], inheritedTrace);
        }
      }
      return get(values, name);
    }
    for (const name of Object.keys(domains)) read(name);
    for (const [target, id] of direct) {
      const value = get(args, id) ?? get(values, target);
      if (value !== undefined) values[id] = value;
    }
    for (const part of d.parts) present(part.id);
    function materialize(item: Item, visible: boolean, outlets: Record<string, Node[]>, incoming: Record<string, Trace>, themes:ThemeContext|undefined, external = false, via = parents.get(item.id)): Node[] {
      const props = item.props ?? {};
      const location = path + '/' + item.id;
      const hidden=!external&&parts.get(item.id)?.visibleWhen
      const adaptive=instance.media?.[item.id]
      const visibility={...(hidden&&!test(hidden,readActive)||adaptive?.props.visible===false?{hidden:true}:{}),
        ...adaptive&&Object.keys(adaptive.style).length&&{mediaStyle:adaptive.style}}
      const layout=!external&&parts.get(item.id)?.spatial
      const spatial=layout&&{...layout,...adaptive?.props.columns&&{columns:Number(adaptive.props.columns)},...adaptive&&{media:{...adaptive?.props.direction&&{direction:adaptive.props.direction as typeof layout.direction},
        ...adaptive?.props.layoutType&&{type:adaptive.props.layoutType as typeof layout.type},
        ...adaptive?.props.interaction&&{interaction:adaptive.props.interaction as typeof layout.interaction}}}}
      const interaction=resolveInteraction(d,item,ctx,external?undefined:get(input.interactions,item.id),fail,domains);
      if (external) {
        const start = issues.length;
        checkItem(item, ctx, layer, fail);
        for(const error of identityErrors([...d.parts,item]))fail('identity',error.key,error.reason);
        if (issues.length !== start) return [];
      }
      const nested = get(layer.definitions, item.component);
      if (nested) {
        for(const [key,ref] of Object.entries(nested.communication?.forward??{})){
          const from=get(nested.communication?.events,key)
          const to=get(d.communication?.events,ref)
          if(!from?.exposed||!to?.publishers.includes(item.id)||Object.keys(from.payload).length!==Object.keys(to.payload).length||
            Object.entries(from.payload).some(([id,domain])=>!get(to.payload,id)||!compatible(domain,to.payload[id])))
            fail('COMMUNICATION_SCOPE_VIOLATION',item.id,'Incompatible forwarded event','Declare matching public payloads')
        }
        const state = get(input.children, item.id);
        const child = run(item.component, location, { props, slots: item.slots, state: state?.state, children: state?.children,shared:state?.shared,
          record:input.record,runtime:input.runtime,environment:input.environment,responsive:input.responsive },
          visible, [...stack, key], incoming, outlets, themes,channels.through(via,providedValues,domains,readActive),frames(item.id));
        instance.children[item.id] = child;
        return visible ? [{ id: item.id, ...visibility, ...(interaction && {interaction}), ...(item.identity && {identity:item.identity}), path: location, component: item.component, scope: path, ...(themes && {envVars:{themes}}),
          props: Object.fromEntries(Object.keys(publicAxes(apiOf(nested))).map(k => [k, child.values[k]])), slots: { default: child.roots } }] : [];
      }
      const axes = axesFor(layer, ctx, item.component);
      if (item.slots && Object.keys(item.slots).length) fail('slot', location, 'Use declared composition slots for insertion');
      const effective: Values = {};
      for (const [axis, descriptor] of Object.entries(axes)) {
        const value = get(props, axis) ?? resolveAssignment(get(layer.defaults[item.component], axis) ?? descriptor.initial);
        if (value !== undefined && accepts(descriptor, value)) effective[axis] = value;
      }
      for (const [axis, value] of Object.entries(props)) if (!accepts(get(axes, axis)??(!external&&get(d.bindings,address(item.id,axis))?get(modelInputs(ctx,item.component),axis):undefined), value))
        fail('private', location + '/' + axis, 'Unsupported property');
      // Vue props without a finite product axis are only supplied by the
      // validated public call. Never forward keys from arbitrary slot records.
      if (!external) for (const [target, id] of direct) {
        const [owner, name] = target.split('.');
        if (owner === item.id && !get(axes, name) && get(args, id) !== undefined) effective[name] = args[id];
      }
      const models:NonNullable<Node['models']>={}
      if(!external)for(const name of Object.keys(modelInputs(ctx,item.component))){
        const binding=get(d.bindings,address(item.id,name))
        if(!binding)continue
        const value=get(props,name)
        if(value!==undefined)effective[name]=value
        if(binding.mode==='twoWay'){
          const link=channels.links.get(binding.source)
          if(link)models[name]={...link,write:binding.write}
        }
      }
      if (visible && !validPair(effective)) fail('combination', location, 'Debug requires high prominence');
      const event = !external && Object.keys(d.events).find(k => d.events[k].part === item.id);
      const selectionInherited = (incoming.material?.source === 'Inherited' || !incoming.material && props.material === undefined)
        && get(layer.defaults[item.component], 'material') === undefined;
      const material = partMaterials(ctx.surfaceMaterials ?? {}, ctx.catalog[item.component]?.name, effective, selectionInherited);
      return visible ? [{ id: item.id, ...visibility, ...(spatial&&{spatial}), ...(Object.keys(models).length&&{models}), ...(interaction && {interaction}), ...(item.identity && {identity:item.identity}), path: location, component: item.component, scope: path, ...(themes && {envVars:{themes}}), props: effective,
        ...(item.component === 'container' && p.layoutPresets ? { presets: p.layoutPresets } : {}),
        ...(material ? { material } : {}), slots: outlets,
        ...(item.label ? { label: item.label } : {}), ...(item.glyph ? { glyph: item.glyph } : {}),
        ...(item.image ? { image: item.image } : {}),
        ...(item.search ? { search: true } : {}), ...(event ? { event } : {}) }] : [];
    }
    const providedValues=channels.provide(readActive)
    const used = new Set(parts.keys());
    function build(part: Part): Node[] {
      const props: Values = {}, inputs: Record<string, Trace> = {}, outlets: Record<string, Node[]> = {};
      for (const axis of Object.keys({...modelInputs(ctx,part.component),...axesFor(layer, ctx, part.component)})) {
        const trace = get(traces, address(part.id, axis));
        if (trace) {
          if (trace.source !== 'Inherited' || !get(layer.definitions, part.component)) props[axis] = trace.value;
          inputs[axis] = trace;
        }
      }
      for (const slot of d.slots.filter(s => s.owner === part.id)) {
        const on = slotActive(slot);
        const suppliedItems = get(input.slots, slot.id);
        const items = [...slot.fallback, ...slot.content ?? []].flatMap(id => build(parts.get(id)!));
        const nodes = suppliedItems !== undefined ? suppliedItems.flatMap(item => {
          if (!item || typeof item !== 'object' || !validId(item.id) || used.has(item.id)) {
            fail('content', slot.id, 'Expected a unique typed slot item', 'Provide a catalog ID and public props, not an opaque VNode');
            return [];
          }
          used.add(item.id);
          const parent=contexts.get(part.id);
          const themes=parent&&scopes?nodeContext(scopes,parent,ctx.catalog,path+'/'+item.id,item.component):undefined;
          return materialize(item, on, {}, {}, themes, true, slot);
        }) : get(supplied, slot.id) ?? items;
        if (on) {
          if(scopes && nodes===get(supplied,slot.id))rebaseSlot(nodes,scopes,contexts.get(part.id)!,ctx.catalog);
          if (nodes.length < slot.min || nodes.length > slot.max)
            fail('count', slot.id, 'Expected ' + slot.min + '–' + slot.max + ' items, got ' + nodes.length);
          const accepted: Node[] = [];
          for (const node of nodes) {
            const policy = slot.accept.find(rule => rule.component === node.component);
            if (!policy || (policy.when && !test(policy.when, readActive)) || !groups(policy, ctx).some(group => matches(group, node.props)))
              fail('policy', slot.id + '/' + node.id, 'Disallowed ' + node.component + ' in this context', 'Replace, edit Show when or restore layout', [slot.id, node.id]);
            else accepted.push(node);
          }
          if (accepted.length || content(slot) !== undefined || slot.content !== undefined)
            outlets[slot.outlet] = accepted.length <= slot.max ? accepted : [];
        }
      }
      return materialize({ ...part, props }, present(part.id), outlets, inputs, contexts.get(part.id));
    }
    instance.roots = d.parts.filter(part => !parents.has(part.id)).flatMap(build);
    return instance;
  }
  const result = run(id, id, call, true, []);
  checkNativeNesting(result.roots,ctx,problem);
  if(call.identity){
    const component=get(layer.definitions,id)?.kitOwner??id
    for(const issue of identityErrors([{id,component,identity:call.identity}]))problem('identity',id,issue.reason)
    result.identity=call.identity
  }
  try {
    registeredScreens(layer);
    instanceIdentities(result);
  } catch (error) { problem('identity',id,String(error)); }
  if(scopes) {
    result.scopeStyles=scopes.styles;
    result.rootThemes=scopes.registry.root;
  }
  result.issues = issues;
  return result;
}

// Public callers use API names. Authored cross-definition edges always use IDs.
export function resolvePublic(product: Product, ctx: Context, id: string, call: Call): Instance {
  const layer = mergeLayer(product);
  const errors: Diagnostic[] = [];
  function convert(component: string, source: Call, path: string): Call {
    const def = get(layer.definitions, component);
    if (!def) return source;
    const api = componentApi(def, ctx);
    const result: Call = {interactions:source.interactions,environment:source.environment,runtime:source.runtime};
    for(const [key,value] of Object.entries(source.shared??{})){
      const field=get(def.communication?.fields,key)
      if(field?.kind==='state'&&field.exposed)(result.shared??={})[key]=value
      else errors.push({code:'private',address:path+'/'+key,chain:[key],reason:'Private shared state',fix:'Expose the field first'})
    }
    const unknown = (key: string) => errors.push({ code: 'private', address: path + '/' + key,
      chain: [path, key], reason: 'Unknown or private API name', fix: 'Use a published name' });
    for (const bag of ['props','state'] as const) {
      for (const [name, value] of Object.entries(source[bag] ?? {})) {
        const entry = Object.entries(api.facets).find(([,f]) => f.name === name && (bag === 'state' ? f.state && !f.private : isPublic(f)));
        if (!entry && bag==='props' && (name==='id'||name==='screenId') && typeof value==='string') {
          (result.identity??={})[name]=value;
          continue;
        }
        if (entry) (result[bag] ??= {})[entry[0]] = value;
        else unknown(name);
      }
    }
    for (const [key, f] of Object.entries(api.facets)) {
      if (isPublic(f) && f.required && result.props?.[key] === undefined)
        errors.push({ code: 'required', address: path + '/' + key, reason: 'Missing ' + f.name, fix: 'Supply a value', chain: [key] });
    }
    for (const [name, content] of Object.entries(source.slots ?? {})) {
      const slot = def.slots.find(s => s.name === name);
      if (!slot || !Array.isArray(content)) { unknown(name); continue; }
      (result.slots ??= {})[slot.id] = content.map(item => {
        if (!item || typeof item !== 'object' || typeof item.component !== 'string') return item;
        const next = convert(item.component, { props: item.props, slots: item.slots }, path + '/' + item.id);
        return { ...item, ...(next.identity&&{identity:next.identity}), props: next.props, slots: next.slots };
      });
    }
    return result;
  }
  const tree = resolve(product, ctx, id, convert(id, call, id));
  tree.issues.push(...errors);
  return tree;
}

// A session is owned by a single immutable definition/context pair and caller.
// Reuse unrelated branches while typing in a root controlled text field.
// Structural conditions, context providers and mapped writes use full resolution.
export function componentSession(p:Product,ctx:Context,id:string,scopes?:ScopeInput){
  const d=get(mergeLayer(p).definitions,id)
  const direct=new Map<string,string>()
  if(d)for(const [target,b] of Object.entries(d.bindings)){
    const [part,key]=target.split('.')
    if(key!=='modelValue'||!b.source.startsWith('@')||b.mode!=='twoWay'||b.map||b.fallback!==undefined||
      Object.values(d.communication?.provide??{}).includes(b.source)||dependencies(d,target).length||
      dependencies(d,b.source).length!==1||d.slots.some(s=>s.content?.includes(part)||s.fallback.includes(part)))continue
    const f=get(d.communication?.fields,b.source.slice(1))
    if(f?.kind==='state'&&f.scalar==='text'&&!f.nullable&&!f.readonly)direct.set(b.source.slice(1),target)
  }
  let last:Instance|undefined
  let signature:string|undefined
  let indexes=new Map<string,number>()
  return (call:Call={})=>{
    if(!direct.size)return resolve(p,ctx,id,call,scopes)
    const {shared,...rest}=call
    const key=JSON.stringify(rest)
    const fields=Object.entries(shared??{})
    if(last&&key===signature&&!last.issues.length&&fields.length===direct.size&&
      fields.every(([id,value])=>indexes.has(id)&&typeof value==='string')){
      let next=last
      for(const [id,value] of fields){
        if(next.values['@'+id]===value)continue
        const target=direct.get(id)!
        const index=indexes.get(id)!
        const node=next.roots[index]
        const roots=next.roots.slice()
        roots[index]={...node,props:{...node.props,modelValue:value!}}
        const values={...next.values,['@'+id]:value!,[target]:value!}
        const channel={...next.traces['@'+id],value:value!,chain:[next.path+'/state/'+id]}
        const traces={...next.traces,['@'+id]:channel,[target]:{...next.traces[target],value:value!,chain:[target,'@'+id,...channel.chain]}}
        next={...next,roots,values,traces}
      }
      return last=next
    }
    signature=key
    last=resolve(p,ctx,id,call,scopes)
    indexes=new Map()
    last.roots.forEach((node,i)=>{
      const field=node.models?.modelValue?.field
      if(field&&direct.get(field)===node.id+'.modelValue'&&last?.traces[node.id+'.modelValue']?.source==='Bound')indexes.set(field,i)
    })
    return last
  }
}

// Check an immutable candidate before it can reach editBrand. Keep unrelated
// diagnostics on unfinished definitions from preventing a repair.
export function validateCompositionChange(product:Product,next:Product,ctx:Context,id:string){
  const before=mergeLayer(product).definitions[id];
  const layer=mergeLayer(next);
  const after=layer.definitions[id];
  const diagnostics:Diagnostic[]=[];
  const instance=resolve(next,ctx,id);
  function reject(slot:Slot,code:string,reason:string,fix:string){
    diagnostics.push({code,address:id+'/slot.'+slot.id,reason,fix,chain:[slot.owner,slot.id]});
  }
  const components=new Map(before.parts.map(n=>[n.id,n.component]));
  const changed=new Set(after.parts.filter(n=>components.get(n.id)!==n.component).map(n=>n.id));
  const replaced=(slot:Slot)=>[...slot.content??[],...slot.fallback].some(id=>changed.has(id));
  for(const prior of before.slots){
    const slot=after.slots.find(s=>s.id===prior.id);
    if(prior.contractId && slot && slot.contractId!==prior.contractId)
      reject(prior,'SLOT_CONTRACT_PINNED','The Field contract is pinned','Reset to the pinned contract');
    if(slot && !replaced(prior) && JSON.stringify(prior)===JSON.stringify(slot))continue;
    const contract=effectiveSlot(before,prior,layer,ctx);
    const pinned=product.extends?.definitions[id]?.slots.find(s=>s.id===prior.id)?.locked;
    if(contract.locked && (replaced(prior)||pinned&&!slot?.locked||JSON.stringify({...prior,locked:slot?.locked})!==JSON.stringify(slot)))
      reject(prior,'SLOT_LOCKED','This slot is locked','Unlock at the source');
    if(contract.reorder===false && slot){
      for(const key of ['content','fallback'] as const){
        const old=prior[key]??[], list=slot[key]??[];
        if(old.filter(x=>list.includes(x)).join('/')!==list.filter(x=>old.includes(x)).join('/'))
          reject(prior,'SLOT_ORDER','This slot has a fixed order','Enable reordering in Inspector');
      }
    }
  }
  for(const raw of after.slots){
    const prior=before.slots.find(s=>s.id===raw.id);
    if(prior && !replaced(raw) && JSON.stringify(prior)===JSON.stringify(raw))continue;
    const slot=effectiveSlot(after,raw,layer,ctx);
    for(const key of ['content','fallback'] as const){
      const list=slot[key];
      if(!list || key==='fallback' && !list.length && slot.content)continue;
      const count=list.filter(child=>instance.active[child]!==false).length;
      if(slot.contractId && prior?.contractId!==slot.contractId && list.length>slot.max)
        reject(slot,'SLOT_CAPACITY_EXCEEDED','The selected Field contract cannot hold '+list.length+' saved items','Keep the current contract');
      const active=instance.active['slot.'+slot.id]!==false && (key==='content'||!slot.content);
      if(active && count>slot.max)reject(slot,'SLOT_CAPACITY_EXCEEDED','This slot is full. Maximum '+slot.max+', requested '+count,'Remove or replace an item');
      if(active && count<slot.min)reject(slot,'SLOT_MIN_CARDINALITY_VIOLATED','This slot requires at least '+slot.min+' items','Replace instead of removing');
      for(const child of list){
        const node=after.parts.find(n=>n.id===child);
        if(node && !slot.accept.some(rule=>rule.component===node.component))
          reject(slot,'SLOT_COMPONENT_NOT_ACCEPTED','This slot does not accept '+node.component,'Choose a compatible component');
      }
    }
  }
  const errors=instance.issues.filter(i=>!i.warning);
  if(errors.length){
    const previous=resolve(product,ctx,id).issues;
    diagnostics.push(...errors.filter(i=>!previous.some(old=>!old.warning && old.address===i.address && old.reason===i.reason)));
  }
  return {allowed:!diagnostics.length,diagnostics,availableActions:[...new Set(diagnostics.map(i=>i.fix))]};
}
export function checkCompositionChange(product:Product,next:Product,ctx:Context,id:string){
  const result=validateCompositionChange(product,next,ctx,id);
  if(!result.allowed)throw Object.assign(Error(result.diagnostics.map(i=>i.reason+' · '+i.fix).join('\n')),result);
}
