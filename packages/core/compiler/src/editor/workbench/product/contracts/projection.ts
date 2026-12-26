import type { Projection } from './binding';
import { accepts, address, componentApi, get, mergeLayer, sources, validId, type Axis, type Context,
  type Definition, type Product, type Value } from './model';
import { dependencies } from './rules';

export const booleanDomain = (axis?: Axis) => axis?.choices.length === 2 && accepts(axis, true) && accepts(axis, false);
export const capabilityFor = (axis: Axis | undefined, value: Value) =>
  axis?.capability?.value === value ? axis.capability : undefined;

export function routesFor(d: Definition, domains: Record<string, Axis>): Projection[] {
  return Object.values(d.projections ?? {}).flatMap(route => {
    const capability = capabilityFor(get(domains, route.target), route.value);
    if (!capability || route.behavior !== capability.id) return [route];
    const property = address(route.target.split('.')[0], capability.property);
    return property === route.target ? [route] : [route, { ...route, target: property, value: true }];
  });
}

export function checkProjections(d: Definition, domains: Record<string, Axis>,
  fail: (code: string, key: string, reason: string, fix?: string) => void,
  edge: (to: string, from: string) => void) {
  const targets = new Map<string, Projection[]>();
  for (const [id, route] of Object.entries(d.projections ?? {})) {
    const input = get(d.facets, route.source);
    const axis = get(domains, route.target);
    const capability = capabilityFor(axis, route.value);
    if (!validId(id) || !booleanDomain(input) || input?.compute || input?.state || input?.target === route.target)
      fail('projection', id, 'Choose a boolean property as the projection source');
    if (!axis || !route.target.includes('.') || !d.parts.some(p => route.target.startsWith(p.id + '.')) ||
        axis.scalar || axis.dimension || axis.range || !axis.choices.includes(route.value))
      fail('projection', id, 'Unknown part, facet or value at ' + route.target, 'Choose a finite target value');
    if (route.behavior !== capability?.id || capability && !booleanDomain(get(domains, address(route.target.split('.')[0], capability.property))))
      fail('capability', id, 'Missing or unsupported behavior adapter at ' + route.target, 'Choose a compatible target');
    if (route.priority !== undefined && !Number.isSafeInteger(route.priority)) fail('priority', id, 'Use an integer priority');
  }
  for (const route of routesFor(d, domains)) {
    const id = route.target;
    const others = targets.get(route.target) ?? [];
    for (const other of others) {
      if (route.source === other.source) fail('duplicate', id, 'Duplicate projection to ' + route.target);
      else if (route.value !== other.value && (route.priority === undefined || other.priority === undefined || route.priority === other.priority))
        fail('conflict', id, 'Conflicting projections to ' + route.target, 'Give each value a distinct priority');
      else if (route.value !== other.value && !!route.behavior !== !!other.behavior &&
        (route.behavior ? route.priority! < other.priority! : other.priority! < route.priority!))
        fail('conflict', id, 'Behavior must take priority over visual projections at ' + route.target);
    }
    targets.set(route.target, [...others, route]);
    if (get(d.locks, route.target) || get(domains, route.target)?.recipeLocked)
      fail('lock', route.target, 'A projection cannot override a lock');
    edge(route.target, route.source);
  }
}

// Materialize an automatic input only when it becomes a graph source. Keep
// the same ID, so saved callers and bindings survive renaming and unpublishing.
export function projectValue(p: Product, ctx: Context, id: string, target: string, value: Value,
  name: string, existing?: string, priority?: number) {
  const d = p.definitions[id];
  const domains = sources(d, mergeLayer(p), ctx);
  const axis = get(domains, target);
  const capability = capabilityFor(axis, value);
  const api = componentApi(d, ctx);
  const source = existing || Object.keys(api.facets).find(key => api.facets[key].name === name) || crypto.randomUUID();
  const field = get(api.facets, source);
  if (!validId(name) || existing && !field || field && (!booleanDomain(field) || field.state || field.compute))
    throw Error('Choose a unique name or an existing boolean property.');
  if (!axis || !axis.choices.includes(value) || axis.range || axis.dimension || get(d.locks, target) || axis.recipeLocked)
    throw Error('Choose an unlocked enum value.');
  if (Object.values(d.projections ?? {}).some(r => r.target === target && r.source === source))
    throw Error('This property already projects to ' + target);
  if (!get(d.facets, source)) {
    d.facets[source] = { name: field?.name ?? name, choices: [false, true], initial: false, projectionInput: true };
    if (field?.target && field.target !== target && field.target !== address(target.split('.')[0], capability?.property ?? '')) {
      if (!get(domains, field.target)) {
        delete d.facets[source];
        throw Error('This managed input cannot be used as a source.');
      }
      const native = capabilityFor(get(domains, field.target), true);
      if (native) {
        (d.projections ??= {})[crypto.randomUUID()] = { source, target: field.target, value: true, behavior: native.id };
      } else d.bindings[field.target] = { source };
    }
  }
  const edge = crypto.randomUUID();
  (d.projections ??= {})[edge] = { source, target, value, ...(capability && { behavior: capability.id }),
    ...(priority !== undefined && { priority }) };
  return edge;
}

export function removeProjection(d: Definition, edge: string) {
  const source = d.projections?.[edge]?.source;
  if (!source) return;
  delete d.projections![edge];
  if (d.facets[source]?.projectionInput && !dependencies(d, source).length) delete d.facets[source];
}
