// This dependency-free lookup is also shipped with the TypeScript mapping schemes.
type Scalar = string | number | boolean;
export type Comparison='notEquals'|'greaterThan'|'greaterThanOrEqual'|'lessThan'|'lessThanOrEqual'|'includes'|'exists'|'isEmpty'|'isTrue'|'isFalse';
export type Condition =
  | { compare: [string,Comparison,Scalar?] }
  | { equals: [string, Scalar] }
  | { in: [string, Scalar[]] }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition };
type Immutable<T> = { readonly [K in keyof T]: Immutable<T[K]> };
export function test(c: Immutable<Condition>, read: (key: string) => Scalar | undefined): boolean {
  if ('compare' in c) {
    const [key,op,operand]=c.compare;
    const value=read(key);
    switch(op){
      case 'exists':return value!==undefined;
      case 'isEmpty':return value===undefined||value==='';
      case 'isTrue':return value===true;
      case 'isFalse':return value===false;
      case 'notEquals':return value!==operand;
      case 'includes':return typeof value==='string'&&typeof operand==='string'&&value.includes(operand);
      default:
        if(typeof value!=='number'||typeof operand!=='number')return false;
        return op==='greaterThan'?value>operand:op==='greaterThanOrEqual'?value>=operand:
          op==='lessThan'?value<operand:op==='lessThanOrEqual'&&value<=operand;
    }
  }
  if ('equals' in c) return read(c.equals[0]) === c.equals[1];
  if ('in' in c) return c.in[1].includes(read(c.in[0])!);
  if ('not' in c) return !test(c.not, read);
  if ('any' in c) return c.any.some(entry => test(entry, read));
  return c.all.every(entry => test(entry, read));
}
export function mapValue(binding: {
  readonly source: string;
  readonly map?: readonly { readonly from: Scalar; readonly to: Scalar }[];
  readonly fallback?: Scalar;
}, value: Scalar | undefined): Scalar | undefined {
  if (value === undefined) return binding.fallback;
  if (!binding.map) return value;
  return binding.map.find(row => row.from === value)?.to ?? binding.fallback;
}

// A projection contributes only while active. No synthetic resting value is written.
export interface Projection {
  source: string;
  target: string;
  value: Scalar;
  behavior?: string;
  priority?: number;
}
export function projected(target: string, routes: readonly Projection[], read: (id: string) => Scalar | undefined) {
  let winner: Projection | undefined;
  for (const route of routes) {
    if (route.target !== target || read(route.source) !== true) continue;
    if (winner && winner.value !== route.value && (winner.priority === undefined || route.priority === undefined || winner.priority === route.priority))
      throw Error('Ambiguous projections for ' + target);
    if (!winner || (route.priority ?? 0) > (winner.priority ?? 0) ||
        (route.priority ?? 0) === (winner.priority ?? 0) && route.source < winner.source) winner = route;
  }
  return winner;
}

type Output = Scalar | { ref: string } | { token: string };
type Input = {
  name: string; private?: boolean; choices: readonly Scalar[]; dimension?: boolean; target?: string;
  compute?: { branches: readonly { if: Immutable<Condition>; then: Output }[]; else: Output };
};
type Scheme = {
  projections?: readonly Projection[];
  facets: Record<string, Input>;
  bindings: Record<string, Parameters<typeof mapValue>[0]>;
  variantOverrides: Record<string, Parameters<typeof mapValue>[0]>;
  inherited: Record<string, Scalar>;
  initial: Record<string, Scalar>;
};
type FacetOf<T extends Scheme> = T['facets'][keyof T['facets']];
type Choice<F> = F extends { scalar: 'text' } ? string : F extends { scalar: 'textOrNumber' } ? string | number :
  F extends { range: unknown } | { scalar: 'number' } ? number : F extends { choices: readonly (infer V)[] } ? V | (F extends { dimension: true } ? number : never) : never;

// Apply a resolved facet value to every connected property in this component.
// For computed facets the caller supplies the result of the ordered rules.
export function mapFacet<T extends Scheme, K extends Exclude<FacetOf<T>, { private: true }>['name']>(
  scheme: T, name: K, value: Choice<Extract<FacetOf<T>, { name: K }>> & Scalar,
): Record<string, Scalar> {
  const id = Object.keys(scheme.facets).find(key => scheme.facets[key].name === name);
  if (!id || scheme.facets[id].private) throw Error('Unknown facet ' + name);
  const result: Record<string, Scalar> = {};
  const direct = scheme.facets[id].target;
  if (direct) result[direct] = value;
  for (const [target, binding] of [...Object.entries(scheme.bindings), ...Object.entries(scheme.variantOverrides)]) {
    if (binding.source !== id) continue;
    const mapped = mapValue(binding, value);
    if (mapped !== undefined) result[target] = mapped;
  }
  for (const route of scheme.projections ?? []) {
    if (route.source === id && value === true) result[route.target] = route.value;
  }
  return result;
}

export type MappingInputs<T extends Scheme> = {
  [F in Exclude<FacetOf<T>, { compute: unknown } | { private: true }> as F['name']]?: Choice<F>;
};

// Evaluate public inputs and host states together. The host supplies external
// sources (part properties, slot presence and token IDs) by stable address.
export function mapInputs<T extends Scheme>(
  scheme: T, inputs: MappingInputs<T>, external: Record<string, Scalar | undefined> = {},
): Record<string, Scalar> {
  const supplied: Record<string, Scalar | undefined> = inputs;
  const cache = new Map<string, Scalar | undefined>();
  const visiting = new Set<string>();
  const exposed = new Map(Object.entries(scheme.facets).flatMap(([id, f]) => f.target ? [[f.target, id] as const] : []));
  function read(key: string): Scalar | undefined {
    if (cache.has(key)) return cache.get(key);
    if (visiting.has(key)) throw Error('Bind cycle ' + [...visiting, key].join(' → '));
    visiting.add(key);
    const facet = scheme.facets[key];
    let value: Scalar | undefined;
    const rule = scheme.variantOverrides[key];
    const replacement = rule && mapValue(rule, read(rule.source));
    const projection = projected(key, scheme.projections ?? [], read);
    if (projection) value = projection.value;
    else if (replacement !== undefined) value = replacement;
    else if (facet?.compute) {
      const rule = facet.compute;
      const result = rule.branches.find(branch => test(branch.if, read))?.then ?? rule.else;
      value = typeof result !== 'object' ? result : 'ref' in result ? read(result.ref) : external[result.token];
      if (value === undefined) throw Error('Missing result for ' + facet.name);
    } else if (facet) value = facet.private ? scheme.initial[key] : supplied[facet.name] ?? scheme.initial[key];
    else if (exposed.has(key)) value = read(exposed.get(key)!);
    else if (Object.hasOwn(external, key)) value = external[key];
    else if (scheme.bindings[key]) {
      const binding = scheme.bindings[key];
      value = mapValue(binding, read(binding.source));
    } else if (rule) value = scheme.inherited[key];
    else if (scheme.projections?.some(route => route.target === key)) value = scheme.inherited[key];
    else throw Error('Supply an external value for ' + key);
    visiting.delete(key);
    cache.set(key, value);
    return value;
  }
  const result: Record<string, Scalar> = {};
  const targets = new Set([...exposed.keys(), ...Object.keys(scheme.bindings), ...Object.keys(scheme.variantOverrides)]);
  for (const route of scheme.projections ?? []) targets.add(route.target);
  for (const key of targets) {
    const value = read(key);
    if (value !== undefined) result[key] = value;
  }
  return result;
}
