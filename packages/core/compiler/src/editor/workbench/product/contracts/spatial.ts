import {responsive,type LayoutEnvironment,type ResponsiveLayout} from '@alma-tokens/tokens/layout'
import {copy,definition,get,validId,type Definition,type Part,type Context,type Values,type Slot} from './model'

export const spatialTypes=['flow','grid','split','dock','overlay'] as const
export const spatialPatterns={
 'layout.expand':'disclosure-expand','layout.collapse':'disclosure-collapse',
 'layout.attach':'layout-resize','layout.detach':'layout-resize','layout.reflow':'layout-resize','layout.resize':'layout-resize','layout.relocate':'layout-resize',
 'overlay.reveal':'sheet-enter','overlay.dismiss':'sheet-exit','overlay.slideIn':'sheet-enter','overlay.slideOut':'sheet-exit',
 'overlay.scaleIn':'floating-enter','overlay.scaleOut':'floating-exit',
 'content.fadeIn':'content-change','content.fadeOut':'content-change','content.crossfade':'content-change','content.replace':'content-change'
} as const
export const spatialPresets={
 Regular:'flow',IDE:'dock',Editor:'split',Dashboard:'grid',Navigation:'dock',Document:'flow',
 MasterDetail:'split',SplitView:'split',Media:'grid',TVMenu:'grid',HMI:'grid',Custom:'flow'
} as const
export const functionalLayouts={
 Bar:'Regular',Panel:'Regular',View:'Regular',Sidebar:'Navigation',Toolbar:'Regular',Inspector:'Editor',
 Statusbar:'Regular',SplitView:'SplitView',Drawer:'Navigation',Dock:'IDE',TabbedView:'Document'
} as const
type Pattern=keyof typeof spatialPatterns
export type Expansion='expanded'|'collapsed'
type Participation='overlay'|'container'
export type Region={
 expansion?:string;interaction?:string
 required?:boolean;locked?:boolean;resizable?:boolean;scrollable?:boolean
 collapsed?:string;expanded?:string;min?:string;max?:string;fraction?:number
 placement?:'inline-start'|'inline-end'|'block-start'|'block-end'|'center'
 priority?:number;exclusive?:string;depends?:string;sync?:string
}
type SpatialPatch={
 type?:typeof spatialTypes[number];direction?:'inline'|'block'
 defaultExpansion?:Expansion;interaction?:Participation;reserveSpace?:'none'|'collapsed'
}
export interface SpatialLayout extends SpatialPatch{
 columns?:number
 media?:SpatialPatch
 recipe:keyof typeof spatialPresets
 regions:Record<string,Region>
 responsive?:ResponsiveLayout<SpatialPatch>
 overlay?:{modal?:boolean;escape?:boolean;outside?:boolean;backdrop?:'none'|'dimmed'|'blur';anchor?:'parent'|'viewport';scrollLock?:boolean}
 transition?:{
  expand?:Pattern;collapse?:Pattern;update?:Pattern;relocate?:Pattern
  duration?:string;easing?:string;delay?:string
  interruption?:'retarget'|'finish'|'cancel'|'reverse'
  group?:'parallel'|'sequence'|'stagger'|'out-in'|'in-out'|'synchronized'
 }
}
export const spatialSizes=['sizing/size/8','sizing/size/9','sizing/size/wide','sizing/auth/width']
export const spatialDurations=['motion/duration/d0','motion/duration/d120','motion/duration/d160','motion/duration/d240','motion/duration/d320']
export const spatialCurves=['motion/easing/standard','motion/easing/enter','motion/easing/exit','motion/easing/linear','motion/easing/symmetric']
export function spatialIssues(d:Definition,part:Part,ctx:Context){
 const layout=part.spatial
 const issues:string[]=[]
 if(!layout)return issues
 const children=d.slots.filter(s=>s.owner===part.id&&s.outlet==='default').flatMap(s=>[...s.fallback,...s.content??[]])
 if(!['layout','inline','container','stack'].includes(part.component)||!children.length||!get(spatialPresets,layout.recipe))
  issues.push('Use a registered layout recipe on a host with default content')
 const t=layout.transition
 for(const patch of [layout,...Object.values(layout.responsive?.platforms??{}),layout.responsive?.compact]){
  if(!patch)continue
  if(patch.type&&!spatialTypes.includes(patch.type)||patch.direction&&!['inline','block'].includes(patch.direction)||
   patch.defaultExpansion&&!['expanded','collapsed'].includes(patch.defaultExpansion)||patch.interaction&&!['container','overlay'].includes(patch.interaction)||
   patch.reserveSpace&&!['collapsed','none'].includes(patch.reserveSpace))issues.push('Invalid spatial axes')
 }
 if(t){
  if([t.expand,t.collapse,t.relocate,t.update].some(pattern=>pattern!==undefined&&!get(spatialPatterns,pattern)))issues.push('Missing motion pattern')
  if(t.duration&&!spatialDurations.includes(t.duration)||t.delay&&!spatialDurations.includes(t.delay)||t.easing&&!spatialCurves.includes(t.easing))issues.push('Unknown motion token')
  if(t.interruption&&!['retarget','reverse','cancel','finish'].includes(t.interruption)||t.group&&!['parallel','sequence','stagger','out-in','in-out','synchronized'].includes(t.group))issues.push('Invalid motion policy')
 }
 if(layout.overlay?.modal&&layout.overlay.escape===false&&!layout.overlay.outside)issues.push('Modal overlay requires dismissal')
 if(!layout.regions||typeof layout.regions!=='object')return [...issues,'Missing spatial regions']
 const seen=new Set<string>()
 function visit(id:string,chain:string[]){
  if(seen.has(id))return
  if(chain.includes(id)){issues.push('Cyclic spatial dependency '+id);return}
  const r=get(layout!.regions,id)
  if(!r||!children.includes(id)){issues.push('Missing spatial child '+id);return}
  for(const ref of [r.depends,r.sync])if(ref)visit(ref,[...chain,id])
  seen.add(id)
 }
 for(const [id,r] of Object.entries(layout.regions)){
  visit(id,[])
  if(!r)continue
  if(r.required&&d.parts.find(p=>p.id===id)?.when)issues.push('Required region must remain present')
  for(const [key,choices,state] of [[r.expansion,['collapsed','expanded'],true],[r.interaction,['container','overlay'],false]] as const){
   if(key===undefined)continue
   const f=get(d.facets,key)
   if(!f||!!f.state!==state||f.choices.length!==2||choices.some(v=>!f.choices.includes(v)))issues.push('Invalid spatial channel '+key)
  }
  if(r.resizable&&ctx.capabilities&&!['keyboard','mouse','touch','pen'].some(k=>get<boolean>(ctx.capabilities,k)))issues.push('Resize input unavailable')
  if(r.fraction!==undefined&&(!Number.isFinite(r.fraction)||r.fraction<=0))issues.push('Invalid track fraction')
  for(const name of [r.min,r.max,r.expanded,r.collapsed])if(name!==undefined&&!spatialSizes.includes(name)&&(!/^sizing\/[\w/-]+$/.test(name)||get(ctx.dimensions,name)===undefined))issues.push('Missing geometry token '+name)
  for(const [a,b] of [[r.min,r.max],[r.collapsed,r.expanded]]){
   if(a&&b&&(get(ctx.dimensions,a)??spatialSizes.indexOf(a))>(get(ctx.dimensions,b)??spatialSizes.indexOf(b)))issues.push('Inverted region limits')
  }
 }
 return issues
}
export function isExpansion(d:Definition,key:string){
 return d.parts.some(p=>Object.values(p.spatial?.regions??{}).some(r=>r?.expansion===key))
}
export function spatialPlan(layout:SpatialLayout,values:Values,env:LayoutEnvironment,threshold:(key:string)=>number,
 sizes:Record<string,number>={},preferred:Values={},override:SpatialPatch={}){
 const patch={...responsive(layout.responsive??{},env,threshold),...layout.media,...override}
 const config={type:spatialPresets[layout.recipe],direction:'inline',...layout,...patch}
 const regions:Record<string,Region&{effective:Expansion;mode:Participation;preferred:Expansion;reserved:boolean}>={}
 const active=new Set<string>()
 function resolve(id:string):typeof regions[string]{
  if(get(regions,id))return regions[id]
  const r=get(layout.regions,id)
  if(!r||active.has(id))throw Error('Invalid spatial dependency '+id)
  active.add(id)
  const value=r.expansion&&get(values,r.expansion)
  const request=!r.locked&&r.expansion?get(preferred,r.expansion):undefined
  const state=request??patch.defaultExpansion??value??layout.defaultExpansion
  const initial=r.expansion&&state==='collapsed'?'collapsed':'expanded'
  const mode=r.interaction&&(patch.interaction??values[r.interaction]??layout.interaction)==='overlay'?'overlay':'container'
  const effective=r.depends&&resolve(r.depends).effective==='collapsed'?'collapsed':r.sync?resolve(r.sync).effective:initial
  active.delete(id)
  return regions[id]={...r,effective,preferred:initial,mode,reserved:mode==='overlay'&&config.reserveSpace==='collapsed'}
 }
 const order=Object.keys(layout.regions).sort((a,b)=>(layout.regions[a].priority??0)-(layout.regions[b].priority??0)||a.localeCompare(b))
 order.forEach(resolve)
 const winners=new Set<string>()
 for(const id of [...order].reverse()){
  const r=regions[id]
  if(r.exclusive&&r.effective==='expanded'){
   if(winners.has(r.exclusive)&&!r.locked)r.effective='collapsed'
   winners.add(r.exclusive)
  }
 }
 const demand=()=>Object.values(regions).reduce((sum,r)=>sum+(get(sizes,(r.mode==='overlay'?r.reserved?r.collapsed:undefined:r[r.effective]??r.min)??'')??0),0)
 if(env.container!==undefined)for(const id of order){
  if(demand()<=env.container)break
  const r=regions[id]
  if(r.expansion&&!r.locked&&r.mode==='container')r.effective='collapsed'
 }
 for(let i=0;i<order.length;i++){
  let changed=false
  for(const id of order){
   const r=regions[id]
   if(r.effective==='expanded'&&[r.depends,r.sync].some(k=>k&&regions[k].effective==='collapsed')){r.effective='collapsed';changed=true}
  }
  if(!changed)break
 }
 return {config,regions,overflow:env.container!==undefined&&demand()>env.container}
}
export function spatialTransition(layout:SpatialLayout,from:Expansion,to:Expansion,before:Participation,after:Participation){
 const t=layout.transition
 const pattern:Pattern=before!==after?t?.relocate??(after==='overlay'?'layout.detach':'layout.attach'):
  from===to?t?.update??'layout.resize':to==='expanded'?t?.expand??(after==='overlay'?'overlay.reveal':'layout.expand'):
  t?.collapse??(after==='overlay'?'overlay.dismiss':'layout.collapse')
 return {pattern,reference:'motion/pattern/'+spatialPatterns[pattern],interruption:t?.interruption??'retarget',group:t?.group??'synchronized'}
}
// Reusable recipes are ordinary definitions, with real slot and facet ownership.
export function appendSpatial(d:Definition,recipe:keyof typeof spatialPresets,base='space',role:keyof typeof functionalLayouts='Sidebar'){
 if(!validId(base)||!get(spatialPresets,recipe))throw Error('Invalid layout identity or preset')
 const id=(key:string)=>base+'-'+key
 const expansion=id('expansion'),interaction=id('interaction')
 const drawer=role==='Drawer'
 const root:Part={id:base,name:recipe,component:'container',spatial:{recipe,reserveSpace:drawer?'none':'collapsed',
  direction:['Document','Regular'].includes(recipe)&&role!=='Bar'?'block':'inline',
  regions:{[id('side')]:{expansion,interaction,collapsed:'sizing/size/9',expanded:'sizing/size/wide',placement:'inline-start',scrollable:true},
   [id('view')]:{fraction:1,min:'sizing/size/wide',required:true}},
  responsive:{compact:{interaction:'overlay',defaultExpansion:'collapsed',reserveSpace:'none'},breakpoint:'sm',query:'container'},
  overlay:{escape:true,outside:true},transition:{}}}
 const parts=[root,{id:id('side'),name:role,component:'container'},{id:id('view'),name:'Workspace',component:'container'},
  {id:id('query'),name:'Filter',component:'input',label:'Filter'},{id:id('action'),name:'Workspace action',component:'button',label:'Workspace'}]
 const slot=(owner:string,children:Part[]):Slot=>({id:owner+'-content',owner,outlet:'default',min:0,max:children.length,
  content:children.map(c=>c.id),fallback:[],accept:[...new Set(children.map(c=>c.component))].map(component=>({component,variants:'all'}))})
 const slots=[slot(base,parts.slice(1,3)),slot(id('side'),[parts[3]]),slot(id('view'),[parts[4]])]
 if(parts.some(p=>d.parts.some(n=>p.id===n.id))||slots.some(s=>d.slots.some(n=>n.id===s.id))||d.facets[expansion]||d.facets[interaction])throw Error('Duplicate spatial identity')
 d.parts.push(...parts);d.slots.push(...slots)
 d.facets[expansion]={name:expansion,state:true,choices:['collapsed','expanded'],initial:drawer?'collapsed':'expanded'}
 d.facets[interaction]={name:interaction,choices:['container','overlay'],initial:drawer?'overlay':'container'}
 return base
}
export function spatialRecipe(role:keyof typeof functionalLayouts,source?:Definition){
 const d=source?copy(source):definition(role,role)
 if(!source)appendSpatial(d,functionalLayouts[role],'space',role)
 return d
}
