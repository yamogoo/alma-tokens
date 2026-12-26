import {isMetaColor,metaColorPath,metaColorRoot,validMetaName,keyColorReference,roleStep} from './keyColorReference';
import {SURFACE_INTENTS,SURFACE_MODEL_ROOT,canonicalSemanticPath} from '../semanticPath';
import {resolveBaseColor} from './interactiveInheritance';
import {moveScaleStep, resolveColorSteps} from './colorScales';
import type {SemanticAlias, ThemeBuilderConfig} from './domain';

export type MetaColor = {name: string; sourceName?:string; label?:string; fromSurface?:Partial<Record<'light'|'dark',boolean>>; lightOpacityRef?:string; darkOpacityRef?:string; light: string; dark: string};
export * from './keyColorReference';
const keyName=(role:string)=>role.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase());
export function surfaceColors(config:ThemeBuilderConfig):MetaColor[] {
  const steps=resolveColorSteps(config.colors);
  return SURFACE_INTENTS.flatMap(role=>{
    const path=SURFACE_MODEL_ROOT+'/intent/'+role+'/treatment/solid/prominence/low';
    const template=config.themes.aliases.find(row=>canonicalSemanticPath(row.id)===path+'/background');
    if(!template)return [];
    const source=(mode:'light'|'dark')=>{
      const base=resolveBaseColor(config.themes.surfaceBases,path,mode)?.reference;
      const ref=base&&!isMetaColor(base)?base:template[mode];
      const at=ref.lastIndexOf('/');
      const step=Number(ref.slice(at+1));
      if(at<0||!Number.isFinite(step)||isMetaColor(ref))return;
      return ref.slice(0,at+1)+moveScaleStep(step,0,steps);
    };
    const light=source('light'),dark=source('dark');
    return light&&dark?[{name:keyName(role),label:role[0].toUpperCase()+role.slice(1).replace(/[A-Z]/g,c=>' '+c),
      light,dark,fromSurface:{light:true,dark:true}}]:[];
  });
}

export function seedSurfaceColors(config:ThemeBuilderConfig) {
  const rows=metaColors(config);
  const defaults=surfaceColors(config).filter(color=>!rows.some(existing=>existing.name===color.name));
  if(defaults.length)saveKeyColors(config,[...rows,...defaults]);
}

export function linkSurfaceDefaults(config:ThemeBuilderConfig) {
  const bases=config.themes.surfaceBases??={version:1,branches:{}};
  if(bases.defaults)return;
  const keys=config.themes.default?.meta?.color??{};
  bases.defaults={};
  for(const role of SURFACE_INTENTS) {
    const name=keyName(role);
    if(keys[name])bases.defaults[SURFACE_MODEL_ROOT+'/intent/'+role]=metaColorPath(name);
  }
}

const accentDefaults = new Map([
  ['accessibility/focus-ring/border', {path:'theme/default/archetypes/accessibility/focusRing/border', light:['accent/550','accent/500'], dark:['accent/400']}],
  ['indicator/background', {path:'theme/default/archetypes/indicator/background', light:['action/500'], dark:['action/400']}],
]);

// Keep the default below per-mode appearance bindings so Reset restores the shared key.
export function linkAccentDefaults(config:ThemeBuilderConfig) {
  if (!config.themes.default?.meta?.color?.accent || config.documentVariables ||
      config.platform.adapter !== 'alma' || config.foundations.profile === 'desktop-modern-ide') return false;
  let changed = false;
  for (const alias of config.themes.aliases) {
    const previous = accentDefaults.get(alias.id);
    if (!previous) continue;
    for (const mode of ['light','dark'] as const) {
      const origin = alias[`${mode}Origin`];
      if ((origin !== 'auto' && origin !== 'preset') || !previous[mode].includes(alias[mode])) continue;
      alias[mode] = metaColorPath('accent');
      alias[`${mode}Origin`] = 'preset';
      changed = true;
    }
  }
  return changed;
}

export function metaColors(config: ThemeBuilderConfig): MetaColor[] {
  const rows=config.themes.default?.meta?.color;
  if(!rows)return [];
  const defaults=new Map(surfaceColors(config).map(row=>[row.name,row]));
  return Object.entries(rows).map(([name,value])=>{
    const row={...value,name}, source=defaults.get(value.sourceName??name);
    for(const mode of ['light','dark'] as const) if(source && row.fromSurface?.[mode])row[mode]=source[mode];
    return row;
  });
}

export function saveKeyColors(config:ThemeBuilderConfig, rows:MetaColor[]) {
  const names = new Set<string>();
  for (const {name} of rows) {
    if (!validMetaName(name) || names.has(name) || name in Object.prototype) throw Error('Invalid or duplicate Key Color '+name);
    names.add(name);
  }
  if(config.themes.revision){
    const used=metaColorUses(config)
    for(const name of Object.keys(config.themes.default?.meta?.color??{}))
      if(!names.has(name)&&used.has(metaColorPath(name)))throw Error('Choose a replacement for '+name)
    for(const row of rows){
      roleStep(row.light)
      roleStep(row.dark)
    }
    ((config.themes.default ??= {}).meta ??= {}).color = Object.fromEntries(rows.map(({name,...value})=>[name,value]))
    return
  }
  // Bulk replacement can remove a key without using the interactive replacement dialog.
  for (const alias of config.themes.aliases) {
    const fallback = accentDefaults.get(alias.id);
    if (!fallback) continue;
    for (const mode of ['light','dark'] as const) {
      const ref = alias[mode];
      if (alias[`${mode}Origin`] === 'preset' && isMetaColor(ref) && !names.has(ref.slice(metaColorRoot.length))) {
        alias[mode] = fallback[mode][0]!;
        alias[`${mode}Origin`] = 'auto';
      }
    }
  }
  const defaults=config.themes.surfaceBases?.defaults;
  if(defaults)for(const [path,ref] of Object.entries(defaults))if(!names.has(ref.slice(metaColorRoot.length)))delete defaults[path];
  ((config.themes.default ??= {}).meta ??= {}).color = Object.fromEntries(rows.map(({name,...value})=>[name,value]));
}

export function migrateKeyColors(config:ThemeBuilderConfig) {
  const {themes} = config;
  const legacy = 'theme/default/color/';
  let needsAccent = false;
  rewriteReferences(config,ref=>{
    ref=keyColorReference(ref);
    if (!ref.startsWith(legacy) || !validMetaName(ref.slice(legacy.length))) return ref;
    if (ref===legacy+'accent') needsAccent=true;
    return metaColorPath(ref.slice(legacy.length));
  });
  // An interrupted upgrade can contain the old array, the intermediate map
  // and the current map together. Keep the live ID on the newest authored value.
  const prior=themes.default as {color?:Record<string,Omit<MetaColor,'name'>>}|undefined;
  if (themes.metaColors || prior?.color) {
    const rows=new Map(metaColors(config).map(row=>[row.name,row]));
    const older=[...Object.entries(prior?.color??{}).map(([name,value])=>({...value,name})),...themes.metaColors??[]];
    const reserved=new Set([...rows.keys(),...older.map(row=>row.name)]);
    for(const old of older) {
      const current=rows.get(old.name);
      if(!current){rows.set(old.name,old);continue}
      const merged={...old,...current};
      let conflict=false;
      for(const mode of ['light','dark'] as const){
        if(current.fromSurface?.[mode]){
          merged[mode]=old[mode];
          merged.fromSurface={...merged.fromSurface,[mode]:false};
        }else if(old[mode]!==current[mode])conflict=true;
        const alpha=`${mode}OpacityRef` as const;
        if(old[alpha] && current[alpha] && old[alpha]!==current[alpha])conflict=true;
      }
      rows.set(old.name,merged);
      if(conflict){
        let name=old.name+'-legacy';
        for(let n=2;reserved.has(name);n++)name=old.name+'-legacy-'+n;
        rows.set(name,{...old,name,label:(old.label||old.name)+' (legacy)'});
        reserved.add(name);
      }
    }
    saveKeyColors(config,[...rows.values()]);
    if(prior)delete prior.color;
    delete themes.metaColors;
  } else if (needsAccent && !themes.default?.meta?.color) {
    const ref = 'accent/' + moveScaleStep(500,0,resolveColorSteps(config.colors));
    saveKeyColors(config,[{name:'accent',light:ref,dark:ref}]);
  }
}

function rewriteReferences(config:ThemeBuilderConfig, replace:(ref:string)=>string) {
  function visit(value:unknown) {
    if (!value || typeof value!=='object') return;
    for(const [key,child] of Object.entries(value)) {
      if(typeof child==='string') {
        if (!['label','name','description'].includes(key) && replace(child)!==child) Reflect.set(value,key,replace(child));
      } else visit(child);
    }
  }
  const t=config.themes;
  for(const bag of [t.aliases,t.default?.bindings,t.componentOverrides,t.stateOverrides,t.surfaceBases?.branches,t.surfaceBases?.defaults,t.extended,config.components.recipeOverrides,config.products]) visit(bag);
  for (const mode of Object.values(config.axes?.appearance??{})) {
    visit(mode.colorOverrides)
    if(t.revision)visit(mode.backgroundSources)
  }
  if(t.revision){
    visit(t.revision.appearanceBindings)
    visit(t.contrast?.pairs)
    visit(t.contrast?.backdrops)
  }
}

// Preflight every sparse key before updating references. A replacement must never
// overwrite a second local definition in the same theme.
function moveKey(config:ThemeBuilderConfig,name:string,next:string){
  const from=metaColorPath(name),to=metaColorPath(next)
  const moves:(()=>void)[]=[]
  function rekey<T>(values:Record<string,T>|undefined,key:string,destination:string){
    if(!values||!Object.hasOwn(values,key))return
    if(Object.hasOwn(values,destination)&&values[key]!==values[destination])
      throw Error('Conflicting theme override for '+destination)
    moves.push(()=>{values[destination]=values[key];delete values[key]})
  }
  for(const theme of config.themes.default?.scopes?.definitions??[])
    if(theme.domain==='ui')rekey(theme.values,name,next)
  for(const mode of Object.values(config.axes?.appearance??{}))rekey(mode.colorOverrides,from,to)
  rekey(config.themes.contrast?.backdrops,from,to)
  for(const group of config.themes.extended.organization?.sections.flatMap(section=>section.groups)??[]){
    if(group.tokens.includes('color:'+name))moves.push(()=>{
      group.tokens=[...new Set(group.tokens.map(id=>id==='color:'+name?'color:'+next:id))]
    })
  }
  for(const move of moves)move()
  rewriteReferences(config,ref=>ref===from?to:ref)
}

export function renameKeyColor(config:ThemeBuilderConfig,name:string,next:string){
  const rows=config.themes.default?.meta?.color
  if(!config.themes.revision||!rows||!Object.hasOwn(rows,name)||!validMetaName(next)||
    next==='prototype'||next in Object.prototype||Object.hasOwn(rows,next))throw Error('Invalid Key Color rename')
  moveKey(config,name,next)
  const row=rows[name]
  rows[next]={...row,sourceName:row.sourceName??name}
  delete rows[name]
}

export function replaceKeyColor(config:ThemeBuilderConfig,name:string,replacement?:string) {
  const rows=metaColors(config);
  const from=metaColorPath(name);
  if (replacement===name || (replacement && !rows.some(row=>row.name===replacement))) throw Error('Invalid replacement');
  if (metaColorUses(config).has(from) && !replacement) throw Error('Choose a replacement for '+name);
  if(config.themes.revision){
    if(!rows.some(row=>row.name===name))throw Error('Unknown Key Color '+name)
    if(replacement)moveKey(config,name,replacement)
    delete config.themes.default!.meta!.color![name]
    return
  }
  if (replacement) rewriteReferences(config,ref=>ref===from ? metaColorPath(replacement) : ref);
  for(const theme of config.themes.default?.scopes?.definitions??[]) if(theme.domain==='ui') delete theme.values[name];
  saveKeyColors(config,rows.filter(row=>row.name!==name));
}

export function offsetStep(key:string, source:string, steps:readonly number[], offset:number, target:string) {
  const {roleId,stepId}=roleStep(source);
  const index=steps.indexOf(Number(stepId));
  if (!Number.isInteger(offset) || index<0 || steps[index+offset]===undefined)
    throw Error(key+' → '+target+' · '+source+' offset '+offset+' is outside the scale');
  return roleId+'/'+steps[index+offset];
}

/** A shared color points only to a palette or role stop. The consumer owns its opacity. */
export function metaColorAliases(config: ThemeBuilderConfig): SemanticAlias[] {
  const names = new Set<string>();
  return metaColors(config).map(({name, label, light, dark, lightOpacityRef, darkOpacityRef, fromSurface}) => {
    if (!validMetaName(name) || names.has(name)) throw new Error('Invalid or duplicate Key Color name '+name);
    names.add(name);
    try { roleStep(light); roleStep(dark); } catch {
      throw new Error('Key Color '+name+' needs a palette tone in each mode.');
    }
    const id = metaColorPath(name);
    for (const ref of [lightOpacityRef,darkOpacityRef]) {
      if(ref && !config.foundations.alphaSteps.some(step=>'opacity/'+step===ref)) throw Error(id+' · invalid opacity '+ref);
    }
    return {id, exportId:id,lightOpacityRef,darkOpacityRef, label:'Key Colors / '+(label || name), light, dark, lightOrigin:fromSurface?.light?'auto':'user', darkOrigin:fromSurface?.dark?'auto':'user'};
  });
}

/** Include authored bindings that are currently hidden by another scope or mode. */
export function metaColorUses(config: ThemeBuilderConfig): Map<string, Set<string>> {
  const uses = new Map<string, Set<string>>();
  const visit = (value: unknown, path: string) => {
    if (typeof value === 'string' && isMetaColor(value)) {
      const consumers = uses.get(value) ?? new Set<string>();
      consumers.add(path.replace(/\/(light|dark)$/, ''));
      uses.set(value, consumers);
    } else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) visit(child, path ? path+'/'+key : key);
    }
  };
  const {aliases, componentOverrides, stateOverrides, surfaceBases} = config.themes;
  for (const row of [...aliases,...(config.themes.default?.bindings??[]),...(componentOverrides ?? [])]) {
    for (const mode of ['light','dark'] as const) {
      if (row[`${mode}Origin`] !== 'auto') visit(row[mode], accentDefaults.get(row.id)?.path ?? row.exportId ?? row.id);
    }
  }
  for (const [path, row] of Object.entries(stateOverrides ?? {})) {
    for (const mode of ['light','dark'] as const) {
      if (row[`${mode}Origin`] !== 'auto') visit(row[mode], path);
    }
  }
  for(const [path,ref] of Object.entries(surfaceBases?.defaults??{})) {
    if((['light','dark'] as const).some(mode=>resolveBaseColor(surfaceBases,path,mode)?.reference===ref))visit(ref,path);
  }
  if(config.themes.revision){
    visit(surfaceBases?.defaults,'defaults')
    visit(config.themes.revision.appearanceBindings,'appearanceBindings')
    visit(config.themes.contrast?.pairs,'contrast')
    visit(config.themes.contrast?.backdrops,'backdrops')
    for(const key of Object.keys(config.themes.contrast?.backdrops??{}))visit(key,'backdrops')
    for(const appearance of Object.values(config.axes?.appearance??{})){
      for(const key of Object.keys(appearance.colorOverrides))visit(key,appearance.id)
      visit(appearance.backgroundSources,appearance.id)
    }
    for(const row of [...aliases,...config.themes.default?.bindings??[],...componentOverrides??[]])
      for(const mode of ['light','dark'] as const)visit(row[mode],row.exportId??row.id)
    visit(stateOverrides,'states')
  }
  visit(surfaceBases?.branches, '');
  visit(config.themes.extended, 'extends');
  visit(config.components.recipeOverrides, 'recipes');
  visit(config.products, 'products');
  for (const appearance of Object.values(config.axes?.appearance ?? {})) visit(appearance.colorOverrides, appearance.id);
  for(const theme of config.themes.default?.scopes?.definitions??[]) if(theme.domain==='ui')
    for(const name of Object.keys(theme.values)) visit(metaColorPath(name),'UI / '+theme.name);
  return uses;
}

export function validateKeyShifts(config:ThemeBuilderConfig,mode:'light'|'dark',values:Record<string,string>,available:Set<string>,theme:string) {
  const bases=config.themes.surfaceBases;
  const steps=resolveColorSteps(config.colors);
  for(const [name,ref] of Object.entries(values)){
    const key=metaColorPath(name);
    if(!available.has(ref))throw Error(key+' / '+theme+' · missing role step '+ref);
    for(const [path,modes] of Object.entries(bases?.offsets??{})){
      if(resolveBaseColor(bases,path,mode)?.reference!==key)continue;
      for(const [state,amount] of Object.entries(modes[mode]??{})){
        const target=path+'/'+state;
        const shifted=offsetStep(key+' / '+theme,ref,steps,amount,target);
        if(!available.has(shifted))throw Error(key+' / '+theme+' → '+target+' · '+ref+' offset '+amount+' · missing role step '+shifted);
      }
    }
  }
}

export function validateKeyBindings(config:ThemeBuilderConfig, roles:readonly {name:string}[]) {
  const colors=metaColors(config);
  const available=new Set(roles.map(r=>r.name));
  for(const path of metaColorUses(config).keys()) {
    if(!colors.some(color=>metaColorPath(color.name)===path)) throw Error('Missing key '+path);
  }
  for(const mode of ['light','dark'] as const) {
    validateKeyShifts(config,mode,Object.fromEntries(colors.map(c=>[c.name,c[mode]])),available,mode);
  }
}
