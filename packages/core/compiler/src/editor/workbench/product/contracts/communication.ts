import {environmentProvider,environmentDomain,type EnvironmentReference} from './environment'
import {checkEvents} from './events'
import {accepts,compatible,copy,get,validId,type Axis,type Binding,type Call,type Context,type Definition,type Domain,type Instance,type Value,type Values} from './model'
import {mapValue} from './binding'
import {dependencies} from './rules'

export type SharedValues=Record<string,Value|null>
export interface Channel extends Domain {
  environment?:EnvironmentReference
  name:string
  kind:'state'|'context'|'record'|'environment'|'responsive'
  key?:string
  initial?:Value|null
  nullable?:boolean
  required?:boolean
  readonly?:boolean
  exposed?:boolean
}
export interface Communication {
  events?:Record<string,import('./events').ScopedEvent>
  forward?:Record<string,string>
  fields?:Record<string,Channel>
  provide?:Record<string,string>
  isolate?:boolean
}
export type ModelLink={scope:string,field:string,write?:Binding['map']}
type Report=(code:string,key:string,reason:string,fix?:string)=>void
export type Provided=Map<string,{slotScoped?:boolean,domain:Domain,value?:Value,chain:string[],link?:ModelLink}>
const channelId=(id:string)=>'@'+id
export function writable(field:Channel|undefined){
  return !!field&&!field.readonly&&(field.kind==='state'||field.kind==='context'&&field.exposed)
}
export function acceptsShared(field:Channel,value:unknown){
  return field.nullable&&value===null||accepts(field,value)
}
export function modelInputs(ctx:Context,component:string){
  const row=get(ctx.catalog,component)
  const result:Record<string,Axis>={}
  for(const name of row?.members?.models??[]){
    const input=get(row?.axes,name)??get(row?.props,name)?.input
    if(input&&validId(name))result[name]=input
  }
  return result
}
export function checkCommunication(d:Definition,ctx:Context,domains:Record<string,Axis>,fail:Report){
  const c=d.communication
  checkEvents(d,domains,fail)
  const names=new Set<string>()
  for(const [id,f] of Object.entries(c?.fields??{})){
    if(!validId(id)||!f.name?.trim()||names.has(f.name)||!['state','context','record','environment','responsive'].includes(f.kind)||
      !Array.isArray(f.choices)||(!f.choices.length&&!f.scalar&&!f.range)||f.kind!=='state'&&f.kind!=='environment'&&!validId(f.key??id)||
      (f.kind==='state'||f.initial!==undefined)&&!acceptsShared(f,f.initial))
      fail('INVALID_CHANNEL',id,'Invalid channel, domain or initial value','Choose a unique name and compatible initial value')
    if(f.kind==='environment'){
      const ref=f.environment,provider=environmentProvider(f.key??'',ref?.custom)
      const selector=ref?.selector
      if(!provider||!ref||!d.parts.some(p=>p.id===ref.consumer)||f.nullable||f.exposed||
        selector!==undefined&&!(typeof selector==='object'&&selector&&validId(selector.ancestor)||['system','application','nearest'].includes(String(selector)))||
        !compatible(environmentDomain(provider),f)||!compatible(f,environmentDomain(provider))||
        f.range?.unit!==environmentDomain(provider).range?.unit)
        fail('INVALID_ENVIRONMENT',id,'Choose a registered provider, compatible type and consumer')
    }
    names.add(f.name)
  }
  for(const [key,source] of Object.entries(c?.provide??{}))
    if(!validId(key)||!get(domains,source))fail('INVALID_PROVIDER',key,'Unknown context source','Select a declared source')
  for(const slot of d.slots)for(const [key,source] of Object.entries(slot.provide??{})){
    if(!validId(key)||typeof source!=='string'||!get(domains,source)||
      !(source.startsWith(slot.owner+'.')||source.startsWith('@')||get(d.facets,source)))
      fail('INVALID_PROVIDER','slot.'+slot.id+'/'+key,'Choose a declared parent property or channel')
  }
  for(const [target,b] of Object.entries(d.bindings)){
    if(b.mode===undefined||b.mode==='oneWay')continue
    const [part,prop]=target.split('.')
    const input=get(modelInputs(ctx,d.parts.find(p=>p.id===part)?.component??''),prop)
    const field=b.source.startsWith('@')&&get(c?.fields,b.source.slice(1))
    const reversible=field&&input&&(b.map?!!b.write&&b.fallback===undefined&&b.map.every(({from,to})=>
      b.write!.filter(r=>r.from===to&&r.to===from).length===1)&&b.write.length===b.map.length&&
      new Set(b.map.map(row=>row.to)).size===b.map.length&&input.choices.every(v=>b.write!.some(r=>r.from===v))&&!input.scalar:
      !b.write&&compatible(input,field)&&compatible(field,input))
    if(b.mode!=='twoWay'||!field||!writable(field)||!reversible||d.locks[target]==='value'||d.variantOverrides?.[target]||input?.recipeLocked)
      fail('INVALID_TWO_WAY_BINDING',target,'Use a writable field and a controlled model with a reversible domain','Change to one-way or supply compatible read and write mappings')
  }
}

export function scopeChannels(d:Definition,path:string,input:Call,parents:Provided,fail:Report){
  const inherited:Provided=d.communication?.isolate?new Map():parents
  const links=new Map<string,ModelLink>()
  const values:Values={}
  const chains=new Map<string,string[]>()
  const fields=d.communication?.fields
  for(const key of Object.keys(input.shared??{}))if(get(fields,key)?.kind!=='state')
    fail('COMMUNICATION_SCOPE_VIOLATION',key,'Unknown state owner')
  for(const [id,f] of Object.entries(fields??{})){
    if(f.kind==='environment')continue
    const key=f.key??id
    const name=channelId(id)
    const provided=f.kind==='context'?inherited.get(key):undefined
    const value=f.kind==='state'?get(input.shared,id):f.kind==='context'?provided?.value:
      f.kind==='record'?get(input.record?.values,key):get(input[f.kind],key)
    const selected=value===undefined?f.initial:value
    if(provided&&!compatible(provided.domain,f))fail('CONTEXT_TYPE',id,'Incompatible context provider')
    if(selected===undefined){
      if(f.required)fail('MISSING_CONTEXT',id,'Missing '+f.kind+' source '+key,'Provide a compatible channel or an explicit fallback')
    }else if(!acceptsShared(f,selected))fail('INVALID_CHANNEL_VALUE',id,'Value outside channel domain')
    else if(selected!==null)values[name]=selected
    chains.set(name,[path+'/'+f.kind+'/'+id,...provided?.chain??[],...value===undefined&&f.initial!==undefined?['initial']:[]])
    if(writable(f)){
      if(f.kind==='state')links.set(name,{scope:path,field:id})
      else if(provided?.link)links.set(name,provided.link)
      else fail('READ_ONLY_CONTEXT',id,'No writable state provider')
    }
  }
  function provide(read:(key:string)=>Value|undefined):Provided{
    const next:Provided=new Map([...inherited].filter(([,entry])=>!entry.slotScoped))
    for(const [key,source] of Object.entries(d.communication?.provide??{})){
      const domain=get(fields,source.slice(1))
      const link=domain?.exposed&&links.get(source)||undefined
      const value=read(source)
      next.set(key,{value,domain:source.startsWith('@')&&domain||{choices:value===undefined?[]:[value]},link,chain:[path+'/'+source,...chains.get(source)??[]]})
    }
    return next
  }
  function through(slot:Definition['slots'][number]|undefined, base:Provided, domains:Record<string,Axis>,read:(key:string)=>Value|undefined){
    if(!slot?.provide)return base
    const next=new Map(base)
    for(const [key,source] of Object.entries(slot.provide)){
      const domain=get(domains,source)
      if(!domain)continue
      const link=source.startsWith('@')&&get(fields,source.slice(1))?.exposed?links.get(source):undefined
      next.set(key,{domain,value:read(source),slotScoped:true,link,
        chain:[path+'/slot.'+slot.id+'/'+key,path+'/'+source,...chains.get(source)??[]]})
    }
    return next
  }
  return {values,chains,links,provide,through}
}
export function readModelWrite(link:ModelLink,value:Value){
  const result=mapValue({source:link.field,map:link.write},value)
  if(result===undefined)throw Error('Unmapped model value')
  return result
}
export function communicationUsages(d:Definition,id:string){
  const ref=channelId(id)
  const users=dependencies(d,ref)
  for(const [key,source] of Object.entries(d.communication?.provide??{}))if(source===ref)users.push('provide/'+key)
  for(const slot of d.slots)for(const [key,source] of Object.entries(slot.provide??{}))
    if(source===ref)users.push('slot.'+slot.id+'/'+key)
  for(const part of d.parts)for(const b of part.interaction?.bindings??[])
    if(b.action?.type==='emit'&&Object.values(b.action.payload??{}).some(v=>typeof v==='object'&&v.source===ref))users.push(part.id)
  for(const [key,event] of Object.entries(d.communication?.events??{}))
    for(const {action} of event.subscriptions)if('target' in action&&action.target===id||action.type==='set'&&typeof action.value==='object'&&action.value.source===ref)users.push('event/'+key)
  return users
}
export function editCommunication(d:Definition,change:(next:Communication)=>void){
  const next=copy(d)
  change(next.communication??={})
  for(const id of Object.keys(d.communication?.fields??{}))if(!get(next.communication?.fields,id)&&communicationUsages(next,id).length)
    throw Error('Remove dependent connections before deleting '+id)
  return next
}
export function inspectCommunication(tree:Instance,target:string){
  return {scope:tree.path,target,trace:get(tree.traces,target),issues:tree.issues.filter(i=>i.address.endsWith('/'+target))}
}
