import {accepts,axesFor,get,mergeLayer,validId,copy,type Axis,type Condition,type Context,type Definition,type Product,type Value,type Values,type Part,type Call} from './model'
import {environmentProvider,environmentDomain} from './environment'
import {groups,operands,test} from './rules'
export const sizingProperties=['width','height','minWidth','maxHeight','maxWidth','minHeight'] as const
export interface ResponsiveRange {
 source?:'window'|'container';axis?:'width'|'height';provider?:string
 above?:string;below?:string
}
export type ResponsiveAssignment=Value|{token:string}
export interface ResponsiveRule extends ResponsiveRange{
 id:string;property:string;value:ResponsiveAssignment;priority?:number;when?:Condition;conditionId?:string
}
export type ResponsiveBinding={extends?:string[];pinned?:boolean;rules:ResponsiveRule[]}
export interface ResponsiveMatrix {
 version:1
 thresholds:Record<string,{name:string;value:number|{token:string}}>
 patterns:Record<string,ResponsiveBinding&{name:string}>
 targets:Record<string,ResponsiveBinding>
 providers?:Record<string,string>
}
export const emptyMatrix=():ResponsiveMatrix=>({version:1,targets:{},thresholds:{},patterns:{}})
export function responsiveTokens(rows:readonly {name:string;value:number}[]){
 return Object.fromEntries(rows.filter(t=>/^(sizing|spacing|breakpoint)\//.test(t.name)&&Number.isFinite(t.value)&&t.value>=0).map(t=>[t.name,t.value]))
}
export const responsiveAddress=(r:ResponsiveRule)=>JSON.stringify([r.property,r.source??'window',r.axis??'width',r.provider??'',r.above??'',r.below??'',r.conditionId??''])
export function responsiveProperties(p:Product,ctx:Context,component:string,d?:Definition,part?:Part){
 const axes:Record<string,Axis>={}
 const domains=axesFor(mergeLayer(p),ctx,component)
 for(const [key,input] of Object.entries(domains)){
  const id=part?.id+'.'+key
  if(!validId(key)||input.recipeLocked||d?.locks[id]||d?.bindings[id]||d?.privateProps?.includes(id)||['state','modelValue','disabled','id','name','href','type'].includes(key)||
   !input.choices.length||input.scalar||input.range||input.choices.some(v=>typeof v==='number'))continue
  axes[key]=input
 }
 if(get(ctx.catalog,component)){
  for(const key of sizingProperties)axes[key]={choices:key==='width'||key==='height'?['self','hug','fill']:['self','none'],dimension:true}
 }
 if(part?.spatial){
  axes.gap={choices:['self'],dimension:true}
  axes.padding={choices:['self'],dimension:true}
  axes.direction={choices:['inline','block']}
  axes.columns={choices:Array.from({length:12},(_,i)=>i+1)}
  axes.layoutType={choices:['flow','grid','split','dock','overlay']}
  axes.interaction={choices:['overlay','container']}
 }
 axes.visible={choices:[true,false]}
 if(part)axes.render={choices:[true,false]}
 return axes
}
export function mediaTarget(p:Product,ctx:Context,path:string){
 const ids=path.split('/'),layer=mergeLayer(p)
 if(ids[0]==='instance'&&ids.length>=3){
  if(!validId(ids[1]))return
  ids.splice(0,2)
 }
 let component=ids.shift()!,owner:Definition|undefined,part:Part|undefined
 const ancestors:string[]=[]
 let current=component
 for(const id of ids){
  const nearest:string[]=[]
  owner=get(layer.definitions,component)
  part=owner?.parts.find(row=>row.id===id)
  if(!part||!owner)return
  const seen=new Set<string>()
  let child=id
  while(!seen.has(child)){
   seen.add(child)
   const slot=owner.slots.find(s=>s.content?.includes(child)||s.fallback.includes(child))
   if(!slot)break
   child=slot.owner
   nearest.push(current+'/'+child)
  }
  ancestors.unshift(...nearest)
  current+='/'+id;component=part.component
 }
 if(!get(ctx.catalog,component)&&!get(layer.definitions,component))return
 return {component,ancestors,owner,part,axes:responsiveProperties(p,ctx,component,owner,part)}
}
export function effectiveMatrix(p:Product){
 const base=p.extends?.matrix,local=p.matrix
 return {version:1 as const,thresholds:{...base?.thresholds,...local?.thresholds},patterns:{...base?.patterns,...local?.patterns},
  providers:{...base?.providers,...local?.providers},targets:{...base?.targets,...local?.targets}}
}
export function patternUsers(matrix:ResponsiveMatrix,id:string){
 const used=new Set([id]),consumers=new Set<string>()
 for(let count=0;count<=Object.keys(matrix.patterns).length;count++){
  const size=used.size
  for(const [name,row] of Object.entries(matrix.patterns))if(row.extends?.some(key=>used.has(key)))used.add(name)
  if(used.size===size)break
 }
 for(const [key,row] of Object.entries(matrix.targets))if(row.extends?.some(key=>used.has(key)))consumers.add(key)
 used.delete(id)
 return {patterns:[...used],targets:[...consumers]}
}
type Row={rule:ResponsiveRule;owner:string;low:number;high:number;level:number;chain:string[]}
export function responsiveRows(p:Product,ctx:Context,path:string){
 const target=mediaTarget(p,ctx,path),matrix=effectiveMatrix(p),issues:string[]=[]
 const rows=new Map<string,Row>(),dependencies=new Set<string>()
 const tokens=ctx.mediaTokens??{}
 const fail=(reason:string)=>issues.push(path+' · '+reason)
 if(!target){fail('Missing responsive target');return {rows:[],issues,dependencies:[]}}
 const {axes,component,ancestors}=target
 function threshold(id:string){
  const step=get(matrix.thresholds,id)
  if(!step)return NaN
  if(typeof step.value==='number')return step.value
  const ref=step.value?.token
  dependencies.add(ref)
  return /^breakpoint\//.test(ref)?get(tokens,ref)??NaN:NaN
 }
 function merge(binding:ResponsiveBinding,owner:string,trail:string[],out:Map<string,Row>){
  if(trail.includes(owner)){fail('Pattern cycle '+[...trail,owner].join(' → '));return}
  if(!binding||!Array.isArray(binding.rules)||binding.extends!==undefined&&!Array.isArray(binding.extends)){fail('Missing or invalid pattern '+owner);return}
  const inherited=new Map<string,Row>()
  for(const id of binding.extends??[]){
   const source=get(matrix.patterns,id)
   if(!source||!validId(id)){fail('Missing pattern '+id);continue}
   const branch=new Map<string,Row>()
   merge(source,'pattern/'+id,[...trail,owner],branch)
   for(const [key,row] of branch){
    const previous=inherited.get(key)
    if(previous&&JSON.stringify(previous.rule.value)!==JSON.stringify(row.rule.value))fail('Conflicting patterns '+previous.owner+' and '+row.owner)
    inherited.set(key,row)
   }
  }
  for(const [id,row] of inherited)out.set(id,row)
  const ids=new Set<string>(),addresses=new Set<string>()
  for(const rule of binding.rules){
   if(!rule||!validId(rule.id)||ids.has(rule.id)||!validId(rule.property)){fail('Invalid or duplicate rule in '+owner);continue}
   ids.add(rule.id)
   const key=responsiveAddress(rule),axis=get(axes,rule.property)
   if(addresses.has(key))fail('Duplicate address '+rule.id)
   addresses.add(key)
   const low=rule.above===undefined?0:threshold(rule.above),high=rule.below===undefined?Infinity:threshold(rule.below)
   if(!(low<high)||low<0||rule.above!==undefined&&low===0||rule.below!==undefined&&!Number.isFinite(high))fail('Invalid interval '+rule.id)
   if(!['window','container'].includes(rule.source??'window')||!['width','height'].includes(rule.axis??'width')||
    rule.priority!==undefined&&!Number.isSafeInteger(rule.priority)||rule.when&&!validId(rule.conditionId??''))fail('Invalid media condition '+rule.id)
   if(rule.provider&&(rule.source!=='container'||!get(matrix.providers,rule.provider)||!ancestors.includes(rule.provider)))fail('Missing ancestor or self measurement '+rule.provider)
   if(rule.when)try{
    for(const [name,args] of operands(rule.when)){
     const provider=environmentProvider(name)
     const facet=get(target?.owner?.facets,name)
     const domain=provider?environmentDomain(provider):facet
     if(!domain||facet?.compute||facet?.target===target?.part?.id+'.'+rule.property||name===rule.property||
      name.startsWith('env.component.')||args.some(v=>!accepts(domain,v)))fail('Invalid conditional input '+name)
    }
   }catch{fail('Invalid condition '+rule.id)}
   if(!axis)fail('Locked or unsupported property '+rule.property+' in '+owner)
   else if(rule.value&&typeof rule.value==='object'){
    const ref=rule.value.token
    dependencies.add(ref)
    const kind=['gap','padding'].includes(rule.property)?/^spacing\//:/^sizing\//
    if(!axis.dimension||!kind.test(ref)||!accepts(axis,get(tokens,ref)))fail('Invalid dimension '+ref)
   }else if(!axis.choices.includes(rule.value as Value))fail('Incompatible '+rule.property+' in '+owner)
   const prev=out.get(key)
   const level=rule.when?3:rule.above===undefined&&rule.below===undefined?0:rule.source==='container'?2:1
   out.set(key,{rule,owner,low,high,level,chain:[owner,...prev?.chain??[]]})
  }
 }
 const group=get(ctx.catalog,component)?.group
 const relative=path.replace(/^instance\/[^/]+\//,'')
 const instance=relative!==path?path:ctx.mediaInstance?'instance/'+ctx.mediaInstance+'/'+path:undefined
 const owners=[...(group?['group/'+group]:[]),component,...target.owner&&target.part?[target.owner.id+'/'+target.part.id]:[],relative,...instance?[instance]:[]]
 let pinned:string[]|undefined
 for(const id of new Set(owners)){
  const parent=get(p.extends?.matrix?.targets,id),local=get(p.matrix?.targets,id)
  if(parent?.pinned)pinned=parent.extends
  if(parent)merge(local?.extends&&!parent.pinned?{...parent,extends:undefined}:parent,'base/'+id,[],rows)
  if(local){
   if(pinned&&local.extends&&JSON.stringify(pinned)!==JSON.stringify(local.extends))fail('Pinned pattern on '+id)
   merge(local,id,[],rows)
   if(local.pinned)pinned=local.extends??parent?.extends
  }
 }
 return {rows:[...rows.values()],issues,dependencies:[...dependencies].sort()}
}
function sameContext(a:Row,b:Row){
 return a.level===b.level&&(a.rule.axis??'width')===(b.rule.axis??'width')&&a.rule.provider===b.rule.provider&&
  (a.rule.source??'window')===(b.rule.source??'window')&&a.rule.conditionId===b.rule.conditionId
}
function narrower(a:Row,b:Row){
 return sameContext(a,b)&&a.low>=b.low&&a.high<=b.high&&(a.low>b.low||a.high<b.high)
}
export function responsiveIssues(p:Product,ctx:Context){
 const matrix=effectiveMatrix(p),issues:string[]=[]
 if([p.matrix,p.extends?.matrix].some(m=>m&&m.version!==1))issues.push('Invalid matrix revision')
 const targets=new Set<string>()
 for(const id of Object.keys(matrix.targets)){
  if(id.startsWith('group/')){
   const members=Object.keys(ctx.catalog).filter(k=>ctx.catalog[k].group===id.slice(6))
   if(!members.length)issues.push('Missing group '+id)
   members.forEach(k=>targets.add(k))
  }else targets.add(id)
 }
 for(const [key,name] of Object.entries(matrix.providers)){
  const target=mediaTarget(p,ctx,key)
  if(!name.trim()||!target||!get(ctx.catalog,target.component)?.passesThemes&&!target.part?.spatial&&!get(ctx.catalog,target.component)?.outlets.default)issues.push('Invalid media provider '+key)
 }
 const names=new Set<string>(),points=new Set<number>()
 for(const [id,s] of Object.entries(matrix.thresholds)){
  const n=typeof s.value==='number'?s.value:get(ctx.mediaTokens,s.value.token)
  if(!validId(id)||!s.name.trim()||names.has(s.name)||n!==undefined&&points.has(n)||typeof s.value!=='number'&&!/^breakpoint\//.test(s.value.token)||n===undefined||!Number.isFinite(n)||n<=0)issues.push('Invalid threshold '+id)
  names.add(s.name)
  if(n!==undefined)points.add(n)
 }
 const seen=new Set<string>()
 function visit(id:string,chain:string[]){
  if(seen.has(id))return
  const row=get(matrix.patterns,id)
  if(!row||!validId(id)||!row.name?.trim()||chain.includes(id)){issues.push('Missing or circular pattern '+[...chain,id].join(' → '));return}
  for(const parent of row.extends??[])visit(parent,[...chain,id])
  seen.add(id)
 }
 Object.keys(matrix.patterns).forEach(id=>visit(id,[]))
 for(const key of targets){
  const {rows,issues:errors}=responsiveRows(p,ctx,key)
  issues.push(...errors)
  if(errors.length)continue
  const target=mediaTarget(p,ctx,key)
  const slot=target?.owner?.slots.find(s=>s.content?.includes(target.part!.id)||s.fallback.includes(target.part!.id))
  if(slot&&target){
   const allowed=slot.accept.filter(policy=>policy.component===target.component).flatMap(policy=>groups(policy,ctx))
   for(const {rule} of rows){
    const prop=rule.property
    if(prop==='render'&&rule.value===false&&slot.min>(slot.content??slot.fallback).length-1)
     issues.push(key+' · required slot '+slot.id+' cannot omit '+target.part!.id)
    if(allowed.length&&!allowed.some(group=>!get(group,prop)||group[prop].includes(rule.value as Value)))
     issues.push(key+' · incompatible slot variant '+slot.id+' / '+rule.id)
   }
  }
  const limits=rows.filter(row=>/^(min|max)(Width|Height)$/.test(row.rule.property))
  for(const row of limits.filter(r=>r.rule.property.startsWith('min'))){
   const axis=row.rule.property.slice(3)
   for(const other of limits.filter(r=>r.rule.property==='max'+axis)){
    const a=row.rule.value,b=other.rule.value
    if(typeof a!=='object'||typeof b!=='object'||get(ctx.mediaTokens,a.token)!<=get(ctx.mediaTokens,b.token)!)continue
    if(sameContext(row,other)&&(row.low>=other.high||other.low>=row.high))continue
    issues.push(key+' · Inverted min'+axis+' / max'+axis+' · '+row.rule.id+' / '+other.rule.id)
   }
  }
  for(const [index,a] of rows.entries())for(const b of rows.slice(index+1)){
   if(a.rule.property!==b.rule.property||a.level!==b.level||narrower(a,b)||narrower(b,a)||
    sameContext(a,b)&&(a.high<=b.low||b.high<=a.low)||(a.rule.priority??0)!==(b.rule.priority??0)||
    JSON.stringify(a.rule.value)===JSON.stringify(b.rule.value))continue
   issues.push(key+' · conflict '+a.rule.id+' / '+b.rule.id+' at '+Math.max(a.low,b.low))
  }
 }
 return issues
}
export function mediaInputs(ctx:Context,call:Call,path:string,ancestors:string[]=[],providers:Record<string,string>={}):Values{
 const runtime=call.runtime
 const root={...runtime?.request,...runtime?.phase==='client'?runtime.measured:{},...call.environment,...runtime?.scenario}
 const nearest=ancestors.find(a=>get(providers,a))
 const dimensions=nearest?get(runtime?.scoped,nearest):undefined
 const values:Values={...root,...dimensions,'env.platform.id':ctx.environment?.platform??'','env.density.id':ctx.density??''}
 if(nearest)for(const axis of ['width','height'])if(get(dimensions,'env.container.'+axis)===undefined)delete values['env.container.'+axis]
 for(const id of ancestors)if(get(providers,id))for(const [key,v] of Object.entries(get(runtime?.scoped,id)??{}))values[id+'/'+key]=v
 return {...values,...runtime?.scenario,'env.platform.id':ctx.environment?.platform??'','env.density.id':ctx.density??''}
}
export function resolveResponsive(p:Product,ctx:Context,path:string,values:Values={},normalized=responsiveRows(p,ctx,path)){
 const issues=[...normalized.issues],unavailable:string[]=[],matches=new Map<string,Row[]>()
 const winners:Record<string,Row>={},props:Values={},style:Record<string,string>={}
 const active:string[]=[]
 for(const row of normalized.rows){
  const {rule,low,high,level}=row
  const name=(rule.provider?rule.provider+'/':'')+(rule.source==='container'?'env.container.':'env.viewport.')+(rule.axis??'width')
  const size=get(values,name)
  if(rule.above!==undefined||rule.below!==undefined){
   if(typeof size!=='number'||!Number.isFinite(size)||size<0){unavailable.push(name);continue}
   if(size<low||size>=high)continue
  }
  if(rule.when){
   try{
    const missing=operands(rule.when).filter(([k])=>get(values,k)===undefined)
    if(missing.length){unavailable.push(...missing.map(([k])=>k));continue}
    if(!test(rule.when,k=>get(values,k)))continue
   }catch{issues.push('Invalid condition '+rule.id);continue}
  }
  active.push(rule.id)
  const list=matches.get(rule.property)??[]
  if(!list.length||level>list[0].level)matches.set(rule.property,[row])
  else if(level===list[0].level)list.push(row)
 }
 for(const [key,list] of matches){
  const top=list.filter(row=>!list.some(peer=>narrower(peer,row)))
  const priority=Math.max(...top.map(row=>row.rule.priority??0))
  const best=top.filter(row=>(row.rule.priority??0)===priority)
  const winner=best[0],value=winner.rule.value
  if(best.some(r=>JSON.stringify(r.rule.value)!==JSON.stringify(value))){issues.push('Conflict '+key+' · '+best.map(r=>r.rule.id).join(', '));continue}
  winners[key]=winner
  if((sizingProperties as readonly string[]).includes(key)||key==='gap'||key==='padding'){
   if(value==='self')continue
   if(typeof value==='object'){
    const px=get(ctx.mediaTokens,value.token)
    if(px!==undefined)style[key]=px+'px'
   }else if(value==='fill')style[key]='100%'
   else if(value==='hug')style[key]='fit-content'
   else if(value==='none')style[key]=key.startsWith('min')?'0px':'none'
  }else if(typeof value!=='object')props[key]=value
 }
 const component=mediaTarget(p,ctx,path)?.component
 if(style.height&&!winners.minHeight&&['button','input','textInput'].includes(component??'')){
  style.minHeight=style.maxHeight&&style.maxHeight!=='none'?'0px':style.height
 }
 const actual:Record<string,number>={}
 for(const axis of ['Width','Height']){
  const prop=axis.toLowerCase(),low=style['min'+axis]?.endsWith('px')?parseFloat(style['min'+axis]):0,high=parseFloat(style['max'+axis]??'Infinity')
  if(low>high)issues.push('Inverted min'+axis+' / max'+axis+' · '+[winners['min'+axis]?.owner,winners['max'+axis]?.owner].join(' / '))
  if(style[prop]?.endsWith('px'))actual[prop]=Math.min(Number.isNaN(high)?Infinity:high,Math.max(low,parseFloat(style[prop])))
 }
 return {issues,unavailable,active,winners,props,style,actual,dependencies:normalized.dependencies}
}
export function detachPattern(p:Product,ctx:Context,path:string){
 const target=get(p.matrix?.targets,path)
 if(!target||target.pinned||get(p.extends?.matrix?.targets,path)?.pinned)throw Error('Pinned or missing reference')
 const {issues,rows}=responsiveRows(p,ctx,path)
 if(issues.length)throw Error(issues.join(', '))
 return {rules:rows.map(({rule},i)=>({...copy(rule),id:'detached-'+i}))}
}
export function responsiveCss(p:Product,ctx:Context,path:string,selector:string){
 const result=responsiveRows(p,ctx,path)
 if(result.issues.length||!/^\.[\w-]+$/.test(selector))return ''
 return result.rows.flatMap(row=>{
  const {rule}=row
  if(row.level===0||row.level===3||rule.provider||typeof rule.value!=='object'||
   ['gap','padding'].includes(rule.property)||result.rows.some(other=>other!==row&&(other.rule.property===rule.property||/height/i.test(rule.property)&&/height/i.test(other.rule.property))))return []
  const dimension=rule.axis??'width'
  const test=[row.low?'('+dimension+' >= '+row.low+'px)':'',Number.isFinite(row.high)?'('+dimension+' < '+row.high+'px)':''].filter(Boolean).join(' and ')
  const style=resolveResponsive(p,ctx,path,{[(rule.source==='container'?'env.container.':'env.viewport.')+dimension]:row.low}, {...result,rows:[row]}).style
  return ['@'+(rule.source==='container'?'container':'media')+' '+test+'{'+selector+'{'+Object.entries(style).map(([k,v])=>k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+':'+v).join(';')+'}}']
 }).join('\n')
}
