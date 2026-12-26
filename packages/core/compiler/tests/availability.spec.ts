import {expect,it} from 'vitest'
import {availabilityIssues,changeAvailability,componentAvailable,resolveComponent,emptyProduct,definition,pack,unpack,type Context} from '../src'
function fixture(){
 const context:Context={catalog:{},variants:{},dimensions:{}}
 for(const [name,dependencies] of [['button',[]],['datePicker',['button']],['calendarHost',['datePicker']]] as const)
   context.catalog[name]={name,group:'Controls',required:[],axes:{},outlets:{},
    structure:{purpose:name,dependencies:[...dependencies],relations:[],capabilities:[]}}
 const p=emptyProduct()
 p.definitions.formPanel=definition('formPanel','Panel',[{id:'date',name:'Date',component:'calendarHost'}])
 p.definitions.outer=definition('outer','Outer',[{id:'child',name:'Child',component:'formPanel'}])
 return {context,p}
}
it('rejects transitive exclusions without cascading or changing authored data',()=>{
 const {p,context}=fixture()
 const before=pack(p)
 const off=changeAvailability(p,context,'button',false)
 const result=resolveComponent(off,context,'outer')
 expect(result.issues).toContainEqual(expect.objectContaining({code:'COMPONENT_EXCLUDED',
  address:'outer/child/date/datePicker/button',chain:['outer','formPanel','calendarHost','datePicker','button']}))
 expect(componentAvailable(off,'datePicker')).toBe(true)
 expect(result.roots).toEqual(resolveComponent(p,context,'outer').roots)
 expect(pack(p)).toEqual(before)
 expect(changeAvailability(unpack(pack(off)),context,'button',true)).toEqual(p)
 expect(()=>changeAvailability(off,context,'debugComponent',false)).toThrow()
 expect(()=>unpack({...before,excluded:['debugComponent']})).toThrow()
})
it('checks caller slot content without treating slot policies as uses',()=>{
 const {p,context}=fixture()
 const off=changeAvailability(p,context,'button',false)
 expect(availabilityIssues(off,context,'other')).toEqual([])
 expect(availabilityIssues(off,context,'other','item',{slots:{body:[{id:'pick',component:'datePicker'}]}})[0].address).toBe('item/body/pick/button')
})
