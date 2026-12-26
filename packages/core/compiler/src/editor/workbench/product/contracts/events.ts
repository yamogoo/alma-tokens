import {accepts,compatible,get,validId,type Axis,type Binding,type Definition,type Domain,type Instance,type Values,type Value} from './model'
import {acceptsShared,type SharedValues} from './communication'
import {mapValue} from './binding'
export type Payload=Record<string,Binding|Value>
export type Effect=
  | {type:'toggle'|'reset',target:string}
  | {type:'set',target:string,value:Binding|Value}
  | {type:'emit',target:string,payload?:Payload}
  | {type:'focus'}
export interface ScopedEvent {
  name:string
  description?:string
  exposed?:boolean
  payload:Record<string,Domain>
  publishers:string[]
  subscriptions:{part:string,action:Effect}[]
}
export interface Changes {
  writes:Record<string,SharedValues>
  events:{scope:string,event:string,part:string,payload:Values,subscribers:string[]}[]
  focus?:{scope:string,part:string}
}
type Report=(code:string,key:string,reason:string,fix?:string)=>void
function matches(value:Value|Binding|undefined,domain:Domain,sources:Record<string,Axis>){
  if(!value||typeof value!=='object')return accepts(domain,value)
  const input=get(sources,value.source)
  return !!input&&(value.map?value.map.every(r=>accepts(input,r.from)&&accepts(domain,r.to))&&
    (value.fallback===undefined?!!input.choices.length&&input.choices.every(v=>value.map!.some(r=>r.from===v)):accepts(domain,value.fallback)):
    compatible(input,domain))
}
export function validatePayload(event:ScopedEvent,payload:Payload={},sources:Record<string,Axis>){
  return Object.keys(payload).length===Object.keys(event.payload).length&&
    Object.entries(event.payload).every(([id,domain])=>matches(get(payload,id),domain,sources))
}
export function checkEvents(d:Definition,sources:Record<string,Axis>,fail:Report){
  const c=d.communication
  if(!c?.events)return
  const parts=new Set(d.parts.map(p=>p.id))
  const edges=new Map<string,string[]>()
  for(const [id,e] of Object.entries(c.events)){
    if(!validId(id)||!e.name.trim()||get(d.events,id)||e.publishers.some(part=>!parts.has(part))||
      Object.keys(e.payload).some(key=>!validId(key)))fail('INVALID_EVENT',id,'Invalid event owner, payload or publisher')
    const available={...sources,...Object.fromEntries(Object.entries(e.payload).map(([key,v])=>['$'+key,v]))}
    const refs:string[]=[]
    for(const {part,action} of e.subscriptions){
      if(!parts.has(part))fail('INVALID_SUBSCRIPTION',part,'Unknown subscriber')
      if(action.type==='focus')continue
      if(action.type==='emit'){
        refs.push(action.target)
        const next=get(c.events,action.target)
        if(!next?.publishers.includes(part)||!validatePayload(next,action.payload,available))
          fail('INVALID_EVENT_PAYLOAD',id,'Incompatible forwarded event or publisher')
        continue
      }
      const field=get(c.fields,action.target)
      if(!field||field.kind!=='state'||field.readonly||
        !(action.type==='reset'||action.type==='toggle'&&accepts(field,true)&&accepts(field,false)||
          action.type==='set'&&matches(action.value,field,available)))
        fail('INVALID_EVENT_TARGET',id,'Subscription requires a compatible writable field')
    }
    edges.set(id,refs)
  }
  const done=new Set<string>()
  function visit(id:string,path:string[]){
    if(done.has(id))return
    if(path.includes(id)||path.length>=32)return fail('EVENT_CYCLE',id,[...path,id].join(' → '),'Remove circular or excessively deep emissions')
    for(const ref of edges.get(id)??[])visit(ref,[...path,id])
    done.add(id)
  }
  for(const id of edges.keys())visit(id,[])
}
export function scopeInstance(root:Instance,path:string){
  let node:Instance|undefined=root
  const [key,...parts]=path.split('/')
  if(key!==root.path)return
  for(const part of parts)node=get(node?.children,part)
  return node
}
export function stateChanges(root:Instance,definitions:Record<string,Definition>,scope:string,values:SharedValues):Changes{
  const tree=scopeInstance(root,scope)
  const fields=tree&&get(definitions,tree.id)?.communication?.fields
  for(const [id,value] of Object.entries(values)){
    const field=get(fields,id)
    if(!field||field.kind!=='state'||field.readonly||!acceptsShared(field,value))throw Error('INVALID_STATE_WRITE · '+id)
  }
  return {events:[],writes:{[scope]:values}}
}

// No global registrations. Dispatch is a bounded transaction on one live instance.
// The caller applies its writes only after every nested publication succeeds.
export function publishEvent(root:Instance,definitions:Record<string,Definition>,scope:string,part:string,id:string,payload:Payload={},excluded:string[]=[]){
  const result:Changes={events:[],writes:{}}
  function publish(path:string,owner:string,key:string,data:Payload,stack:string[],incoming:Values={}){
    const instance=scopeInstance(root,path)
    const def=instance&&get(definitions,instance.id)
    const event=get(def?.communication?.events,key)
    const token=path+'/'+key
    if(!def||!instance||!event||!event.publishers.includes(owner)||excluded.includes(def.id))throw Error('COMMUNICATION_SCOPE_VIOLATION · '+token)
    if(stack.includes(token)||stack.length>=32||result.events.length>=256)throw Error('EVENT_CYCLE · '+token)
    const active=(id:string)=>instance.active[id]&&!excluded.includes(def.parts.find(p=>p.id===id)?.component??'')
    if(!active(owner))return
    function read(input:Value|Binding,values=incoming){
      if(typeof input!=='object')return input
      const ref=input.source
      const value=ref.startsWith('$')?get(values,ref.slice(1)):get(instance!.values,ref)
      const mapped=mapValue(input,value)
      if(mapped===undefined)throw Error('INVALID_EVENT_PAYLOAD · '+ref)
      return mapped
    }
    const fields=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,read(v)]))
    if(!validatePayload(event,fields,{}))throw Error('INVALID_EVENT_PAYLOAD · '+token)
    const subscribers=event.subscriptions.filter(s=>active(s.part))
    result.events.push({scope:path,event:key,part:owner,payload:fields,subscribers:subscribers.map(s=>s.part)})
    for(const {part,action} of subscribers){
      if(action.type==='focus'){result.focus={scope:path,part};continue}
      if(action.type==='emit'){publish(path,part,action.target,action.payload??{},[...stack,token],fields);continue}
      const field=get(def.communication?.fields,action.target)
      const writes=result.writes[path]??={}
      const previous=Object.hasOwn(writes,action.target)?writes[action.target]:instance.values['@'+action.target]
      const value=action.type==='toggle'?!previous:action.type==='reset'?field?.initial:action.type==='set'?read(action.value,fields):undefined
      if(!field||field.kind!=='state'||field.readonly||value===undefined||!acceptsShared(field,value)||
        action.type==='toggle'&&typeof previous!=='boolean')throw Error('INVALID_STATE_WRITE · '+action.target)
      writes[action.target]=value
    }
    const forward=get(def.communication?.forward,key)
    if(forward&&path.includes('/')){
      const split=path.lastIndexOf('/')
      if(!event.exposed)throw Error('COMMUNICATION_SCOPE_VIOLATION · '+token)
      publish(path.slice(0,split),path.slice(split+1),forward,fields,[...stack,token])
    }
  }
  publish(scope,part,id,payload,[])
  return result
}
