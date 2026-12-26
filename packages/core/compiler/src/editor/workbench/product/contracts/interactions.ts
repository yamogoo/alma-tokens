import {validatePayload,type Payload} from './events'
import {accepts,get,validId,type Context,type Definition,type Part,type Node} from './model'

const pointer=['pointerdown','pointerup','pointermove','pointerenter','pointerleave','pointerover','pointerout','pointercancel'] as const
const mouse=['click','dblclick','contextmenu'] as const
const keys=['keydown','keyup'] as const
const focus=['focus','blur','focusin','focusout'] as const
export const eventChannels=[...pointer,...mouse,...keys,...focus,'input','change','submit','reset','scroll','wheel'] as const
export type EventChannel=typeof eventChannels[number]
export const eventModifiers=['self','stop','prevent','capture','once','passive'] as const
export type EventModifier=typeof eventModifiers[number]
export type PointerPolicy='auto'|'none'
export interface EventFilters {
  pointer?:'mouse'|'touch'|'pen'
  button?:'primary'|'secondary'|'auxiliary'
  key?:string
  ctrl?:boolean
  shift?:boolean
  alt?:boolean
  meta?:boolean
  exact?:boolean
}
export type InteractionAction={type:'emit',target:string,payload?:Payload}|{type:'toggle',target:string}|{type:'set',target:string,value:boolean}
export interface EventBinding {
  id:string
  event:EventChannel
  modifiers:EventModifier[]
  filters?:EventFilters
  action?:InteractionAction
}
export interface Interaction {
  pointerPolicy?:PointerPolicy
  bindings?:EventBinding[]
  locked?:boolean
}
export type InteractionOverrides=Record<string,Interaction>

const controls=new Set(['button','iconButton','link','toggle','checkbox','switch','radio','input','passwordInput','textarea','select','slider','menuTrigger'])
const containers=new Set(['card','container','inline','stack','box','form','field','overlay','dialog','section','scrollArea','page','sheet'])
const fields=new Set(['checkbox','switch','radio','input','passwordInput','textarea','select','slider'])
const noncancelable=new Set<string>([...focus,'pointerenter','pointerleave','pointercancel','scroll','change','input'])
export function interactionContract(d:Definition,part:Pick<Part,'component'>,ctx:Context){
  const id=part.component
  const caps=ctx.capabilities
  const hasPointer=!caps||caps.mouse||caps.touch||caps.pen
  const control=controls.has(id)
  const container=containers.has(id)||!get(ctx.catalog,id)
  const events:EventChannel[]=[]
  if(control||container||id==='label'||id==='image'){
    if(hasPointer)events.push(...pointer)
    events.push('click')
    if(!caps||caps.mouse||caps.pen)events.push('dblclick','contextmenu')
    if(control||container){
      if(!caps||caps.keyboard)events.push(...keys)
      events.push(...focus)
    }
    if(fields.has(id)||id==='form')events.push('input','change')
    if(id==='form')events.push('submit','reset')
    if(container)events.push('scroll')
    if(container&&(!caps||caps.mouse))events.push('wheel')
  }
  const states=Object.keys(d.facets).filter(key=>{
    const f=d.facets[key]
    return f.state&&!f.interactionPart&&!f.compute&&!f.private&&accepts(f,true)&&accepts(f,false)
  })
  return {events,states,outputs:[...Object.keys(d.events),...Object.entries(d.communication?.events??{}).filter(([,e])=>e.publishers.includes((part as Part).id)).map(([id])=>id)],control,pointer:hasPointer,modifiers:eventModifiers,
    required:control?['activation','focus','keyboard']:id==='form'?['submission']:[]}
}

type Report=(code:string,key:string,reason:string,fix:string)=>void
export function resolveInteraction(d:Definition,part:Pick<Part,'id'|'component'|'interaction'>,ctx:Context,local:Interaction|undefined,fail:Report,sources:Record<string,import('./model').Axis>={}){
  const base=part.interaction
  if(!base&&!local)return
  const address=part.id+'.interaction'
  if(local&&(base?.locked||local.locked!==undefined)){
    fail('LOCKED_INTERACTION',address,'Instance cannot override a lock','Reset the instance interaction')
    local=undefined
  }
  const result={...base,...local}
  const {events,states,outputs,control,pointer:enabled}=interactionContract(d,part,ctx)
  if(result.pointerPolicy!==undefined&&(!enabled||!['auto','none'].includes(result.pointerPolicy)))
    fail('UNSUPPORTED_POINTER_POLICY',address,'Pointer policy unavailable','Reset the pointer policy or enable pointer input')
  const ids=new Set<string>()
  const bindings:EventBinding[]=[]
  if(result.bindings!==undefined&&!Array.isArray(result.bindings)){
    fail('INVALID_EVENT_BINDING',address,'Invalid event list','Reset event bindings')
    return
  }
  for(const binding of result.bindings??[]){
    let valid=true
    function error(code:string,reason:string,fix='Edit or remove the binding'){
      valid=false
      fail(code,address+'/'+binding?.id,reason,fix)
    }
    if(!binding||!validId(binding.id)||ids.has(binding.id)||!Array.isArray(binding.modifiers)){
      error('INVALID_EVENT_BINDING','Expected a unique binding ID and ordered modifiers')
      continue
    }
    ids.add(binding.id)
    const {event,modifiers:m,action,filters:f}=binding
    if(!events.includes(event))error('UNSUPPORTED_EVENT_CHANNEL','Channel unavailable for this component or platform','Select a supported event')
    if(m.some(v=>!eventModifiers.includes(v))||new Set(m).size!==m.length)
      error('INVALID_EVENT_MODIFIER','Unknown or repeated modifier')
    if(m.includes('prevent')){
      if(m.includes('passive'))error('INCOMPATIBLE_EVENT_MODIFIERS','Passive listeners cannot prevent default actions','Remove passive or prevent')
      if(noncancelable.has(event))error('NON_CANCELABLE_EVENT','Event has no cancelable default','Remove prevent')
      if((control&&['click','pointerdown','keydown','keyup'].includes(event))||
        (event.startsWith('key')&&(!f?.key||['Tab','Escape','Enter','Space',' '].includes(f.key))))
        error('ACCESSIBILITY_CONFLICT','Preserve focus, navigation and native activation','Remove prevent')
    }
    if(m.includes('stop')&&event.startsWith('key')&&(!f?.key||['Escape','Tab'].includes(f.key)))
      error('ACCESSIBILITY_CONFLICT','Keep navigation and dismissal available','Narrow the key filter or remove stop')
    if(m.includes('capture')&&m.includes('stop')&&(!m.includes('self')||m.indexOf('self')>m.indexOf('stop')))
      error('ACCESSIBILITY_CONFLICT','Capture can block required descendant handlers','Use bubble or guard with self before stop')
    if(f!==undefined){
      const caps=ctx.capabilities
      const bad=!f||typeof f!=='object'||Array.isArray(f)||Object.entries(f).some(([key,value])=>{
        if(key==='key')return !event.startsWith('key')||typeof value!=='string'||!value||value.length>64
        if(key==='pointer')return !event.startsWith('pointer')||!['mouse','touch','pen'].includes(value)||!!caps&&!caps[value as 'mouse'|'touch'|'pen']
        if(key==='button')return !['pointerup','pointerdown',...mouse].includes(event)||!['primary','secondary','auxiliary'].includes(value)
        return !['ctrl','alt','meta','shift','exact'].includes(key)||typeof value!=='boolean'||
          ![...keys,...mouse,...pointer,'wheel'].some(e=>e===event)||caps?.keyboard===false
      })
      if(bad)error('INVALID_EVENT_FILTER','Incompatible event filter','Remove the filter or select a compatible device and event')
    }
    if(action!==undefined&&(!action||!validId(action.target)||!(action.type==='emit'?outputs.includes(action.target):
      (action.type==='toggle'||action.type==='set'&&typeof action.value==='boolean')&&states.includes(action.target))))
      error('INVALID_INTERACTION_TARGET','Action requires a declared output or writable boolean state','Select an available target')
    if(action?.type==='emit'){
      const event=get(d.communication?.events,action.target)
      if(event&&!validatePayload(event,action.payload,sources))error('INVALID_EVENT_PAYLOAD','Check payload keys and source types')
    }
    if(valid)bindings.push(binding)
  }
  return {...result,bindings}
}

type ButtonChild = { component: string; outlet?: boolean; slots?: Record<string, ButtonChild | ButtonChild[]> };
export function buttonNeedsContainer(slots: Record<string, ButtonChild | ButtonChild[]> | undefined): boolean {
  return Object.values(slots ?? {}).flat().some(child => child.outlet ? buttonNeedsContainer(child.slots)
    : !['icon', 'text', 'badge', 'avatar', 'almaBrand', 'image', 'spinner', 'kbd'].includes(child.component));
}

export function checkNativeNesting(nodes:Node[],ctx:Context,fail:Report,parent?:Node){
  for(const node of nodes){
    const container=node.component==='button'&&ctx.catalog.button?.nonInteractiveHost&&buttonNeedsContainer(node.slots)
    if(parent&&!container&&controls.has(node.component))
      fail('INVALID_INTERACTIVE_NESTING',node.path,'Interactive content inside '+parent.path,'Use a non-interactive layout parent')
    const owner=!container&&['button','link','iconButton'].includes(node.component)?node:parent
    for(const slot of Object.values(node.slots))checkNativeNesting(slot,ctx,fail,owner)
  }
}
