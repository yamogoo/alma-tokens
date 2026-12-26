import {copy,mergeLayer,validId,type Definition,type Diagnostic,type Product,type Layer} from './model'

export type BuildSubject='definition'|'part'|'sheet'|'section'|'group'|'instance'
export const buildKey=(kind:BuildSubject,id:string,owner?:string)=>kind+'/'+(owner?owner+'/':'')+id
export function checkBuildKeys(keys:unknown):asserts keys is string[]{
  if(!Array.isArray(keys)||new Set(keys).size!==keys.length||keys.some(key=>{
    if(typeof key!=='string')return true
    const [kind,...ids]=key.split('/')
    return !['definition','part','sheet','section','group','instance'].includes(kind)||
      ids.length!==(kind==='part'?2:1)||!ids.every(validId)
  }))throw Error('Invalid build inclusion settings')
}
export function changeInclusion(product:Product,keys:string[],included:boolean){
  checkBuildKeys(keys)
  const set=new Set(product.buildExcluded)
  for(const key of keys)if(included)set.delete(key);else set.add(key)
  const next={...product}
  if(set.size)next.buildExcluded=[...set].sort()
  else delete next.buildExcluded
  return next
}
export interface BuildEntry {
  key:string; name:string; parent?:string; local:boolean; included:boolean; excludedBy?:string
}
export function buildEntry(excluded:Set<string>,key:string,name:string,parent?:BuildEntry):BuildEntry{
  const local=!excluded.has(key)
  const excludedBy=parent?.excludedBy??(!local?key:undefined)
  return {key,name,parent:parent?.key,local,included:!excludedBy,excludedBy}
}
export function buildIssue(chain:string[],id:string):Diagnostic{
  return {code:'COMPONENT_EXCLUDED_FROM_BUILD',address:chain.join('/'),chain,
    reason:id+' is excluded from the build',fix:'Include the dependency, replace it or exclude the consumer'}
}

function partEntries(d:Definition,excluded:Set<string>,owner:BuildEntry){
  const parents=new Map<string,string>()
  for(const slot of d.slots)for(const id of [...slot.fallback,...slot.content??[]])parents.set(id,slot.owner)
  const rows=new Map<string,BuildEntry>()
  const parts=new Map(d.parts.map(p=>[p.id,p]))
  function visit(id:string,trail:string[]):BuildEntry{
    const cached=rows.get(id)
    if(cached)return cached
    if(trail.includes(id))throw Error('Circular composition · '+[...trail,id].join('/'))
    const parent=parents.get(id)
    const row=buildEntry(excluded,buildKey('part',id,d.id),parts.get(id)?.name??id,
      parent&&parts.has(parent)?visit(parent,[...trail,id]):owner)
    rows.set(id,row)
    return row
  }
  for(const part of d.parts)visit(part.id,[])
  return rows
}

function projectLayer(layer:Layer,excluded:Set<string>,hidden:Set<string>){
  for(const id of hidden){
    delete layer.definitions[id]
    delete layer.overrides[id]
    delete layer.defaults[id]
  }
  for(const d of Object.values(layer.definitions)){
    const rows=partEntries(d,excluded,buildEntry(excluded,buildKey('definition',d.id),d.name))
    const keep=(id:string)=>rows.get(id)?.included!==false
    d.parts=d.parts.filter(p=>keep(p.id))
    for(const part of d.parts)if(part.spatial)for(const [id,row] of Object.entries(part.spatial.regions))
      if(!keep(id)&&!row.required)delete part.spatial.regions[id]
    for(const event of Object.values(d.communication?.events??{})){
      event.publishers=event.publishers.filter(keep)
      event.subscriptions=event.subscriptions.filter(s=>keep(s.part))
    }
    d.slots=d.slots.filter(s=>keep(s.owner))
    for(const slot of d.slots){
      slot.fallback=slot.fallback.filter(keep)
      if(slot.content)slot.content=slot.content.filter(keep)
    }
    // Keep incoming references from retained owners for ordinary validation.
    for(const bag of [d.bindings,d.locks,d.variantOverrides,layer.overrides[d.id]])if(bag)
      for(const key of Object.keys(bag))if(!keep(key.split('.')[0]))delete bag[key]
    for(const [key,event] of Object.entries(d.events))if(!keep(event.part))delete d.events[key]
  }
}

/** Project only at the preview or delivery boundary. The authoring document
 * retains all branches, local flags, locks and bindings. */
export function buildProduct(source:Product){
  const excluded=new Set(source.buildExcluded)
  const entries:BuildEntry[]=[]
  const hidden=new Set<string>()
  const issues:Diagnostic[]=[]
  const graph:Record<string,string[]>={}
  const layer=mergeLayer(source)
  for(const d of Object.values(layer.definitions)){
    const row=buildEntry(excluded,buildKey('definition',d.id),d.name)
    entries.push(row,...partEntries(d,excluded,row).values())
    if(!row.included)hidden.add(d.id)
  }
  const product=excluded.size?copy(source):source
  if(excluded.size){
    delete product.buildExcluded
    projectLayer(product,excluded,hidden)
    if(product.extends)projectLayer(product.extends,excluded,hidden)
    for(const id of hidden)delete product.overrides[id]
  }
  for(const d of Object.values(mergeLayer(product).definitions)){
    const refs=[...d.parts.map(p=>p.component),...d.slots.flatMap(s=>s.accept.map(p=>p.component)),...d.inheritedApi?[d.inheritedApi]:[]]
    graph[d.id]=[...new Set(refs)]
    for(const target of graph[d.id])if(hidden.has(target))issues.push(buildIssue([d.id,target],target))
    if(!d.parts.length&&layer.definitions[d.id]?.parts.length)issues.push(buildIssue([d.id],'All root parts'))
  }
  return {product,entries,hidden:[...hidden],issues,graph}
}
