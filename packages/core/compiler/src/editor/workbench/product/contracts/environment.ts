import {semanticAxes} from '../../../../semanticPath'
import {appearancePath} from '../../../tokenArchitecture'
import type {ResolvedAlias} from '../../../domain'
import {parse,over,luminance} from '../../../contrast'
import {uiMode} from '../../../scopeColors'
import {channelType} from '../../../namedChannels'
import type {ThemeContext} from '../../../themeScopes'
import type {ScopeInput} from './scopeContext'
import type {Channel,Provided} from './communication'
import {accepts,get,validId,mergeLayer,type Context,type Instance,type Part,type Product,type Values,type Value,type Domain} from './model'

export type EnvironmentPhase='static'|'server'|'client'
type Kind='text'|'number'|'boolean'|'px'|'opacity'|'color'|'effect'|'material'
type Origin='explicit'|'simulated'|'measured'|'request'|'inferred'|'fallback'|'canonical'
export type EnvironmentProvider={kind:Kind,availability:readonly EnvironmentPhase[],hydration:'stable'|'resolve-after-hydration',options?:Value[]}
export type EnvironmentReference={consumer:string,selector?:'nearest'|'system'|'application'|{ancestor:string},custom?:EnvironmentProvider}
export interface EnvironmentReading {
 key:string;provider:string;origin:Origin;value?:Value;kind:Kind
 status:'resolved'|'fallback'|'unavailable'|'invalid'|'blocked'
 deferred:boolean;strategy:'static'|'runtime'|'css';availability:readonly EnvironmentPhase[]
}
type Snapshot={schemaVersion:1,revision:string,scope:string,values:Record<string,EnvironmentReading>,deferred:string[]}
export type EnvironmentSurface={
 archetype:'ControlSurface'|'CardSurface'|'Panel'
 background?:{kind:'solid'|'gradient'|'material'|'image'|'composite'|'unknown',ref:string,opacity?:number,backdrop?:string}
 foreground?:string;border?:string;effect?:string;material?:string
}
export interface EnvironmentInput {
 phase:EnvironmentPhase
 snapshot?:Snapshot
 scenario?:Values
 request?:Values
 measured?:Values
 scoped?:Record<string,Values>
}
export interface EnvironmentBuild {
 platform?:string;foundation?:string;densityScale?:number
 colors?:Record<string,string>
 recipes?:Record<string,{axes:Record<string,string>,surface:EnvironmentSurface}[]>
 surfaces?:Record<string,EnvironmentSurface>
 tokens?:Record<string,{kind:Kind,value:Value}>
}
const registry:Record<string,EnvironmentProvider>={}
function register(keys:string,kind:Kind,client=false,options?:Value[]){
 for(const key of keys.split(' '))registry['env.'+key]={kind,options,availability:client?['client']:['static','server','client'],hydration:client?'resolve-after-hydration':'stable'}
}
register('platform.id platform.foundation density.id theme.id theme.name theme.accent','text')
register('theme.appearance','text',false,['light','dark'])
register('theme.isNested','boolean')
register('density.scale','number')
register('system.appearance preferences.colorScheme system.theme application.appearance os.appearance','text',true,['light','dark'])
register('os.profile','text',true,['ios','android','hmi','none'])
register('os.keyboard.available os.keyboard.visible os.statusBar.visible','boolean',true)
register('os.keyboard.type','text',true,['text','numeric','decimal','email','tel','url'])
register('os.keyboard.behavior','text',true,['resize','overlay','pan'])
register('os.keyboard.height os.keyboard.insetBottom os.statusBar.height viewport.visualHeight safeArea.top safeArea.bottom','px',true)
register('system.direction','text',true,['ltr','rtl'])
register('system.locale system.inputMode viewport.breakpoint','text',true)
register('system.pixelRatio','number',true)
register('system.keyboardVisible preferences.reducedMotion preferences.highContrast preferences.reducedTransparency','boolean',true)
register('system.safeAreaTop system.safeAreaBottom system.safeAreaLeft system.safeAreaRight','px',true)
for(const owner of ['viewport','container','parent','component']){
 register(owner+'.width '+owner+'.height','px',true)
 register(owner+'.orientation','text',true,['portrait','landscape'])
}
for(const owner of ['surface','parent']){
 for(const key of ['background','foreground','border'])register(owner+'.'+key,'color')
 for(const key of ['intent','treatment','state','archetype'])register(owner+'.'+key,'text')
 register(owner+'.material','material')
 register(owner+'.effect','effect')
 register(owner+'.opacity','opacity')
}
register('surface.appearance','text',false,['dark','light','unknown','mixed'])
register('surface.contrastContext','text',false,['solid','unverified'])
register('surface.isMaterial surface.isGradient surface.isTransparent','boolean')
register('surface.luminance','number')
for(const row of Object.values(registry)){
 Object.freeze(row.availability);if(row.options)Object.freeze(row.options);Object.freeze(row)
}
export const environmentRegistry=Object.freeze(registry)
export function environmentProvider(key:string,custom?:EnvironmentProvider){
 if(!custom)return get(environmentRegistry,key)
 if(!key.startsWith('env.custom.')||!validId(key.slice(11))||!['text','number','boolean','px','opacity','color','effect','material'].includes(custom.kind)||
   !Array.isArray(custom.availability)||!custom.availability.length||custom.availability.some(v=>!['static','server','client'].includes(v))||
   !['stable','resolve-after-hydration'].includes(custom.hydration)||custom.options!==undefined&&(!Array.isArray(custom.options)||!custom.options.length||custom.options.some(v=>!accepts(environmentDomain({...custom,options:undefined}),v))))return
 return custom
}
export function environmentDomain(def:EnvironmentProvider):Domain{
 if(def.options)return {choices:[...def.options]}
 if(def.kind==='boolean')return {choices:[true,false]}
 if(def.kind==='px'||def.kind==='opacity')return {choices:[],range:{min:0,max:def.kind==='opacity'?1:Number.MAX_SAFE_INTEGER,unit:def.kind}}
 return {choices:[],scalar:def.kind==='number'?'number':'text'}
}
// Equal black and white WCAG contrast. This classification never certifies a pair.
export const appearanceThreshold=Math.sqrt(.05*1.05)-.05
export function surfaceEnvironment(surface:EnvironmentSurface,colors:Record<string,string>={}){
 const {background:bg,archetype,material,foreground,border,effect}=surface
 const opacity=bg?.opacity??1
 const ink=bg?.kind==='solid'?parse(get(colors,bg.ref)??''):undefined
 const backdrop=bg?.backdrop?parse(get(colors,bg.backdrop)??''):undefined
 const front=ink&&opacity>=0&&opacity<=1?{...ink,a:ink.a*opacity}:undefined
 const complex=bg?.kind==='material'||!!material&&['frost','liquidGL','liquidGlass','glass'].includes(material)
 const solid=complex?undefined:front?.a===1?front:front&&backdrop?.a===1?over(front,backdrop):undefined
 const light=solid&&luminance(solid)
 return {archetype,background:bg?.ref,material,foreground,border,effect,opacity:bg&&opacity,
  isTransparent:bg&&(front?.a??opacity)<1,isGradient:bg?.kind==='gradient',isMaterial:complex,
  appearance:light===undefined?bg?.kind==='gradient'?'mixed':'unknown':light>=appearanceThreshold?'light':'dark',
  luminance:light,contrastContext:solid?'solid':'unverified'}
}
export type EnvironmentFrame={path:string,component:string,read:(key:string)=>Value|undefined}
// Project channels only when their revision-specific axes match uniquely.
export function environmentBuild(platform:string|undefined,aliases:readonly ResolvedAlias[],mode:'light'|'dark'):EnvironmentBuild{
 const recipes:NonNullable<EnvironmentBuild['recipes']>={},colors:Record<string,string>={},tokens:NonNullable<EnvironmentBuild['tokens']>={}
 const index=new Map<string,EnvironmentSurface>()
 for(const row of aliases){
  const ref=appearancePath(row)
  const match=/^theme\/default\/(?:archetypes\/(controlSurface|cardSurface)|models\/surface)\/.*\/(background|foreground|border)$/.exec(ref)
  if(!match)continue
  const archetype=match[1]==='cardSurface'?'CardSurface':'ControlSurface'
  const id=ref.slice(0,ref.lastIndexOf('/'))
  let surface=index.get(id)
  if(!surface){
   surface={archetype};index.set(id,surface)
   ;(recipes[archetype]??=[]).push({axes:semanticAxes(ref),surface})
  }
  const hex=mode==='dark'?row.darkHex:row.lightHex
  if(hex){colors[ref]=hex;tokens[ref]={kind:'color',value:hex}}
  if(match[2]==='background')surface.background={kind:row.backgroundSource?.type==='gradient'?'gradient':'solid',ref,opacity:mode==='dark'?row.darkAlpha:row.lightAlpha}
  else if(match[2]==='foreground')surface.foreground=ref
  else surface.border=ref
 }
 return {platform,foundation:platform,colors,tokens,recipes}
}
export function environmentOwners(key:string,ref:EnvironmentReference,parents:EnvironmentFrame[],ctx:Context){
 const selector=ref.selector??'nearest'
 const explicit=selector&&typeof selector==='object'?selector.ancestor:undefined
 return parents.filter(frame=>{
  if(explicit&&frame.path!==explicit&&frame.path.split('/').at(-1)!==explicit)return false
  return !key.startsWith('env.surface.')||!!surfaceFor(ctx,frame)
 })
}
function surfaceFor(ctx:Context,frame:EnvironmentFrame):EnvironmentSurface|undefined{
 const source=ctx.environment
 const declared=get(source?.surfaces,frame.path)??get(source?.surfaces,frame.component)
 if(declared)return declared
 const name=get(ctx.catalog,frame.component)?.name
 if(name==='Panel'||name==='ControlSurface'||name==='CardSurface')return {archetype:name}
 if(name==='Button'||name==='IconButton'||name==='Input')return {archetype:'ControlSurface'}
}
export function environmentValue(f:Channel,ctx:Context,path:string,parents:EnvironmentFrame[],provided:Provided,
 themes?:ThemeContext,scopes?:ScopeInput,runtime?:EnvironmentInput,explicit?:Values):EnvironmentReading|undefined{
 const key=f.key!,ref=f.environment!
 const def=environmentProvider(key,ref.custom)
 if(!def)return
 const phase=runtime?.phase??'static'
 const [,owner,property]=key.split('.')
 const build=ctx.environment
 const frame=environmentOwners(key,ref,parents,ctx)[0]
 let provider=path,origin:Origin='canonical',value:Value|undefined
 const scope=ref.selector??'nearest'
 const nearest=!scope||scope==='nearest'
 const custom=owner==='custom'
 const active=def.availability.includes(phase)
 const dynamic=def.hydration==='resolve-after-hydration'
 const local=(id:string)=>get(get(runtime?.scoped,id),key)
 const data=(values?:Values)=>get(values,key)
 if(owner==='platform')value=property==='id'?build?.platform:build?.foundation
 else if(owner==='density')value=property==='id'?ctx.density:build?.densityScale
 else if(owner==='theme'){
  const ui=themes?.ui,theme=ui&&scopes?.registry.lookup('ui',ui.id)
  provider=ui?.source??path
  value=property==='id'?ui?.id??ctx.colorMode:property==='name'?theme?.name:property==='isNested'?!!ui&&ui.source!==scopes?.registry.root.ui.source:
   property==='appearance'?theme&&scopes?uiMode(scopes.registry,theme):ctx.colorMode:theme&&scopes?.registry.values(theme).accent?.ref
 }else if((owner==='parent'||owner==='surface')&&!dynamic){
  if(frame){
   provider=frame.path
   let decl=surfaceFor(ctx,frame)
   if(decl&&!decl.background&&build?.recipes&&(!themes||themes.ui.source===scopes?.registry.root.ui.source)){
    const rows=get(build.recipes,decl.archetype)?.filter(({axes})=>Object.entries(axes).every(([axis,v])=>
     (frame.read(axis)??(axis==='state'?'default':undefined))===v))
    if(rows?.length===1)decl=rows[0].surface
   }
   if(['intent','treatment','state','material'].includes(property))value=frame.read(property)
   if(decl&&value===undefined){
    const material=frame.read('material')
    const surface=surfaceEnvironment({...decl,...typeof material==='string'&&{material}},build?.colors)
    value=get<Value|undefined>(surface,property)
   }
  }
 }else{
  const id=owner==='component'?path:owner==='parent'?frame?.path:undefined
  const inherited=nearest&&custom?provided.get(property):undefined
  const selected=typeof scope==='object'?frame?.path:nearest?parents.find(p=>local(p.path)!==undefined)?.path:undefined
  if(scope!=='system'&&data(runtime?.scenario)!==undefined){value=data(runtime?.scenario);origin='simulated'}
  else if(selected&&local(selected)!==undefined){provider=selected;value=local(selected);origin='explicit'}
  else if(inherited&&active){provider=inherited.chain[0];value=inherited.value;origin='explicit'}
  else if(typeof scope==='object'){provider=scope.ancestor}
  else if(scope!=='system'&&data(explicit)!==undefined){provider='application';value=data(explicit);origin='explicit'}
  else if(scope!=='application'&&phase==='client'&&active){
   provider=id??'system';origin='measured'
   value=id?local(id):data(runtime?.measured)
  }
  if(value===undefined&&scope!=='system'&&typeof scope!=='object'&&phase!=='static'&&(!custom||active)){
   value=data(runtime?.request);origin='request'
  }
 }
 let status:EnvironmentReading['status']='resolved'
 const deferred=dynamic&&phase!=='client'&&origin!=='simulated'&&origin!=='explicit'
 if(value===undefined){
  if(f.initial!=null){value=f.initial;origin='fallback';status='fallback'}
  else status=f.required?'blocked':'unavailable'
 }
 if(value!==undefined&&(!accepts(environmentDomain(def),value)||!accepts(f,value)))status='invalid'
 return {key,kind:def.kind,status,provider,origin,availability:def.availability,deferred,strategy:dynamic?'runtime':'static',...(value!==undefined&&{value})}
}
export function environmentManifest(p:Product){
 const providers=Object.values(mergeLayer(p).definitions).flatMap(d=>Object.entries(d.communication?.fields??{}).flatMap(([id,f])=>{
  if(f.kind!=='environment'||!f.environment||!f.key)return []
  const def=environmentProvider(f.key,f.environment.custom)
  const deferred=def?.hydration==='resolve-after-hydration'
  return [{id,owner:d.id,key:f.key,...def,required:!!f.required,fallback:f.initial,
   ssr:!def?'invalid':def.availability.includes('server')?'supported':f.initial!=null?'fallback':f.required?'requires-provider':'progressive',
   adapter:deferred?'client':undefined}]
 }))
 return providers.length?{schemaVersion:1,revision:p.base.revision,providers}:undefined
}
export function environmentSnapshot(tree:Instance,revision:string):Snapshot{
 const values:Snapshot['values']={},deferred:string[]=[]
 function visit(node:Instance){
  for(const [id,row] of Object.entries(node.environment??{})){
   const name=node.path+'/'+id
   if(row.status==='invalid'||row.status==='blocked')throw Error('Unresolved environment '+name)
   values[name]=row
   if(row.deferred)deferred.push(name)
  }
  Object.values(node.children).forEach(visit)
 }
 visit(tree)
 return {schemaVersion:1,revision,scope:tree.path,values,deferred}
}
export function serializeEnvironment(tree:Instance,revision:string){
 return JSON.stringify(environmentSnapshot(tree,revision)).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
}
export function contextualOperand(row:EnvironmentReading,target:string,build:EnvironmentBuild,limits?:{min:number,max:number}){
 const kind=target==='geometry'?'px':target==='opacity'?'opacity':target==='material'?'material':
  target==='motion.reduced'?'boolean':target==='material.parameter'||target==='density.scale'?'number':channelType(target)==='effect'?'effect':'color'
 if(row.kind!==kind||!['resolved','fallback'].includes(row.status)||row.value===undefined)throw Error('Incompatible environment source '+row.key)
 const value=row.value
 if(typeof value==='number'&&limits&&(value<limits.min||value>limits.max))throw Error('Outside recipe limits')
 if(['color','material','effect'].includes(kind)){
  const token=typeof value==='string'?get(build.tokens,value):undefined
  if(!token||token.kind!==kind)throw Error('Missing typed reference '+value)
  return {ref:value,value:token.value,source:row.key}
 }
 return {value,source:row.key}
}
