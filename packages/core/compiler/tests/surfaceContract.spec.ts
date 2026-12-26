import {expect,it,beforeAll} from 'vitest'
import {initialize,newThemeRevision,previewThemeMigration,surfaceContracts,reviewProminence,
  generateTokenDocument,normalizeEditorConfig,readRegistry,webFiles,type ThemeBuilderConfig} from '../src'
import {gradientRoot} from '../src/editor/gradientRegistry'
import {validateSurfacePath} from '../src/editor/surfaceContract'
import {setInteractiveBase} from '../src/editor/interactiveInheritance'

let base:ThemeBuilderConfig
const control='theme/default/archetypes/controlSurface/intent/action/treatment/solid'
const card='theme/default/archetypes/cardSurface/intent/neutral/treatment/outline'
const hover='/state/hover/background'
beforeAll(()=>{base=newThemeRevision(initialize({}).config)},90000)

it('keeps CardSurface materials independent of state channels and optional ControlSurface levels',()=>{
  const cfg=structuredClone(base)
  const contracts=surfaceContracts(cfg)!
  expect(contracts.cardSurface.axes).toEqual(['intent','treatment','material','state'])
  expect(contracts.controlSurface.axes).toEqual(['intent','treatment','state'])
  expect(contracts.cardSurface.materials).toContain('liquidGlass')
  expect(contracts.controlSurface.prominence.values).toEqual([])
  const doc=generateTokenDocument(cfg)
  expect(doc.theme.some(row=>row.id.includes('/prominence/'))).toBe(false)
  expect(doc.theme.find(row=>row.id===card+hover)).toBeDefined()
  for(const id of ['Card','InteractiveCard']){
    const recipe=doc.componentRecipes.find(c=>c.id===id)!
    expect(recipe.appearance).toEqual(['cardSurface'])
    expect(recipe.styles.variants).not.toHaveProperty('prominence')
    expect(recipe.styles.variants.material).toHaveProperty('frostedGlass')
    expect(recipe.styles.compoundVariants.some(v=>v.when.state==='hover')).toBe(id==='InteractiveCard')
  }
  expect(()=>validateSurfacePath(card+'/prominence/high'+hover,cfg.themes.revision!)).toThrow()
  expect(()=>validateSurfacePath(control+'/prominence/medium'+hover,cfg.themes.revision!)).toThrow()
  setInteractiveBase(cfg,control,'light','accent/500')
  const edited=generateTokenDocument(cfg)
  expect(edited.theme.find(t=>t.id===control+'/state/default/background')?.light.colorRef).toBe('accent/500')
},90000)

it('keeps Solid readable across control and card states with independent zero offsets',()=>{
 const config=structuredClone(base)
 const solid=config.themes.statePattern.treatmentPatterns!.solid!
 const foreground=control+'/state/default/foreground'
 const ratio=(mode:'light'|'dark')=>{
  const doc=generateTokenDocument(config)
  const pairs=doc.contrast.filter(pair=>pair.background.includes('/treatment/solid/'))
  expect(pairs.filter(pair=>pair.status==='fail')).toEqual([])
  expect(pairs.some(pair=>pair.foreground.includes('/cardSurface/')&&pair.status==='pass')).toBe(true)
  return pairs.find(pair=>pair.foreground===foreground&&pair.mode===mode)!.ratio!
 }
 const before=ratio('light')
 solid.foregroundToneOffset=2
 expect(ratio('light')).toBeGreaterThan(before)
},90000)

it('reviews both directions atomically, retaining authored branches and disallowing Medium',()=>{
  const cfg=structuredClone(base)
  cfg.axes!.appearance.light.backgroundSources={[control+hover]:{type:'gradient',ref:gradientRoot+'meadow'}}
  const source=structuredClone(cfg)
  const on=reviewProminence(cfg,true).candidate!
  expect(cfg).toEqual(source)
  expect(surfaceContracts(on)?.controlSurface.prominence.values).toEqual(['low','high'])
  const high=control+'/prominence/high'+hover
  const low=control+'/prominence/low'+hover
  const active=on.axes!.appearance.light.backgroundSources!
  expect(active[high]).toEqual(active[low])
  active[high].opacityRef='opacity/24'
  expect(reviewProminence(on,false).conflicts).toContain(control+hover)
  const off=reviewProminence(on,false,'low').candidate!
  expect(off.axes!.appearance.light.backgroundSources).toEqual(cfg.axes!.appearance.light.backgroundSources)
  expect(JSON.stringify(off.compatibility?.controlSurfaceTransitions)).toContain(high)
  expect(generateTokenDocument(off).theme.some(t=>t.id.includes('/prominence/'))).toBe(false)
  const old=initialize({}).config
  old.axes!.appearance.light.colorOverrides[control+'/prominence/medium'+hover]='accent/500'
  expect(previewThemeMigration(old).candidate).toBeUndefined()
},90000)

it('validates typed sources, contextual contrast, inheritance, generated CSS and state-specific paint',()=>{
  const cfg=structuredClone(base)
  const paint={type:'gradient' as const,ref:gradientRoot+'meadow',opacityRef:'opacity/24'}
  cfg.axes!.appearance.light.backgroundSources={[control+hover]:paint,[card+hover]:paint}
  const copy=normalizeEditorConfig(cfg)
  expect(copy.themes.gradients).toBeUndefined()
  const doc=generateTokenDocument(copy)
  expect(doc.theme.find(t=>t.id===card+hover)?.backgroundSource).toEqual(paint)
  expect(doc.contrast.some(row=>row.background===control+hover&&row.mode==='light'&&row.status==='unchecked')).toBe(true)
  const inherited=structuredClone(copy)
  inherited.axes!.selection.appearance='alma-frost-light'
  expect(generateTokenDocument(inherited).theme.find(t=>t.id===control+hover)?.backgroundSource?.ref).toBe(paint.ref)
  const registry=readRegistry(copy)
  const css=webFiles(registry,{prefix:'alma'},{components:true,semantic:true,recipes:true,foundations:true,themes:true,overrides:true})
  expect(css['tokens.css']).toContain('--alma-color-cardsurface-neutral-outline-hover-bg-image')
  expect(css['components.css']).toContain('--alma-fill-opacity')
  paint.ref=gradientRoot+'missing'
  expect(()=>generateTokenDocument(cfg)).toThrow(/Missing gradient/)
},90000)
