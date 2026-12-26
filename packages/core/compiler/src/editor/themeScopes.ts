import {roleStep,metaColorPath} from './keyColorReference';

/** Authored definitions and instance bindings are independent of the component API. */
export const domains = {
  ui: {label:'UI', defaultId:'light'},
  syntax: {label:'Syntax', defaultId:'day'},
} as const;
export type Domain = keyof typeof domains;
export const domainIds = Object.keys(domains) as Domain[];
export type ThemeDefinition = {
  borderPattern?:import('./borderPattern').BorderPattern;
  geometry?:import('./themeGeometry').ThemeGeometry;
  id:string; domain:Domain; name:string; extends?:string; values:Record<string,string>;
};
export type Binding = {mode:'inherit'|'root'} | {mode:'local'; themeId:string};
export type Bindings = Partial<Record<Domain,Binding>>;
export type Assignments = Record<string,Bindings>;
export type ThemeScopes = {
  definitions:ThemeDefinition[];
  rootThemes:Partial<Record<Domain,string>>;
  instances:Record<string,Assignments>;
};
export const emptyScopes = ():ThemeScopes=>({definitions:[],rootThemes:{},instances:{}});
export type Effective = {id:string; source:string; trace:string[]};
export type ThemeContext = Record<Domain,Effective>;
export type ThemeRegistry = ReturnType<typeof themeRegistry>;

/** Show built-in modes as peers. A custom theme with no explicit parent uses the domain default. */
export function themeHierarchy(registry:ThemeRegistry,domain:Domain,scopes:ThemeScopes) {
  const authored = new Set(scopes.definitions.map(theme=>theme.id));
  const children = new Map<string | undefined,ThemeDefinition[]>();
  for (const theme of registry.definitions) {
    if (theme.domain !== domain) continue;
    const parent = theme.extends ?? (authored.has(theme.id) ? domains[domain].defaultId : undefined);
    const siblings = children.get(parent) ?? [];
    siblings.push(theme);
    children.set(parent,siblings);
  }
  const rows:{theme:ThemeDefinition; ancestors:ThemeDefinition[]}[] = [];
  function visit(parent:string | undefined, ancestors:ThemeDefinition[]) {
    for (const theme of children.get(parent) ?? []) {
      rows.push({theme,ancestors});
      visit(theme.id,[...ancestors,theme]);
    }
  }
  visit(undefined,[]);
  return rows;
}

export function themeRegistry(builtins:ThemeDefinition[], scopes:ThemeScopes, available:Set<string>) {
  const definitions = [...builtins,...scopes.definitions];
  const byId = new Map<string,ThemeDefinition>();
  for (const def of definitions) {
    if (!def || !Object.hasOwn(domains,def.domain) || typeof def.id!=='string' || typeof def.name!=='string' || !def.values || Array.isArray(def.values) || typeof def.values!=='object' || !/^[a-z0-9_-]+$/i.test(def.id) || def.id in Object.prototype ||
      byId.has(def.id) || !def.name.trim()) throw Error('Invalid domain, name or duplicate ID · '+def.id);
    byId.set(def.id,def);
  }
  function lookup(domain:Domain,id:string) {
    const def=byId.get(id);
    if (!def || def.domain!==domain) throw Error('Missing or incompatible '+domain+' theme · '+id);
    return def;
  }
  const resolved = new Map<string,Record<string,{ref:string;from:string}>>();
  function values(def:ThemeDefinition, trail:string[]=[]):Record<string,{ref:string;from:string}> {
    const prior=resolved.get(def.id);
    if(prior) return prior;
    if(trail.includes(def.id)) throw Error('Cyclic extends · '+[...trail,def.id].join(' → '));
    const fallback=domains[def.domain].defaultId;
    const parent=def.extends ?? (fallback===def.id ? undefined : fallback);
    const result = parent===undefined ? {} : {...values(lookup(def.domain,parent),[...trail,def.id])};
    const keys = lookup(def.domain,fallback).values;
    for(const [key,ref] of Object.entries(def.values)) {
      if (!Object.hasOwn(keys,key) || !available.has(ref)) throw Error('Theme Contract Parity · '+def.name+' / '+key+' · unresolved token '+ref);
      result[key]={ref,from:def.id};
    }
    resolved.set(def.id,result);
    return result;
  }
  for (const def of definitions) values(def);
  for(const domain of Object.keys(scopes.rootThemes)) if(!Object.hasOwn(domains,domain)) throw Error('Unknown domain '+domain);
  const root=Object.fromEntries(domainIds.map(domain=>{
    const def=lookup(domain,scopes.rootThemes[domain]??domains[domain].defaultId);
    return [domain,{id:def.id,source:'Root',trace:['Root · '+def.name]}];
  })) as ThemeContext;
  function resolve(parent:ThemeContext,path:string,bindings:Bindings={}):ThemeContext {
    const next={...parent};
    for(const key of Object.keys(bindings)) {
      if(!Object.hasOwn(domains,key)) throw Error('Unknown domain '+key);
      const domain=key as Domain;
      const binding=bindings[domain]!;
      if(!binding||typeof binding!=='object')throw Error('Invalid binding at '+path);
      if(binding.mode==='inherit') continue;
      if(binding.mode!=='local' && binding.mode!=='root') throw Error('Unknown mode at '+path);
      const local=binding.mode==='local';
      const def=lookup(domain,local?binding.themeId:root[domain].id);
      next[domain]={id:def.id,source:local?path:'Root',trace:[...parent[domain].trace,
        path+' · '+(local?'Local':'Root')+' → '+def.name]};
    }
    return next;
  }
  for(const instance of Object.values(scopes.instances)) for(const [path,bindings] of Object.entries(instance)) resolve(root,path,bindings);
  function authoring(uiId=root.ui.id) {
    const effective=values(lookup('ui',uiId));
    const color=Object.fromEntries(Object.entries(effective).map(([keyId,{ref,from}])=>[
      keyId,{keyId,path:metaColorPath(keyId),ref,from,...roleStep(ref)},
    ]));
    return {color};
  }
  // Color and geometry inherit independently along the same validated chain.
  function lineage(def: ThemeDefinition) {
    const result = [def]
    while (def.extends) {
      def=lookup(def.domain,def.extends)
      result.unshift(def)
    }
    return result
  }
  return {definitions,root,lookup,values,resolve,authoring,lineage};
}

export function assignTheme(scopes:ThemeScopes,instance:string,path:string,domain:Domain,binding:Binding) {
  if(!instance||instance in Object.prototype||!path||path in Object.prototype||!Object.hasOwn(domains,domain))
    throw Error('Invalid theme assignment at '+path);
  const entries=scopes.instances[instance]??={};
  const row=entries[path]??={};
  if(binding.mode==='inherit') delete row[domain];
  else row[domain]=binding;
  if(!Object.keys(row).length) delete entries[path];
  if(!Object.keys(entries).length) delete scopes.instances[instance];
}

function references(scopes:ThemeScopes,id:string) {
  const refs:{label:string;set:(replacement:string)=>void}[]=[];
  for(const d of domainIds) if(scopes.rootThemes[d]===id)
    refs.push({label:'Root / '+d,set:value=>scopes.rootThemes[d]=value});
  for(const def of scopes.definitions) if(def.extends===id)
    refs.push({label:def.name+' / extends',set:value=>def.extends=value});
  for(const [instance,entries] of Object.entries(scopes.instances)) for(const [path,row] of Object.entries(entries))
    for(const b of Object.values(row)) if(b.mode==='local' && b.themeId===id)
      refs.push({label:instance+' / '+path,set:value=>b.themeId=value});
  return refs;
}
export const themeUses=(scopes:ThemeScopes,id:string)=>references(scopes,id).map(ref=>ref.label);
export function deleteTheme(scopes:ThemeScopes,id:string,replacement?:string) {
  if (['light','dark','day','night'].includes(id) || !scopes.definitions.some(def=>def.id===id))
    throw Error('Only custom themes can be deleted.');
  const refs=references(scopes,id);
  if(refs.length && (!replacement || replacement===id)) throw Error('Choose a replacement for '+id);
  for(const ref of refs) ref.set(replacement!);
  scopes.definitions=scopes.definitions.filter(def=>def.id!==id);
}

/** Keep Root symbolic. A host supplies the built-in domain contract and root choices. */
export function portableScopes(scopes:ThemeScopes,instance:string):ThemeScopes {
  const entries=scopes.instances[instance]??{};
  const used=new Set<string>();
  function include(id:string) {
    if(used.has(id)) return;
    used.add(id);
    const parent=scopes.definitions.find(def=>def.id===id)?.extends;
    if(parent) include(parent);
  }
  for(const row of Object.values(entries)) for(const b of Object.values(row)) if(b.mode==='local') include(b.themeId);
  return structuredClone({rootThemes:{},definitions:scopes.definitions.filter(def=>used.has(def.id)),instances:{[instance]:entries}});
}

export type ScopeCopy = {from:string;to:string} | {definition:string;parts:Map<string,string>};
export function copiedInstances(scopes:ThemeScopes,change:ScopeCopy) {
  const copies:ThemeScopes['instances']={};
  if('from' in change) {
    const rows=scopes.instances[change.from];
    if(rows)copies[change.to]=rows;
  } else {
    for(const [item,rows] of Object.entries(scopes.instances)){
      for(const [from,to] of change.parts){
        const source=rows[change.definition+'/'+from];
        if(source)(copies[item]??={})[change.definition+'/'+to]=source;
      }
    }
  }
  if(!Object.keys(copies).length)return;
  const result=JSON.parse(JSON.stringify(scopes.instances)) as ThemeScopes['instances'];
  for(const [id,rows] of Object.entries(copies))Object.assign(result[id]??={},JSON.parse(JSON.stringify(rows)));
  return result;
}
