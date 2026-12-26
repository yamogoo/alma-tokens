import {expect,it} from 'vitest'
import {initialize,buildTheme,readRegistry,normalizeEditorConfig,registryStylesheet,reviewExtensions,intentDefinitions,buttonIntents,
  productRules,emptyProduct,generateTokenDocument,type IntentExtension} from '../src'
import {exportAppearances} from '../src/editor/tokenIo'
const config=initialize({revision:45}).config
const featured:IntentExtension={operation:'add',id:'intent-featured',name:'featured',base:'neutral',roleRef:'accent'}
const premium:IntentExtension={operation:'add',id:'intent-premium',name:'premium',base:'action'}
const card='cardSurface'
const control='controlSurface'
function project(){
 const copy=structuredClone(config)
 copy.themes.extended.archetypes={cardSurface:[{...featured}],controlSurface:[{...premium}]}
 return copy
}
it('closes Default and rejects unknown, ambiguous and cyclic operations on import and compilation',()=>{
 expect(config.themes.extended.archetypes).toBeUndefined()
 const copy=project()
 for(const entries of [
  [featured,featured],[{...featured,name:'neutral'}],[{...featured,operation:'delete'}],[{...featured,roleRef:null}],
  [{...featured,base:featured.id}],[{...featured,base:'intent-premium'}],[{...featured,roleRef:'missing'}],
  [{...featured,states:['hover']}],[{...featured,bindings:{light:{'outline.bad':'accent'}}}],
  [{operation:'override',id:'absent'}]
 ]){
   copy.themes.extended.archetypes!.cardSurface=entries as IntentExtension[]
   expect(()=>intentDefinitions(copy,card)).toThrow()
 }
 expect(()=>normalizeEditorConfig(copy)).toThrow()
 const invalid=project()
 Object.assign(invalid.themes.default!,{intents:[]})
 expect(()=>generateTokenDocument(invalid)).toThrow(/Closed Default/)
 expect(()=>normalizeEditorConfig(invalid)).toThrow()
})
it('propagates live bindings and stable IDs across modes, recipes, registry, ProductDS and explicit selections',()=>{
 const copy=project()
 const rows=copy.themes.extended.archetypes!.controlSurface!
 rows.push({operation:'override',id:'action',roleRef:'success',bindings:{dark:{'solid.background':'danger'}}})
 expect(intentDefinitions(copy,control).find(d=>d.name==='premium')).toMatchObject({roleRef:'success',chain:['action','intent-premium']})
 const before=JSON.stringify(copy)
 const {documents}=exportAppearances(copy)
 for(const [mode,doc] of documents){
   expect(doc.issues.filter(i=>i.severity==='error')).toEqual([])
   const match=doc.theme.find(t=>t.id.endsWith('/intent/premium/treatment/solid/state/default/background'))!
   expect(JSON.stringify(match[mode==='dark'?'dark':'light'])).toContain(mode==='dark'?'danger/':'success/')
   for(const recipe of doc.componentRecipes!){
     const intents=Object.keys(recipe.styles.variants.intent??{})
     if(['Button','Input','SegmentedControl'].includes(recipe.id))expect(intents).toContain('premium')
     if(['Card','InteractiveCard'].includes(recipe.id))expect(intents).toContain('featured')
   }
 }
 const registry=readRegistry(copy)
 const css=registryStylesheet(registry,{prefix:'alma'},'css')
 expect(css.includes('cardsurface-featured')).toBe(true)
 expect(JSON.stringify(registry.surfaceContracts)).toContain('intent-featured')
 const product=emptyProduct()
 product.defaults.button={intent:'premium'}
 const rules=productRules(copy,buildTheme(copy,'light').generated,product)
 expect(JSON.stringify(rules.recipes.Button)).toContain('premium')
 expect(JSON.stringify(copy)).toBe(before)
 expect(normalizeEditorConfig(copy).themes.extended.archetypes).toEqual(copy.themes.extended.archetypes)
 expect(buttonIntents(copy,{supported:['action'],defaultIntent:'action'}).names).toEqual(['action'])
 rows.pop()
 expect(intentDefinitions(copy,control).find(d=>d.name==='premium')!.roleRef).toBe('action')
},90000)
it('protects dependent references and restores inherited settings without touching the system schema',()=>{
 const copy=project()
 const product=emptyProduct()
 product.defaults.button={intent:'premium'}
 const blocked=reviewExtensions({config:copy,products:[product]},control,[])
 expect(blocked.conflicts.join()).toContain('ProductDS')
 expect(blocked.candidate).toBeUndefined()
 const clear=reviewExtensions({config:copy},card,[])
 expect(clear.conflicts).toEqual([])
 expect(clear.candidate!.themes.extended.archetypes?.cardSurface).toBeUndefined()
 expect(clear.candidate!.themes.default).toEqual(config.themes.default)
 const reset=reviewExtensions({config:copy},control,[premium,{operation:'override',id:'action',roleRef:'action'}])
 expect(reset.candidate!.themes.extended.archetypes!.controlSurface).toEqual([premium])
},90000)
