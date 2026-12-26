import {COLOR_TREATMENTS} from '@alma-tokens/tokens/recipe-facets'
import type {ThemeBuilderConfig,ThemeMode} from './domain'
import type {IntentOwner,systemIntents} from './intentPolicy'

export type IntentPatch={
  roleRef?:string
  /** Per mode, then treatment.channel. Only role IDs may be bound here. */
  bindings?:Partial<Record<ThemeMode,Record<string,string>>>
}
export type IntentExtension=IntentPatch & (
  | {operation:'add';id:string;name:string;base:string}
  | {operation:'override';id:string}
)
export type ArchetypeExtensions=Partial<Record<IntentOwner,IntentExtension[]>>
type System=ReturnType<typeof systemIntents>[number]
export type EffectiveIntent=Omit<System,'base'> & {
  base?:string
  operation?:IntentExtension['operation']
  roleName:string
  sourceId:string
  chain:string[]
  bindings:Record<string,{role:string;from:string}>
}
const modes=['light','dark'] as const
function fields(value:unknown,allowed:readonly string[]){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid extension record')
 for(const key of Object.keys(value))if(!allowed.includes(key))throw Error('Unsupported extension field '+key)
}
export function mergeIntents(config:ThemeBuilderConfig,owner:IntentOwner,system:System[]):EffectiveIntent[]{
 const groups=config.themes.extended?.archetypes
 if(groups!==undefined){
   fields(groups,['controlSurface','cardSurface'])
   if(!config.themes.revision)throw Error('Archetype extensions require Core 45')
   const ids=new Set<string>()
   for(const group of Object.values(groups)){
     if(!Array.isArray(group))throw Error('Invalid extension list')
     for(const row of group)if(row?.operation==='add'){
       if(ids.has(row.id))throw Error('Duplicate extension ID '+row.id)
       ids.add(row.id)
     }
   }
 }
 const roles=new Map(system.filter(d=>d.pattern==='default').map(d=>[d.id,d.name]))
 const defaults=new Map(system.map(d=>[d.id,d]))
 const names=new Set(system.map(d=>d.name))
 const patches=new Map<string,IntentExtension>()
 const additions:string[]=[]
 for(const item of groups?.[owner]??[]){
   fields(item,['operation','id','bindings','roleRef',...(item?.operation==='add'?['base','name']:[])])
   if(typeof item.id!=='string'||!item.id||patches.has(item.id))throw Error('Duplicate or missing intent ID '+item.id)
   if(item.operation==='add'){
     if(!/^intent-[a-z0-9-]+$/.test(item.id)||defaults.has(item.id))throw Error('Invalid extension ID '+item.id)
     if(typeof item.name!=='string'||!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(item.name)||
       item.name.endsWith('-inverse')||names.has(item.name)||item.name in Object.prototype)throw Error('Invalid or duplicate intent '+item.name)
     names.add(item.name)
     additions.push(item.id)
   }else if(item.operation!=='override'||!defaults.get(item.id)?.active)throw Error('Invalid intent override '+item.id)
   if(item.bindings!==undefined)fields(item.bindings,modes)
   patches.set(item.id,item)
 }
 const resolved=new Map<string,EffectiveIntent>()
 const pending=new Set<string>()
 function visit(id:string):EffectiveIntent{
   const cached=resolved.get(id)
   if(cached)return cached
   if(pending.has(id))throw Error('Circular intent inheritance '+id)
   pending.add(id)
   const patch=patches.get(id)
   const add=patch?.operation==='add'?patch:undefined
   const parent=add?visit(add.base):undefined
   const source=parent??defaults.get(id)
   if(!source||parent&&!parent.active)throw Error('Missing or inactive base intent '+id)
   const roleRef=patch?.roleRef===undefined?source.roleRef:patch.roleRef
   const roleName=roles.get(roleRef)
   if(!roleName)throw Error('Invalid Meta Color Role '+roleRef)
   const bindings={...parent?.bindings}
   for(const mode of modes){
     const local=patch?.bindings?.[mode]
     if(local===undefined)continue
     fields(local,COLOR_TREATMENTS.flatMap(t=>['background','border','foreground'].map(c=>t+'.'+c)))
     for(const [path,ref] of Object.entries(local)){
       const role=roles.get(ref)
       if(!role)throw Error('Invalid Meta Color Role '+ref)
       bindings[mode+'.'+path]={role,from:id}
     }
   }
   const row:EffectiveIntent={...source,id,roleRef,roleName,name:add?.name??source.name,
     base:add?.base??('base' in source?source.base:undefined),sourceId:parent?.sourceId??id,operation:patch?.operation,
     chain:[...parent?.chain??[],id],bindings}
   pending.delete(id)
   resolved.set(id,row)
   return row
 }
 return [...defaults.keys(),...additions].map(visit)
}
