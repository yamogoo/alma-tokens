import {it,expect} from 'vitest'
import {compositionIndex,componentRegistry,definition,emptyProduct,allowsCompositionChoice,type Context,type ComponentManifest} from '../src'
const ctx:Context={catalog:{},dimensions:{},variants:{}}
const manifest:ComponentManifest={components:{},referenceAliases:{},behavior:{providers:{},consumers:{}}}
for(const name of ['Accordion','AccordionItem','Button','Container','Icon']){
 const id=name[0].toLowerCase()+name.slice(1)
 manifest.components[name]={events:[],slots:[],props:{},tokens:[],dependencies:{components:name==='Accordion'?['Icon']:[],packages:[]},
  composition:name==='AccordionItem'?{parent:'Accordion'}:undefined}
 ctx.catalog[id]={name,axes:{},outlets:name==='Container'?{default:['container','button']}: {},group:'test',required:[],
  structure:{purpose:name,dependencies:[],capabilities:[],relations:[]}}
}
const rows=componentRegistry(ctx.catalog,manifest)
it('keeps context-only anatomy separate from dependencies and ends recursive search',()=>{
 const index=compositionIndex(rows)
 expect(index.nodes.get('accordionItem')?.root).toBe(false)
 expect(index.children('accordion').some(r=>r.target==='accordionItem')).toBe(true)
 expect(index.children('accordion').some(r=>r.target==='icon')).toBe(false)
 expect(index.search('accordion item').has('accordion')).toBe(true)
 expect(index.parents('container').length).toBeGreaterThan(0)
 expect(index.search('unmatched').size).toBe(0)
 expect(JSON.parse(JSON.stringify(index.serialize()))).toEqual(index.serialize())
})
it('projects pinned slots, multi-parent ownership, overrides, cardinality and inactive alternatives',()=>{
 const product=emptyProduct()
 const d=definition('form','Form',[{id:'root',name:'Root',component:'container'},{id:'save',name:'Send',component:'button'}])
 d.slots=[{owner:'root',id:'actions',name:'Actions',outlet:'default',min:1,max:1,fallback:['save'],
  accept:[{component:'button',variants:'all',when:{equals:['ready',true]}}]}]
 product.extends={id:'sample',revision:'1',definitions:{form:d},overrides:{},defaults:{}}
 product.definitions.other={...structuredClone(d),id:'other'}
 const index=compositionIndex(rows,product)
 expect(index.search('send').has('form')).toBe(true)
 expect(index.search('send').has('other')).toBe(true)
 const choices=index.parents('button').filter(e=>e.rule)
 expect(choices).toHaveLength(2)
 const choice=choices.find(e=>e.inherited)!
 expect(choice).toMatchObject({min:1,max:1,slot:'actions'})
 expect(allowsCompositionChoice(choice,0,{ready:true},{},ctx)).toBe(true)
 expect(allowsCompositionChoice(choice,1,{ready:true},{},ctx)).toBe(false)
 expect(allowsCompositionChoice(choice,0,{ready:false},{},ctx)).toBe(false)
 product.definitions.form=structuredClone(d)
 product.definitions.form.slots[0].max=2
 expect(compositionIndex(rows,product).parents('button').find(r=>r.max===2)?.inherited).toBe(false)
 product.excluded=['button']
 expect(compositionIndex(rows,product).parents('button')).toEqual([])
})
