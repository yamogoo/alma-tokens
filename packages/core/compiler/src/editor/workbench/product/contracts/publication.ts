import { parseTokenJson } from '../../../importSafety';
import { baseProperties, componentApi, copy, definition, get, mergeLayer, publicAxes, sources,
  type Context, type Definition, type Facet, type Product, type Value } from './model';
import { part } from './examples';
import { booleanDomain, routesFor } from './projection';
import { effectiveSlot, resolve } from './resolve';

export const kitId = (component: string) => 'kit-' + component;
export function kitProduct(product: Product, ctx: Context, component: string) {
  const id = kitId(component);
  const saved = get(mergeLayer(product).definitions, id);
  if (saved && saved.kitOwner !== component) throw Error('Component ID is already in use: ' + id);
  const entry = ctx.catalog[component];
  const d = saved ?? definition(id, entry.name, [part('root', component, entry.name)]);
  if (!saved) {
    d.kitOwner = component;
    d.parts[0].name = entry.name;
    const fields = new Set(entry.publish);
    d.privateProps = baseProperties(d, ctx).filter(row => !fields.has(row.name)).map(row => row.target);
  }
  return { ...product, definitions: { ...product.definitions, [id]: d } };
}

// Pin the selected API as part of the promoted composition. Other parts and
// local defaults stay instance-owned. Reset can take a fresh parent snapshot.
export function inheritApi(product: Product, d: Definition, parent: Definition) {
  if (!parent.kitOwner || d.parts[0]?.component !== parent.kitOwner || d.id === parent.id)
    throw Error('Incompatible component API parent');
  const { facets, bindings, projections, locks, privateProps, directProps, variantOverrides } = copy(parent);
  Object.assign(d, { inheritedApi: parent.id, facets, bindings, projections, locks, privateProps, directProps, variantOverrides });
  const defaults = mergeLayer(product).overrides[parent.id] ?? {};
  if (product.overrides[d.id]) {
    for (const key of Object.keys(product.overrides[d.id])) if (key.startsWith('root.') && product.definitions[d.id]) delete product.overrides[d.id][key];
  }
  const patch = product.overrides[d.id] ??= {};
  for (const target of Object.keys(bindings)) delete patch[target];
  Object.assign(patch, copy(defaults));
}

export type PublicType =
  | { kind: 'boolean' | 'number' | 'string' | 'textOrNumber' }
  | { kind: 'enum'; values: Value[]; dimension?: boolean }
  | { kind: 'token' | 'component' | 'object' | 'array' | 'reference'; ref: string };

export function propertyType(f: Facet): PublicType {
  if (booleanDomain(f)) return { kind: 'boolean' };
  if (f.range || f.scalar === 'number') return { kind: 'number' };
  if (f.scalar) return { kind: f.scalar === 'text' ? 'string' : f.scalar };
  return { kind: 'enum', values: f.choices, dimension: f.dimension };
}
export function typescriptType(type: PublicType): string {
  if (type.kind === 'enum') return [...type.values.map(v => JSON.stringify(v)), ...(type.dimension ? ['number'] : [])].join(' | ');
  if (type.kind === 'textOrNumber') return 'string | number';
  if ('ref' in type) return type.ref;
  return type.kind;
}

import {identityProperties} from './identity'
export function publicContract(p: Product, ctx: Context, id: string) {
  const layer = mergeLayer(p);
  const d = layer.definitions[id];
  const api = componentApi(d, ctx);
  const defaults = resolve(p, ctx, id);
  const projections = routesFor(d, sources(d, layer, ctx));
  const properties = Object.entries(publicAxes(api)).map(([key, f]) => {
    const routes = projections.filter(r => r.source === key);
    const type = propertyType(f);
    const initial = defaults.values[key] ?? f.initial ?? (f.capability && type.kind === 'boolean' ? false : undefined);
    return { id: key, name: f.name, type, required: !!f.required, label: f.label, group: f.group, order: f.order,
      description: f.description, deprecated: f.deprecated, target: f.target, default: initial,
      kind: routes.length ? 'Projected' : f.target ? 'Exposed' : 'Input', routes };
  });
  const members = d.kitOwner ? ctx.catalog[d.kitOwner]?.members : undefined;
  return { version: 1, identity:identityProperties(d.kitOwner??''), members, id, name: d.name, inheritedApi: d.inheritedApi, properties, projections,
    ...(d.communication&&{communication:d.communication}),
    bindings: d.bindings, locks: d.locks, rules: d.variantOverrides, events: d.events,
    slots: d.slots.filter(slot => slot.name).map(slot => slot.constraints ? effectiveSlot(d,slot,layer,ctx) : slot), facets: api.facets, parts: d.parts,
    defaults: defaults.values, issues: defaults.issues };
}
export type PublicContract = ReturnType<typeof publicContract>;
export function declaration(api: PublicContract, name = 'Props') {
  const identity=Object.keys(api.identity).filter(key=>!api.properties.some(p=>p.name===key))
  return 'export interface ' + name + ' {\n' + identity.map(key=>'  '+key+'?: string;\n').join('') + api.properties.map(field =>
    '  ' + JSON.stringify(field.name) + (field.required ? '' : '?') + ': ' + typescriptType(field.type) + ';').join('\n') + '\n}';
}

export function importApi(raw: string, product: Product, ctx: Context, component: string) {
  const json = parseTokenJson(raw, 'product') as { format: string; version: number; source: Definition; overrides?: Product['overrides'][string] };
  const id = kitId(component);
  if (json.format !== 'alma.component-api' || json.version !== 1 || json.source?.id !== id || json.source.kitOwner !== component ||
    json.source.parts?.length !== 1 || json.source.parts[0]?.component !== component || json.source.parts[0]?.id !== 'root')
    throw Error('Choose a matching component API v1 file.');
  const next = copy(product);
  next.definitions[id] = json.source;
  next.overrides[id] = json.overrides ?? {};
  return next;
}
