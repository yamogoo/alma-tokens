import {describe,it,expect} from 'vitest'
import {buildTheme,normalizeEditorConfig,defaultConfig,newThemeRevision,readRegistry,productRules,emptyProduct} from '../src'
import {resolveProduct} from '@alma-tokens/core-tokens/product'
import {intentDefinitions} from '../src/editor/intentPolicy'
import {selectRecipeStyles} from '../src/editor/recipeStyles'
import {semanticAxes} from '../src/semanticPath'

const old=normalizeEditorConfig(defaultConfig())
const original=JSON.stringify(old)
const theme=newThemeRevision(old)
describe('Outline treatment',()=>{
 it('preserves the legacy inventory and independent sparse state bindings on reload',()=>{
   const registry=readRegistry(old,'oklch',{appearanceIds:['light']})
   expect(Object.keys(registry.componentRecipes!.find(r=>r.id==='Input')!.styles.variants.treatment)).toEqual(['solid','subtle','transparent'])
   expect(JSON.stringify(old)).toBe(original)
   const copy=structuredClone(theme)
   const id='opacity/surface/treatment/outline/state/hover/background'
   copy.opacity.find(row=>row.id===id)!.reference='opacity/24'
   const reloaded=normalizeEditorConfig(JSON.parse(JSON.stringify(copy)))
   expect(reloaded.opacity.filter(row=>row.id===id)).toEqual([{id,reference:'opacity/24'}])
   expect(reloaded.themes.default?.bindings?.filter(row=>row.id.includes('input/treatment/outline/'))).toHaveLength(15)
 },60000)
 for(const enabled of [false,true])it('resolves all intents and states with prominence '+enabled,()=>{
   const config=structuredClone(theme)
   if(enabled)config.themes.revision!.prominence={enabled:true,defaultValue:'low'}
   const registry=readRegistry(config)
   const active=intentDefinitions(config,'controlSurface').filter(r=>r.active).map(r=>r.name)
   const styles=registry.componentRecipes!.find(r=>r.id==='Button')!.styles
   const opacity=new Map(config.opacity.map(row=>[row.id,row.reference]))
   expect(opacity.get('opacity/surface/treatment/outline/state/default/background')).toBe('opacity/0')
   expect(opacity.get('opacity/surface/treatment/outline/state/default/border')).toBe('opacity/100')
   for(const intent of active)for(const prominence of enabled?['low','high']:[''])for(const state of styles.statePriority){
     const {root}=selectRecipeStyles(styles,{intent,treatment:'outline',state,...(prominence?{prominence}:{})})
     for(const key of ['background','strokeColor','color']){
       const path=(root[key] as {token:string}).token
       expect(semanticAxes(path)).toMatchObject({intent,treatment:'outline',state})
       expect(semanticAxes(path).prominence??'').toBe(prominence)
     }
     if(state==='focused')expect(root.outlineColor).toBeDefined()
   }
   const result=buildTheme(config,'dark')
   expect(result.contrast.some(pair=>pair.id.includes('/treatment/outline/')&&pair.id.includes('/border|'))).toBe(true)
   const rules=productRules(config,result.generated,emptyProduct())
   expect(resolveProduct(rules,{viewport:700}).components.Button.facets.treatment).toBe('solid')
   const product=emptyProduct()
   product.defaults.button={treatment:'outline'}
   const outlined=productRules(config,result.generated,product)
   expect(JSON.stringify(outlined.recipes.Button.stateBindings)).toContain('/treatment/outline/')
   for(const viewport of [360,1024]){
     const component=resolveProduct(outlined,{viewport}).components.Button
     expect(component.facets.treatment).toBe('outline')
   }
 },60000)
})

it('binds an outline effect to the active state axis and rejects inactive facets',async()=>{
 const {effectCollection}=await import('../src/editor/metaEffects')
 const config=structuredClone(theme)
 const path='theme/default/archetypes/controlSurface/intent/accent/treatment/outline'
 const values={default:{light:'none',dark:'none'}}
 config.themes.default!.surfaceEffects={[path]:values}
 expect(effectCollection(config).tokens[path+'/state/default/effect']).toEqual(values.default)
 config.themes.default!.surfaceEffects={[path+'/prominence/low']:values}
 expect(()=>effectCollection(config)).toThrow(/effect path/)
})
