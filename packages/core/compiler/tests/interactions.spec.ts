import {expect,it} from 'vitest'
import {definition,emptyProduct,resolveComponent,resolvePublic,pack,unpack,type Context,type EventBinding} from '../src'
const ctx:Context={catalog:{card:{name:'Card',group:'Layout',axes:{},outlets:{default:['checkbox']},required:[]},
 checkbox:{name:'Checkbox',group:'Inputs',axes:{},outlets:{},required:[]}},dimensions:{},variants:{}}
function sample(binding:EventBinding={id:'activate',event:'click',modifiers:['self','prevent'],action:{type:'toggle',target:'expanded'}}){
 const p=emptyProduct()
 const d=p.definitions.example=definition('example','Example',[
  {id:'outer',name:'Card',component:'card',interaction:{pointerPolicy:'none',bindings:[binding]}},
  {id:'value',name:'Checkbox',component:'checkbox',interaction:{pointerPolicy:'auto',bindings:[{id:'isolate',event:'click',modifiers:['stop']}]}}
 ])
 d.slots=[{id:'body',owner:'outer',outlet:'default',min:1,max:1,content:['value'],fallback:[],accept:[{component:'checkbox',variants:'all'}]}]
 d.facets.expanded={name:'expanded',state:true,initial:false,choices:[false,true]}
 return p
}
it('keeps declaration order, target and local pointer inheritance across revisions',()=>{
 const p=unpack(pack(sample()))
 const first=resolveComponent(p,ctx,'example')
 expect(first.issues).toEqual([])
 expect(first.roots[0].interaction?.bindings?.[0].modifiers).toEqual(['self','prevent'])
 const other=resolvePublic(p,ctx,'example',{interactions:{outer:{pointerPolicy:'auto'}}})
 expect(other.roots[0].interaction?.pointerPolicy).toBe('auto')
 expect(other.roots[0].interaction?.bindings).toEqual(first.roots[0].interaction?.bindings)
 expect(p).toEqual(sample())
 expect(()=>unpack(JSON.parse(JSON.stringify(p).replace('"type":"toggle"','"type":"script"')))).toThrow()
})
it('blocks pinned and local lock bypasses',()=>{
 const p=sample()
 p.definitions.example.parts[0].interaction!.locked=true
 const tree=resolveComponent(p,ctx,'example',{interactions:{outer:{bindings:[]}}})
 expect(tree.issues[0].code).toBe('LOCKED_INTERACTION')
 expect(tree.roots[0].interaction?.bindings).toHaveLength(1)
 const child={...sample(),extends:{...p,...p.base}}
 expect(resolveComponent(child,ctx,'example').issues.some(i=>i.code==='LOCKED_INTERACTION')).toBe(true)
})
it('limits channels, filters, modifiers and actions to functional capabilities',()=>{
 const cases:[Partial<EventBinding>,string][]=[
  [{event:'wheel',modifiers:['passive','prevent']},'INCOMPATIBLE_EVENT_MODIFIERS'],
  [{event:'submit'},'UNSUPPORTED_EVENT_CHANNEL'],[{event:'focus',modifiers:['prevent']},'NON_CANCELABLE_EVENT'],
  [{filters:{key:'Enter'}},'INVALID_EVENT_FILTER'],[{action:{type:'toggle',target:'missing'}},'INVALID_INTERACTION_TARGET'],
  [{event:'keydown',filters:{key:'Tab'},modifiers:['prevent']},'ACCESSIBILITY_CONFLICT']
 ]
 for(const [fields,code] of cases){
   const p=sample({id:'event',event:'click',modifiers:[],...fields})
   expect(resolveComponent(p,ctx,'example').issues.map(i=>i.code)).toContain(code)
 }
 const p=sample({id:'press',event:'pointerdown',modifiers:[],filters:{pointer:'pen'}})
 const caps={keyboard:true,mouse:false,touch:false,pen:false,hover:false,assistive:false,dpad:false,rotary:false}
 expect(resolveComponent(p,{...ctx,capabilities:caps},'example').issues.map(i=>i.code)).toEqual(
   expect.arrayContaining(['INVALID_EVENT_FILTER','UNSUPPORTED_EVENT_CHANNEL','UNSUPPORTED_POINTER_POLICY']))
})
it('flags invalid native nesting',()=>{
 const p=sample()
 p.definitions.example.parts[0].component='button'
 const catalog={...ctx.catalog,button:{...ctx.catalog.card,name:'Button'}}
 expect(resolveComponent(p,{...ctx,catalog},'example').issues.map(i=>i.code)).toContain('INVALID_INTERACTIVE_NESTING')
 const safe={...ctx,catalog:{...catalog,button:{...catalog.button,nonInteractiveHost:true}}}
 expect(resolveComponent(p,safe,'example').issues.some(i=>i.code==='INVALID_INTERACTIVE_NESTING')).toBe(false)
})
