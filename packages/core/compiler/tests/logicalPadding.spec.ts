import { expect, it } from 'vitest'
import { defaultConfig, newThemeRevision, normalizeEditorConfig, productRules, emptyProduct, buildTheme } from '../src'
import { logicalPadding, selectRecipeStyles } from '../src/editor/recipeStyles'
import { resolveProduct } from '@alma-tokens/core-tokens/product'
import { configuredRecipe } from '../src/editor/componentRecipes'
import { RECIPES } from '../src/editor/tokenArchitecture'

it('preserves authored sides, expressions, and explicit zeros within each selector',()=>{
  const expression={op:'add' as const,args:[{token:'spacing/2'},1]}
  const rule={padding:0,paddingBlock:expression,paddingInline:{token:'spacing/4'},paddingBlockStart:0,paddingInlineEnd:0}
  const sides=logicalPadding(rule)
  expect(sides).toEqual({paddingInlineStart:{token:'spacing/4'},paddingInlineEnd:0,paddingBlockStart:0,paddingBlockEnd:expression})
  expect(logicalPadding(sides)).toEqual(sides)
  expect(rule.paddingBlock).toBe(expression)
})

it('converts a copy and preserves the historical recipe and the density calibration',()=>{
  const old=normalizeEditorConfig(defaultConfig())
  old.components.recipeOverrides={version:1,appearances:{light:{Input:[{when:{size:'md'},set:{root:{
    paddingBlock:'9px',paddingBlockEnd:'3px',paddingInline:{token:'spacing/6'},
  }}}]}}}
  const next=newThemeRevision(old)
  expect(old.components.recipeOverrides.appearances.light.Input[0].set.root.paddingBlock).toBe('9px')
  const migrated=structuredClone(old.axes!.density)
  for(const density of Object.values(migrated))
    for(const control of Object.values(density.control))control.borderWidth='strokeWidth/1'
  expect(next.axes!.density).toEqual(migrated)
  expect(normalizeEditorConfig(next).components.recipeOverrides).toEqual(next.components.recipeOverrides)
  for(const recipe of RECIPES){
    const styles=configuredRecipe(next,recipe).styles
    expect(JSON.stringify(styles)).not.toMatch(/"padding(?:Inline|Block)?":/)
    if(recipe.id==='Input'){
      expect(selectRecipeStyles(recipe.styles).root).toHaveProperty('paddingBlock')
      expect(selectRecipeStyles(styles).root).toHaveProperty('paddingBlockStart')
    }
  }
  const data=productRules(next,buildTheme(next,'light').generated,emptyProduct())
  const {properties,contentHeight}=resolveProduct(data,{viewport:600},true).components.Input
  expect(properties['root.paddingBlockStart'].value).toBe(9)
  expect(properties['root.paddingBlockEnd'].value).toBe(3)
  expect(properties['root.paddingBlock']).toBeUndefined()
  expect(contentHeight).toBe(properties['input.lineHeight'].value+12+2*properties['root.borderWidth'].value)
},30000)

it('retains the published Select trigger base and projects only the logical sides on upgrade',()=>{
  const old=normalizeEditorConfig(defaultConfig())
  const select=RECIPES.find(row=>row.id==='Select')!
  const current=selectRecipeStyles(configuredRecipe(old,select).styles).trigger
  expect(current).toMatchObject({borderWidth:0,paddingInline:{token:'spacing/6'},borderRadius:{token:'radius/2'},
    background:{token:'theme/default/models/surface/intent/neutral/treatment/solid/prominence/low/state/default/background'}})
  expect(selectRecipeStyles(configuredRecipe(newThemeRevision(old),select).styles).trigger).toEqual(logicalPadding(current))
},30000)

it('preserves CSS shorthands owned by trusted profile declarations',async()=>{
  const {migrateRecipePadding}=await import('../src/editor/recipeStyles')
  const rule={when:{rule:'registered'},set:{root:{padding:{token:'spacing/2'}}}}
  migrateRecipePadding({version:1,appearances:{light:{'vue.Example':[rule]}}})
  expect(rule.set.root).toEqual({padding:{token:'spacing/2'}})
})
