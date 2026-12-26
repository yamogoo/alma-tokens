import {it,expect} from 'vitest'
import {emptyProduct,appendSpatial,spatialPlan,spatialRecipe,spatialTransition,functionalLayouts,resolveComponent,pack,unpack,type Context} from '../src'
const ctx:Context={catalog:Object.fromEntries(['button','input','container'].map(component=>[component,{name:component,group:'test',
 required:[],axes:{},outlets:{default:['button','container','input']}}])),variants:{},dimensions:{}}
const wide={viewport:1300,container:900,platform:'web' as const}
const sizes={'sizing/size/9':56,'sizing/size/wide':136}
function setup(){
 const p=emptyProduct(),d=p.definitions.Sidebar=spatialRecipe('Sidebar')
 return {p,d,l:d.parts[0].spatial!}
}
it('projects recursive recipes through standard slots and typed state for every spatial role',()=>{
 const {p,d}=setup()
 for(const key of Object.keys(functionalLayouts) as (keyof typeof functionalLayouts)[]){
  p.definitions[key]=spatialRecipe(key)
  expect(resolveComponent(p,ctx,key).issues).toEqual([])
 }
 p.definitions.Sidebar=d
 const nested=appendSpatial(d,'Editor','nested')
 const parent=d.slots.find(s=>s.owner==='space-view')!
 parent.content=[nested]
 parent.accept.push({component:'container',variants:'all'})
 const tree=resolveComponent(unpack(pack(p)),ctx,'Sidebar')
 expect(tree.issues).toEqual([])
 expect(tree.roots[0].slots.default[1].slots.default[0].spatial?.recipe).toBe('Editor')
})
it('keeps preferred and effective expansion independent across layout participation and available width',()=>{
 const {d,p,l}=setup()
 for(const expansion of ['collapsed','expanded'])for(const interaction of ['container','overlay']){
  const tree=resolveComponent(p,ctx,d.id,{state:{'space-expansion':expansion},props:{'space-interaction':interaction}})
  expect(tree.issues).toEqual([])
  const region=spatialPlan(l,tree.values,wide,()=>600,sizes).regions['space-side']
  expect(region).toMatchObject({effective:expansion,mode:interaction,reserved:interaction==='overlay'})
 }
 const state={'space-expansion':'expanded'}
 const mobile=spatialPlan(l,{}, {...wide,container:260},()=>600,sizes,state)
 expect(mobile.regions['space-side']).toMatchObject({effective:'expanded',mode:'overlay',reserved:false})
 const tight=spatialPlan(l,{}, {...wide,container:225},()=>0,sizes,state)
 expect(tight.regions['space-side']).toMatchObject({effective:'collapsed',preferred:'expanded'})
 expect(spatialPlan(l,{},wide,()=>600,sizes,state).regions['space-side'].effective).toBe('expanded')
 expect(l.regions['space-side'].expansion).toBe('space-expansion')
})
it('maps transitions, group policies and pinned changes without storing transient state',()=>{
 const {l,p,d}=setup()
 l.transition={group:'sequence'}
 expect(spatialTransition(l,'expanded','collapsed','container','container')).toMatchObject({pattern:'layout.collapse',group:'sequence',interruption:'retarget'})
 expect(spatialTransition(l,'collapsed','expanded','container','overlay').pattern).toBe('layout.detach')
 const child=emptyProduct()
 child.extends={...p,id:'base',revision:'1'}
 child.base={id:'base',revision:'1'}
 child.definitions.Sidebar=structuredClone(d)
 child.definitions.Sidebar.parts[0].spatial!.direction='block'
 expect(resolveComponent(unpack(pack(child)),ctx,d.id).roots[0].spatial?.direction).toBe('block')
 expect(l.direction).toBe('inline')
})
it('validates impossible constraints, absent patterns and cycles',()=>{
 const {l,p}=setup()
 Object.assign(l.regions['space-side'],{min:'sizing/size/wide',max:'sizing/size/9',depends:'space-view'})
 l.regions['space-view'].sync='space-side'
 l.transition={duration:'unknown'}
 const issues=resolveComponent(p,ctx,'Sidebar').issues.map(i=>i.reason).join()
 expect(issues).toMatch(/Cyclic spatial/)
 expect(issues).toMatch(/Inverted/)
 expect(issues).toMatch(/motion token/)
})
it('handles nested spatial hosts without expanding a cross product',()=>{
 const {p,d}=setup()
 for(let i=0;i<45;i++){
  const host=i?'segment'+(i-1)+'-view':'space-view'
  const outer=d.slots.find(s=>s.owner===host)!
  outer.content!.push(appendSpatial(d,'IDE','segment'+i))
  outer.accept.push({component:'container',variants:'all'})
  outer.max++
 }
 const start=performance.now()
 expect(resolveComponent(p,ctx,'Sidebar').issues).toEqual([])
 console.info({nodes:d.parts.length,ms:performance.now()-start})
})
