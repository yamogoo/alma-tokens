import {it,expect} from 'vitest'
import {definition,emptyProduct,resolveComponent,resolvePublic,pack,unpack,editIdentity,instanceIdentities,identityImpact,
  registeredScreens,componentRegistry,validateAnatomy,type Context} from '../src'

const ctx:Context={catalog:{button:{name:'Button',group:'Actions',axes:{},outlets:{},required:[]}},dimensions:{},variants:{}}
function sample(){
 const p=emptyProduct()
 const d=p.definitions.formPanel=definition('formPanel','Form panel',[
  {id:'name',component:'button',name:'Name',label:'Name'},
  {id:'submit',component:'button',name:'Submit',label:'Submit'}])
 p.definitions.host=definition('host','Host',['a','b'].map(id=>({id,component:d.id,name:id})))
 return {p,d}
}
it('keeps references stable, local and serializable across independent instances',()=>{
 const {p,d}=sample()
 expect(JSON.stringify(pack(p))).not.toContain('identity')
 editIdentity(d,'name',{id:'label'})
 editIdentity(d,'submit',{id:'send',references:{labelledBy:'name'}})
 expect(identityImpact(d,'name')).toContain('submit.labelledBy')
 expect(()=>editIdentity(d,'name',{id:undefined})).toThrow(/Missing/)
 expect(()=>editIdentity(d,'name',{id:'send'})).toThrow(/Duplicate/)
 editIdentity(d,'name',{id:'title'})
 d.name='Renamed'
 const restored=unpack(pack(p))
 expect(restored).toEqual(p)
 const tree=resolveComponent(restored,ctx,'host')
 expect(tree.issues).toEqual([])
 const index=instanceIdentities(tree)
 expect(index.lookup('host','send')).toBeUndefined()
 expect(index.available('host/a','send')).toBe(false)
 expect(index.lookup('host/a','send')?.path).toBe('host/a/submit')
 expect(index.lookup('host/b','send')?.path).toBe('host/b/submit')
 expect(index.target(index.lookup('host/a','send')!,'name')?.identity?.id).toBe('title')
 expect(index.target(index.lookup('host/a','send')!,'../b/name')).toBeUndefined()
 expect(d.facets).toEqual({})
 const addressed=resolvePublic(p,ctx,d.id,{props:{id:'login'}})
 expect(addressed.issues).toEqual([])
 expect(addressed.identity).toEqual({id:'login'})
 expect(addressed.values).not.toHaveProperty('id')
})
it('rejects invalid IDs, invalid cross-scope references and conflicting screen registrations',()=>{
 const {p,d}=sample()
 for(const identity of [{id:'x y'},{id:'__proto__'},{screenId:'app.home'},{references:{controls:'a/name'}}])
   expect(()=>editIdentity(d,'name',identity)).toThrow()
 d.parts[0].component='sheet'
 expect(()=>editIdentity(d,'name',{addressable:true})).toThrow()
 editIdentity(d,'name',{addressable:true,screenId:'app.home'})
 expect(registeredScreens(p).get('app.home')?.nodeId).toBe('name')
 p.definitions.page=definition('page','Page',[{...d.parts[0],component:'page'}])
 expect(()=>registeredScreens(p)).toThrow(/Duplicate/)
})
it('keeps planned coverage out of active catalogs and validates anatomy',()=>{
 const rows=componentRegistry({},{components:{},behavior:{providers:{},consumers:{}},referenceAliases:{}})
 const shape=rows.find(row=>row.id==='shape')!
 expect(shape).toMatchObject({lifecycle:'planned',forward:[43,58,61],platform:[],identity:{id:{required:false}}})
 expect(()=>validateAnatomy({...shape.tree,max:0},new Set())).toThrow(/cardinality/)
 expect(rows.find(r=>r.id==='sheet')?.identity.screenId).toBeDefined()
 expect(shape.identity.screenId).toBeUndefined()
})
