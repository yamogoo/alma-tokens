import {it,expect} from 'vitest'
import {emptyProduct,definition,changeInclusion,buildProduct,pack,unpack,validateComposition,type Context} from '../src'

const ctx:Context={catalog:{owner:{name:'Owner',group:'Layout',axes:{},outlets:{default:['button']},required:[]},
 button:{name:'Button',group:'Actions',axes:{},outlets:{},required:[]}},variants:{},dimensions:{}}
function make(){
 const p=emptyProduct()
 const d=p.definitions.card=definition('card','Card',[
  {id:'outer',component:'owner',name:'Owner'},
  {id:'inner',component:'button',name:'Action',label:'Open'},
 ])
 d.slots=[{id:'children',owner:'outer',outlet:'default',min:1,max:1,content:['inner'],fallback:[],accept:[{component:'button',variants:'all'}]}]
 return p
}
it('projects branches without changing IDs, hidden settings or editor instances',()=>{
 const p=make()
 const off=changeInclusion(p,['part/card/inner'],false)
 const parent=changeInclusion(off,['definition/card'],false)
 const build=buildProduct(unpack(pack(parent)))
 expect(build.product.definitions).toEqual({})
 expect(build.entries.find(e=>e.key==='part/card/inner')).toMatchObject({included:false,local:false,excludedBy:'definition/card'})
 expect(changeInclusion(parent,['definition/card'],true)).toEqual(off)
 expect(changeInclusion(off,['part/card/inner'],true)).toEqual(p)
 expect(pack(p)).toEqual(pack(make()))
 expect(buildProduct(off).product.definitions.card.parts).toHaveLength(1)
 expect(validateComposition(buildProduct(off).product,ctx).some(i=>i.code==='count')).toBe(true)
 expect(()=>unpack({...pack(p),buildExcluded:['bad']})).toThrow(/build inclusion/)
})
it('reports references to excluded definitions without enabling them',()=>{
 const p=make()
 p.definitions.page=definition('page','Page',[{id:'card1',name:'Card',component:'card'}])
 const result=buildProduct(changeInclusion(p,['definition/card'],false))
 expect(result.issues).toContainEqual(expect.objectContaining({code:'COMPONENT_EXCLUDED_FROM_BUILD',chain:['page','card']}))
 expect(result.product.definitions.card).toBeUndefined()
 expect(result.product.definitions.page.parts[0].component).toBe('card')
})
