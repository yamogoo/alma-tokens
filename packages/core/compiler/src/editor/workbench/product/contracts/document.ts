import {buildProduct,checkBuildKeys} from './build';
import {checkRules,effective} from '../../motion/rules';
import { resolvePreset, presets, spacing } from '@alma-tokens/tokens/layout';
import validateDefinition from './apiValidator.js';
import { validatePresentation } from '@alma-tokens/core-tokens/product';
import { validId, componentApi, copy, get, sources, isPublic, mergeLayer, type Call, type Context, type Definition, type Diagnostic,
  type Instance, type Product, type Value, type Values } from './model';
import { combinations, dependencies, describe, groups } from './rules';
import { publicContract } from './publication';
import { effectiveSlot, resolve } from './resolve';

export function decisionInputs(product: Product, ctx: Context, d: Definition, key: string) {
  const deps = new Set<string>();
  const inputs = sources(d, mergeLayer(product), ctx);
  const seen = new Set<string>();
  let complete = true;
  function collect(id: string) {
    if (seen.has(id)) return;
    seen.add(id);
    const f = get(d.facets, id);
    if (f && !f.compute) { if (!f.private) deps.add(id); return; }
    const override = get(d.variantOverrides, id);
    if (override) collect(override.source);
    const source = get(d.bindings, id)?.source;
    if (source) return collect(source);
    const exposed = Object.entries(d.facets).find(([, f]) => f.target === id);
    if (exposed) return collect(exposed[0]);
    if (!f) { complete = false; return; }
    for (const name of Object.keys(inputs)) if (dependencies(d, name).includes(id)) collect(name);
  }
  collect(key);
  return { keys: [...deps], complete };
}
export function decisions(product: Product, ctx: Context, d: Definition, key: string) {
  const inputs = decisionInputs(product, ctx, d, key);
  const matrix = combinations(inputs.keys, d.facets);
  const rows = matrix.rows.map(args => {
    const props: Values = {}, state: Values = {};
    for (const [id, value] of Object.entries(args)) (d.facets[id].state ? state : props)[id] = value;
    const result = resolve(product, ctx, d.id, { props, state });
    const trace = result.traces[key];
    return { args, props, state, branch: trace?.branch, value: trace?.value, active: result.active,
      errors: result.issues.filter(i => !i.warning) };
  });
  const complete = inputs.complete && matrix.complete;
  const branches = d.facets[key]?.compute?.branches ?? [];
  return { rows, complete, unreachable: complete ? branches.filter(b => !rows.some(r => r.branch === b.id)).map(b => b.id) : [] };
}
import {responsiveIssues,effectiveMatrix,responsiveRows} from './responsive'
export function validate(p: Product, ctx: Context): Diagnostic[] {
  try { if (p.responsive) validatePresentation(p.responsive); }
  catch (error) { return [{ code: 'responsive', address: 'Select.overlay', reason: String(error), chain: [], fix: 'Repair the rule or reset the branch' }]; }
  if(p.matrix||p.extends?.matrix){
    try{
      const errors=responsiveIssues(p,ctx)
      if(errors.length)return errors.map(reason=>({code:'RESPONSIVE',address:'matrix',reason,chain:[],fix:'Edit the target rule or pattern'}))
    }catch(e){return [{code:'RESPONSIVE',address:'matrix',reason:String(e),chain:[],fix:'Repair matrix'}]}
  }
  const definitions=mergeLayer(p).definitions
  const nested=new Set(Object.values(definitions).flatMap(d=>d.parts.map(part=>part.component)))
  // Check children with their actual providers. An intermediate layout cannot
  // be evaluated in isolation if its descendant expects an ancestor channel.
  const remaining=new Set(Object.keys(definitions))
  function visited(tree:Instance){
    remaining.delete(tree.id)
    Object.values(tree.children).forEach(visited)
  }
  function inspect(id:string){
    const tree=resolve(p,ctx,id)
    visited(tree)
    return tree.issues
  }
  const issues=remaining.size?[...remaining].filter(id=>!nested.has(id)).flatMap(inspect):resolve(p,ctx,'').issues.filter(i=>i.address!=='/')
  // Unreachable nodes and disconnected cycles must also be checked.
  for(const id of remaining)issues.push(...inspect(id))
  const report = (code: string, address: string, reason: string, warning = false) =>
    issues.push({ code, address, reason, chain: [address], fix: 'Review the composition contract', ...(warning && {warning}) });
  if (p.validation && !['strict','extended'].includes(p.validation)) report('mode', 'validation', 'Unknown validation mode');
  for (const [id, preset] of Object.entries(p.layoutPresets ?? {})) {
    try {
      if (!/^[a-z][a-z0-9_-]*$/i.test(id) || id in Object.prototype) throw Error('Invalid preset ID');
      resolvePreset(id, p.layoutPresets!, { viewport: 0 }, () => 1);
      for (const [platform, patch] of Object.entries(preset.platforms ?? {})) {
        if (!['desktop','mobile','web','hmi'].includes(platform) || !patch) throw Error('Unsupported platform ' + platform);
      }
      for (const patch of [preset, preset.compact, ...Object.values(preset.platforms ?? {})]) {
        if (!patch) continue;
        for (const [key,value] of Object.entries(patch)) {
          if (patch === preset && ['extends','platforms','compact'].includes(key)) continue;
          if (key === 'breakpoint' && ['sm','md','lg','xl'].includes(String(value))) continue;
          if (key === 'query' && ['viewport','container'].includes(String(value))) continue;
          if (!ctx.catalog.container.axes[key]?.choices.includes(value) || key === 'preset') throw Error('Invalid setting ' + key + ' · ' + value);
        }
      }
    } catch (e) { report('preset',id,String(e)); }
  }
  const layer = mergeLayer(p);
  for (const d of Object.values(layer.definitions)) {
    for(const part of new Set((d.motion??[]).map(rule=>rule.part??'root'))){
      if(!d.parts.some(p=>p.id===part && ['button','iconButton'].includes(p.component))) report('motion',d.id,'Missing motion target · '+part);
      const issue=checkRules(effective(layer.definitions,d,part));
      if(issue)report('motion',d.id,issue);
    }
    if (p.validation) {
      for (const key of [...Object.keys(layer.overrides[d.id] ?? {}), ...Object.keys(d.variantOverrides ?? {})])
        report('override', d.id + '/' + key, 'Explicit local override', p.validation === 'extended');
    }
    const form = d.parts.find(part => part.component === 'form' && part.settings?.native);
    if (!form) continue;
    const fields = new Set<string>();
    for (const part of d.parts) {
      if (part !== form && part.component === 'form' && part.settings?.native) report('form', part.id, 'Multiple native form owners');
      if (!['input','passwordInput'].includes(part.component)) continue;
      const key = part.settings?.name;
      if (typeof key !== 'string' || !key.trim() || fields.has(key)) report('field',part.id,'Supply a unique field name');
      else {
        fields.add(key);
        if (!d.parts.some(label => label.component === 'label' && label.settings?.for === key && label.label?.trim()))
          report('label', part.id, 'Missing associated label');
      }
    }
  }
  return issues;
}
export const diagnostic = (i: Diagnostic) => [i.code, i.address, i.reason, i.fix, i.chain.join(' → ')].join(' · ');

function format(v: unknown): string {
  return typeof v === 'object' ? JSON.stringify(v) : v === undefined ? 'unspecified' : String(v);
}
function explain(tree: Instance, lines: string[]) {
  for (const [key, t] of Object.entries(tree.traces)) {
    if (!key.includes('.') || key.startsWith('slot.') || !tree.active[key.split('.')[0]]) continue;
    lines.push('  - ' + tree.path + '/' + key + ' = ' + t.value + ' · ' + t.source + ' ← ' + t.chain.join(' ← '));
  }
  for (const child of Object.values(tree.children)) if (child.roots.length) explain(child, lines);
}
export function instructions(p: Product, ctx: Context, d: Definition, input?: Call) {
  const defaults = resolve(p, ctx, d.id);
  const call = input ?? { state: d.host?.hasValue ? { [d.host.hasValue]: true } : {} };
  const sample = resolve(p, ctx, d.id, call);
  const lines = ['### ' + d.name + ' (' + d.id + ')', '', 'Base ' + p.base.id + ' @ ' + p.base.revision,
    'Host · ' + (d.host?.description || 'unspecified'), ''];
  const tables: Record<string, ReturnType<typeof decisions>> = {};
  for (const [key, f] of Object.entries(componentApi(d, ctx).facets)) {
    lines.push('- ' + (f.private ? 'Private' : f.automatic ? 'Public prop' : f.interactionPart ? 'Self state of ' + f.interactionPart : f.state ? 'Host state' : isPublic(f) ? 'Public input' : 'Computed · read only') + ' ' + f.name +
      ' [' + key + '] · ' + (f.scalar ?? f.choices.join(' | ')) + ' · default ' + format(defaults.values[key]) + (f.target ? ' → ' + f.target : ''));
    if (f.compute) {
      const table = tables[key] = decisions(p, ctx, d, key);
      lines.push('  - First matching branch wins');
      for (const b of f.compute.branches) lines.push('  - If ' + describe(b.if) + ' → ' + format(b.then) + ' [' + b.id + ']');
      lines.push('  - Else → ' + format(f.compute.else), table.complete ? '  - All combinations' : '  - Examples only');
      for (const row of table.rows) lines.push('    - ' + format(row.args) + ' → ' + format(row.value) + ' (' + row.branch + ')');
      for (const id of table.unreachable) lines.push('  - Unreachable branch ' + id);
    }
  }
  for (const part of d.parts) {
    lines.push('- ' + part.id + ' · ' + part.component + ' · ' + (part.label ?? part.glyph ?? 'name unspecified') +
      (part.search ? ' · searchbox' : '') + (part.when ? ' · Show when ' + describe(part.when) : ''));
  }
  for (const [event, source] of Object.entries(d.events)) lines.push('- Emit ' + event + ' on ' + source.part + '.' + source.on);
  for (const [name, value] of Object.entries(mergeLayer(p).overrides[d.id] ?? {})) lines.push('- Override ' + name + ' = ' + format(value));
  for (const route of Object.values(d.projections ?? {}))
    lines.push('- Project ' + route.source + ' → ' + route.target + ' = ' + route.value + ' when true. Release when false.');
  for (const [name, b] of Object.entries(d.bindings)) lines.push('- Bind ' + b.source + ' → ' + name +
    (b.map ? ' · ' + b.map.map(row => row.from + ' → ' + row.to).join(', ') : '') + (b.fallback !== undefined ? ' · fallback ' + b.fallback : ''));
  for (const [name, override] of Object.entries(d.variantOverrides ?? {})) {
    for (const row of override.map) lines.push('- When ' + d.facets[override.source].name + ' = ' + row.from + ', override ' + name + ' → ' + row.to);
  }
  for (const [name, lock] of Object.entries(d.locks)) lines.push('- Lock ' + name + ' · ' + lock + ' · consumer changes forbidden');
  for (const slot of d.slots) {
    const s=effectiveSlot(d,slot,mergeLayer(p),ctx);
    lines.push('- Slot ' + (s.name ?? '(private)') + ' [' + s.id + '] → ' + s.owner + '.' + s.outlet +
      ' · ' + s.min + '–' + s.max + ' · fallback ' + format(s.fallback) + ' · content ' + format(s.content) +
      (s.when ? ' · Show when ' + describe(s.when) : ''));
    for(const [key,source] of Object.entries(s.provide??{}))lines.push('  - Context '+key+' ← '+source);
    if(s.constraints?.accept==='inherited'){
      lines.push('  - Inherited from '+s.owner+'.'+s.outlet+' '+format(s.filter??{}));
      continue;
    }
    for (const rule of s.accept) lines.push('  - ' + rule.component + (rule.when ? ' only when ' + describe(rule.when) : '') +
      ' · ' + (rule.variants === 'all' ? 'all valid variants' : groups(rule, ctx).map(format).join(' OR ') || 'none') +
      (rule.preferred ? ' · preferred ' + format(rule.preferred) : ''));
  }
  lines.push('', 'Example · ' + format(call), '');
  for (const [key, facet] of Object.entries(d.facets)) if (facet.compute) {
    lines.push('- ' + facet.name + ' = ' + sample.values[key] + ' ← ' + sample.traces[key]?.chain.join(' ← '));
  }
  explain(sample, lines);
  function surfaces(nodes: Instance['roots']) {
    for (const node of nodes) {
      if (node.material) lines.push('- ' + node.path + '.' + node.material.part + ' · ' + format(node.material));
      for (const children of Object.values(node.slots)) surfaces(children);
    }
  }
  surfaces(sample.roots);
  return { defaults, call, sample, tables, markdown: lines.join('\n').replaceAll('<', '&lt;') };
}
export function agent(p: Product, ctx: Context) {
  const build=buildProduct(p);
  p=build.product;
  const issues = [...build.issues,...validate(p, ctx)];
  if (issues.some(issue => !issue.warning)) throw Error(issues.map(diagnostic).join('\n'));
  const layer = mergeLayer(p);
  const docs = Object.values(layer.definitions).map(d => [d.id, instructions(p, ctx, d)] as const);
  const used = new Set([...Object.keys(effectiveMatrix(p).targets).map(id=>id.split('/')[0]),...Object.keys(layer.defaults), ...Object.values(layer.definitions).flatMap(d =>
    [...d.parts, ...d.slots.flatMap(s => effectiveSlot(d,s,layer,ctx).accept)].map(row => row.component))]);
  const variants = new Set(Object.values(layer.definitions).flatMap(d => d.slots.flatMap(s => s.accept.flatMap(rule => rule.named ?? []))));
  const context = { ...ctx, catalog: Object.fromEntries(Object.entries(ctx.catalog).filter(([id]) => used.has(id))),
    variants: Object.fromEntries(Object.entries(ctx.variants).filter(([id]) => variants.has(id))) };
  const markdown = ['## Product compositions', '', 'Use public inputs only. Omitted content selects fallback. An explicit empty list suppresses fallback.',
    'Within a variant group all axes must match. Alternatives are joined by OR. Unlisted types are forbidden.',
    ...(p.matrix||p.extends?.matrix?['Responsive Timeline',JSON.stringify(effectiveMatrix(p),null,2)]:[]),
    'Product defaults · ' + format(layer.defaults), '', ...docs.map(([, doc]) => doc.markdown + '\n')].join('\n');
  const contracts = Object.fromEntries(Object.keys(layer.definitions).map(id => [id, publicContract(p, ctx, id)]));
  const matrix=effectiveMatrix(p)
  return { context, contracts, ...(p.matrix||p.extends?.matrix?{responsive:{matrix,decisions:Object.fromEntries(Object.keys(matrix.targets)
    .filter(key=>!key.startsWith('group/')).map(key=>[key,responsiveRows(p,ctx,key)]))}}:{}),layout: { presets: { ...presets, ...p.layoutPresets }, spacing },
    validation: { mode: p.validation ?? 'extended', issues },
    components: Object.fromEntries(docs), markdown };
}

// Local definitions are complete. A derived product ships its pinned parent and
// a structural patch per changed definition, independently of its value patch.
export function pack(p: Product) {
  const result = copy(p);
  const changes: Record<string, Partial<Definition>> = {};
  for (const [id, d] of Object.entries(result.definitions)) {
    const base = get(result.extends?.definitions, id);
    if (!base) continue;
    changes[id] = Object.fromEntries(Object.entries(d).filter(([key, v]) => JSON.stringify(v) !== JSON.stringify(base[key as keyof Definition])));
    for (const key of ['projections','directProps','privateProps','variantOverrides','inheritedApi','motion','communication'] as const)
      if (base[key] !== undefined && d[key] === undefined) Object.assign(changes[id], { [key]: null });
    if (base.host && !d.host) Object.assign(changes[id], { host: null });
    delete result.definitions[id];
  }
  return { ...result, changes };
}
export function checkInteractionOverrides(d:Definition,values:Call['interactions']){
  if(!values||typeof values!=='object'||Array.isArray(values))throw Error('Invalid interaction overrides')
  for(const [key,value] of Object.entries(values)){
    const part=d.parts.find(p=>p.id===key)
    if(!part||!value||value.locked!==undefined||!validateDefinition({...d,parts:[{...part,interaction:value}]}))
      throw Error('Invalid instance interaction · '+key)
  }
}
export function unpack(raw: ReturnType<typeof pack>) {
  const { changes, ...p } = copy(raw);
  if(p.buildExcluded!==undefined)checkBuildKeys(p.buildExcluded);
  if(p.excluded!==undefined&&(!Array.isArray(p.excluded)||p.excluded.some(id=>!validId(id)||id==='debugComponent')||
    new Set(p.excluded).size!==p.excluded.length))throw Error('Invalid component availability');
  for (const [id, change] of Object.entries(changes ?? {})) {
    const base = get(p.extends?.definitions, id);
    if (!base) throw Error('Restore the pinned definition ' + id + ' before applying structural changes.');
    const def = { ...base, ...change };
    for (const key of ['projections','directProps','privateProps','variantOverrides','inheritedApi','motion','communication'] as const)
      if (def[key] === null) delete def[key];
    if (def.host === null) delete def.host;
    p.definitions[id] = def;
  }
  for (const layer of [p.extends, p]) for (const def of Object.values(layer?.definitions ?? {})) {
    const id = def?.id;
    if(def?.motion!==undefined && (!Array.isArray(def.motion)||checkRules(def.motion))) throw Error('Invalid motion rules · '+id);
    if (!validateDefinition(def)) {
      const error = validateDefinition.errors?.[0];
      throw Error('Invalid component API ' + id + ' ' + error?.instancePath + ' ' + error?.message);
    }
  }
  return p;
}
