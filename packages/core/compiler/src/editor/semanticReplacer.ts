import {gradientsOf} from './gradientRegistry'
import { cleanRolePath, NO_COLOR_ROLE } from './colorRole'
import { systemIntents as intentDefinitions } from './intentPolicy'
import { stableJson } from './dtcg/graph'
import { exportAppearances } from './tokenIo'
import { metaColorPath } from './keyColorReference'
import { moduleThemeAliases,resolveColorSteps,type ThemeBuilderConfig } from './domain'
import type { Product } from './workbench/product/contracts/model'

/** Decisions use stable role IDs. A rename only changes the semantic name.
 * Removal requires explicit destinations, including generated inverse intents. */
export interface RoleChange {
  id:string
  rename?:string
  remove?:boolean
  replacement?:string
  inverseReplacement?:string
}
export interface RoleScope {config:ThemeBuilderConfig;products?:Product[]}
export interface ReplacementImpact {owner:string;before:string;after:string}
export interface ReplacementPlan {
  revision:string
  changes:ReplacementImpact[]
  conflicts:string[]
  candidate?:RoleScope
  diagnostics:string[]
}

export function reviewRoleChanges(input:RoleScope,operations:RoleChange[]):ReplacementPlan{
  const plan:ReplacementPlan={revision:stableJson(input),changes:[],conflicts:[],diagnostics:[]}
  const candidate=structuredClone(input)
  const {config}=candidate
  const revision=config.themes.revision
  if(!revision)throw Error('Review the Core revision before changing the role schema')
  const roles=new Map(config.colors.sources.filter(s=>cleanRolePath(s.role)!==NO_COLOR_ROLE).map(s=>[s.id,s]))
  const prior=new Map([...roles].map(([id,source])=>[id,cleanRolePath(source.role)]))
  const names=new Map(prior)
  const removed=new Map<string,RoleChange>()
  const owners=['controlSurface','cardSurface'] as const
  const definitions=owners.flatMap(owner=>intentDefinitions(config,owner))
  const inverse=new Set(definitions.filter(d=>d.active&&d.pattern==='inverse').map(d=>d.roleRef))
  const conflict=(reason:string)=>{plan.conflicts.push(reason)}
  const ids=new Set<string>()
  for(const op of operations){
    const source=roles.get(op.id)
    if(!source || ids.has(op.id) || !!op.rename===!!op.remove){conflict('Invalid role change '+op.id);continue}
    ids.add(op.id)
    if(op.rename){
      if(!/^[a-z][a-z0-9-]*$/.test(op.rename)||op.rename.endsWith('-inverse')||op.rename===NO_COLOR_ROLE){
        conflict('Invalid role name '+op.rename);continue
      }
      names.set(op.id,op.rename)
    }else{
      removed.set(op.id,op)
      names.delete(op.id)
      if(op.id===definitions.find(d=>d.name==='neutral')?.id)conflict('Required internal control bindings depend on the neutral Color Role')
    }
  }
  if(new Set(names.values()).size!==names.size)conflict('Duplicate role name')
  const mapping=new Map<string,string>(),targets=new Map<string,string>()
  for(const [id,before] of prior){
    const op=removed.get(id)
    const target=op?.replacement??id
    const after=names.get(target)
    if(!after){conflict('Choose a retained replacement for '+before);continue}
    if(before!==after)mapping.set(before,after)
    if(op){
      targets.set(id,target)
      if(inverse.has(id)){
        const next=op.inverseReplacement
        const other=definitions.find(d=>d.id===next&&d.pattern==='inverse'&&d.active&&names.has(d.roleRef))
        if(!other){conflict('Choose an enabled inverse replacement for '+before+'-inverse');continue}
        targets.set(id+':inverse',other.id)
        mapping.set(before+'-inverse',names.get(other.roleRef)!+'-inverse')
      }
    }else if(before!==after)mapping.set(before+'-inverse',after+'-inverse')
  }
  if(plan.conflicts.length)return plan
  const edit=(owner:string,before:string,after:string)=>{
    if(before!==after)plan.changes.push({owner,before,after})
    return after
  }
  const ref=(owner:string,value:string)=>{
    const match=/^([\w-]+)\/(\d+)$/.exec(value)
    if(match&&mapping.has(match[1]))return edit(owner,value,mapping.get(match[1])+'/'+match[2])
    for(const [name,to] of mapping)if(value===metaColorPath(name))return edit(owner,value,metaColorPath(to))
    return edit(owner,value,redirectIntent(value,mapping))
  }
  const removedNames=new Set([...removed.keys()].map(id=>prior.get(id)!))
  const rekey=<T>(source:Record<string,T>,project:(key:string)=>string|undefined)=>{
    const result:Record<string,T>={}
    for(const [key,value] of Object.entries(source)){
      const next=project(key)
      if(next===undefined)continue
      if(Object.hasOwn(result,next)){
        if(stableJson(result[next])!==stableJson(value))conflict('Conflicting mappings at '+next)
        continue
      }
      if(next in Object.prototype){conflict('Invalid mapping key '+next);continue}
      result[next]=value
    }
    return result
  }
  const changeSelection=(entry:{supported?:string[];defaultIntent?:string})=>{
    if(entry.supported)entry.supported=[...new Set(entry.supported.map(id=>targets.get(id)??id))]
    if(entry.defaultIntent&&targets.has(entry.defaultIntent))conflict('Choose a new component default before removing '+entry.defaultIntent)
  }
  for(const [id,source] of roles)if(ids.has(id))source.role=edit('colors.sources.'+id,source.role,names.get(id)??NO_COLOR_ROLE)
  for(const values of [config.colors,config.colors.light,config.colors.dark]){
    if(values?.roles)values.roles=rekey(values.roles,key=>removedNames.has(key)?undefined:mapping.get(key)??key)
  }
  const t=config.themes
  const links=revision.intentReplacements??={}
  for(const [key,value] of Object.entries(links))links[key]=mapping.get(value)??value
  for(const [key,value] of mapping)links[key]=value
  for(const owner of owners){
    const rules=revision.generation?.[owner]
    if(rules)for(const key of removed.keys())delete rules[key]
  }
  for(const selection of Object.values(revision.generation?.components??{}))changeSelection(selection)
  for(const product of candidate.products??[]){
    for(const selection of Object.values(product.intents??{}))changeSelection(selection)
    for(const [owner,row] of Object.entries(product.defaults)){
      if(typeof row.intent==='string'&&mapping.has(row.intent))row.intent=edit('ProductDS.'+owner,row.intent,mapping.get(row.intent)!)
    }
  }
  const code=t.modules.code
  const moduleRows=moduleThemeAliases({version:1,code:{...code,enabled:true,removed:[]}},resolveColorSteps(config.colors))
  for(const token of moduleRows)for(const mode of ['light','dark'] as const){
    const next=ref(token.id+'.'+mode,token[mode])
    if(next!==token[mode]){
      const overrides=code.overrides??={}
      const entry=overrides[token.id]??={}
      entry[mode]=next
    }
  }
  for(const theme of t.default?.scopes?.definitions??[]){
    if(theme.domain==='ui')theme.values=rekey(theme.values,id=>mapping.get(id)??id)
    for(const [key,value] of Object.entries(theme.values))theme.values[key]=ref(theme.id+'.'+key,value)
  }
  for(const custom of t.extended.roles)for(const value of Object.values(custom.values)){
    if(!value)continue
    for(const mode of ['light','dark'] as const)value[mode]=ref(custom.id,value[mode])
  }
  for(const role of Object.values(t.default?.meta?.color??{})){
    role.light=ref('theme.meta.light',role.light);role.dark=ref('theme.meta.dark',role.dark)
  }
  if(t.default?.meta?.color)t.default.meta.color=rekey(t.default.meta.color,key=>removedNames.has(key)?undefined:mapping.get(key)??key)
  const slot=(id:string)=>{
    if(id.startsWith("theme/default/meta/color/"))return ref("meta",id)
    const old=id.match(/\/intent\/([^/]+)/)?.[1]
    if(old&&removedNames.has(old)&&revision.convertedSlots?.includes(id))return
    return redirectIntent(id,mapping)
  }
  const rewrite=(rows:typeof t.aliases)=>rows.filter(row=>{
    const name=row.id.match(/\/intent\/([^/]+)/)?.[1]
    if(name&&removedNames.has(name)&&row.id.startsWith('theme/default/models/surface/')){
      if(row.lightOrigin==='user'||row.darkOrigin==='user')conflict('Resolve authored Surface mapping '+row.id)
      return false
    }
    const next=slot(row.id)
    if(!next)return false
    row.id=edit('theme.binding',row.id,next)
    if(row.exportId)row.exportId=redirectIntent(row.exportId,mapping)
    for(const mode of ['light','dark'] as const)row[mode]=ref(row.id+'.'+mode,row[mode])
    return true
  })
  t.aliases=rewrite(t.aliases)
  if(t.componentOverrides)t.componentOverrides=rewrite(t.componentOverrides)
  if(t.default?.bindings)t.default.bindings=rewrite(t.default.bindings)
  for(const [id,patch] of Object.entries(revision.appearanceBindings??{})){
    for(const value of Object.values(patch))value.colorRef=ref(id,value.colorRef)
    revision.appearanceBindings![id]=rekey(patch,slot)
  }
  revision.convertedSlots=revision.convertedSlots?.flatMap(id=>slot(id)??[])
  if(t.stateOverrides){
    for(const [path,values] of Object.entries(t.stateOverrides)){
      const intent=path.match(/\/intent\/([^/]+)/)?.[1]
      if(intent&&removedNames.has(intent)&&values.lightOrigin==='auto'&&values.darkOrigin==='auto'){
        delete t.stateOverrides[path]
        continue
      }
      for(const mode of ['light','dark'] as const)values[mode]=ref(path+'.'+mode,values[mode])
    }
    t.stateOverrides=rekey(t.stateOverrides,slot)
  }
  if(t.stateApplications)t.stateApplications=rekey(t.stateApplications,slot)
  t.transparency.overrides=rekey(t.transparency.overrides,slot)
  const bases=t.surfaceBases
  if(bases?.offsets)bases.offsets=rekey(bases.offsets,slot)
  if(bases?.defaults){
    bases.defaults=rekey(bases.defaults,key=>removedNames.has(key.split('/').at(-1)!)?undefined:redirectIntent(key,mapping))
    for(const [key,value] of Object.entries(bases.defaults))bases.defaults[key]=ref(key,value)
  }
  for(const [key,values] of Object.entries(bases?.branches??{}))
    for(const mode of ['light','dark'] as const)if(values[mode])values[mode]=ref(key,values[mode])
  if(bases)bases.branches=rekey(bases.branches,slot)
  for(const gradient of Object.values(gradientsOf(t)??{}))
    for(const variant of [gradient,...Object.values(gradient.states??{})])
      for(const layer of variant.layers??[])for(const stop of layer.stops)stop.color=ref('gradient.'+gradient.name,stop.color)
  for(const product of config.products)for(const token of product.tokens)
    for(const mode of ['light','dark'] as const)token[mode].ref=ref(product.id+'.'+token.id,token[mode].ref)
  for(const mode of Object.values(config.axes?.appearance??{})){
    if(mode.backgroundSources){
      mode.backgroundSources=rekey(mode.backgroundSources,slot)
      for(const [path,source] of Object.entries(mode.backgroundSources))if(source.type==='color')source.ref=ref(path,source.ref)
    }
    mode.colorOverrides=rekey(mode.colorOverrides,slot)
    for(const [key,value] of Object.entries(mode.colorOverrides))mode.colorOverrides[key]=ref(key,value)
  }
  for(const rules of Object.values(config.components.recipeOverrides?.appearances??{}))for(const [owner,rows] of Object.entries(rules)){
    for(const row of rows){
      if(row.when.intent)row.when.intent=mapping.get(row.when.intent)??row.when.intent
      for(const fields of Object.values(row.set))for(const value of Object.values(fields))
        if(typeof value==='object'&&'token' in value)value.token=ref(owner,value.token)
    }
  }
  if(plan.conflicts.length)return plan
  try{
    const {documents}=exportAppearances(config)
    for(const document of documents.values())for(const issue of document.issues)(issue.severity==='error'?plan.conflicts:plan.diagnostics).push(issue.path+' — '+issue.message)
    if(!plan.conflicts.length)plan.candidate=candidate
  }catch(error){conflict((error as Error).message)}
  return plan
}

function redirectIntent(value:string,mapping:ReadonlyMap<string,string>){
  return value.replace(/^(theme\/default\/(?:models\/surface|archetypes\/(?:controlSurface|cardSurface)|control\/(?:button\/controlSurface|input))\/intent\/)([^/]+)/,
    (_,prefix,id)=>prefix+(mapping.get(id)??id))
}

export function commitRoleChanges(current:RoleScope,plan:ReplacementPlan){
  if(!plan.candidate||plan.conflicts.length)throw Error('Resolve all replacement conflicts before applying changes')
  if(stableJson(current)!==plan.revision)throw Error('Revision changed. Repeat the dry run.')
  return {next:structuredClone(plan.candidate),undo:structuredClone(current)}
}
