import { expect, it } from 'vitest'
import {
  defaultConfig, normalizeEditorConfig, generateTokenDocument, themeTypography, effectiveIntents,
  intentDefinitions, patternStep, previewThemeMigration, surfaceAxes, type ThemeRevision,
} from '../src'
import { themeRegistry, emptyScopes } from '../src/editor/themeScopes'
import { generateTypography } from '../src/editor/domain'
import { resolveThemeAxes } from '../src/editor/themeAxes'
import { colorManifest } from '../src/editor/runtimeColors'
import { createColorRuntime, generateColors } from '@alma-tokens/colors'

const historical = normalizeEditorConfig(defaultConfig())
const fresh = () => {
  const config=structuredClone(historical)
  config.schemaVersion=50
  config.themes.revision={version:45,origin:'new'}
  return config
}
it('resolves geometry once for light and dark, with independent inherited font sizes and reset',()=>{
  const config=newThemeRevision(historical),foundation=structuredClone(config.typography)
  const geometry={typography:{base:{fontFamily:'Geist'},roles:{code:{fontFamily:'Geist Mono'}},sizes:{'body-md':{fontSize:22}}}}
  config.themes.default={...config.themes.default,geometry}
  for(const appearance of ['light','dark']){
    const axes=config.axes!
    const effective=resolveThemeAxes(config,{...axes,selection:{...axes.selection,appearance}},[]).typography
    const rows=generateTypography(effective)
    expect(rows.find(row=>row.id==='body-md')).toMatchObject({fontSize:22,fontFamily:'Geist'})
    expect(rows.filter(row=>row.role==='code').every(row=>row.fontFamily==='Geist Mono')).toBe(true)
  }
  const registry=themeRegistry([{domain:'ui',name:'Light',id:'light',values:{}},{domain:'syntax',id:'day',name:'Day',values:{}}],
    {...emptyScopes(),definitions:[
      {domain:'ui',id:'parent',name:'Parent',geometry,values:{}},
      {domain:'ui',id:'child',name:'Child',extends:'parent',geometry:{typography:{roles:{body:{fontFamily:'Override'}}}},values:{}}
    ]},new Set())
  const child=registry.lookup('ui','child')
  const inspect=()=>themeTypography(config.typography,registry.lineage(child))
  expect(inspect().provenance['body-md.fontFamily']).toBe('child.roles')
  delete child.geometry
  expect(inspect().provenance['body-md.fontFamily']).toBe('parent.base')
  expect(config.typography).toEqual(foundation)
  expect(generateTokenDocument(config,false).typography.find(row=>row.id==='body-md')?.fontSize).toBe(22)
  expect(()=>themeTypography(foundation,[{id:'bad',geometry:{typography:{base:{fontWeight:0}}}}])).toThrow()
},30000)

it('restores flags independently, validates defaults and restricts ProductDS without rewriting the local source',()=>{
  const c=fresh()
  const active=()=>intentDefinitions(c,'controlSurface').filter(d=>d.active).map(d=>d.name)
  expect(active()).not.toContain('neutral')
  expect(active().filter(name=>name.endsWith('-inverse'))).toEqual(['action-inverse'])
  expect(intentDefinitions(c,'cardSurface').find(d=>d.name==='neutral')?.active).toBe(true)
  const patch={action:{enabled:false,generateInverse:true}}
  c.themes.revision!.generation={controlSurface:patch}
  expect(active()).not.toContain('action-inverse')
  patch.action.enabled=true
  expect(active()).toContain('action-inverse')
  const available=intentDefinitions(c,'controlSurface')
  const ui={supported:['action','accent'],defaultIntent:'accent'}
  expect(effectiveIntents(available,ui,{supported:['accent']}).values).toEqual(['accent'])
  expect(()=>effectiveIntents(available,ui,{supported:[]})).toThrow(/Empty/)
  expect(()=>effectiveIntents(available,ui,{supported:['action']})).toThrow(/default/)
  expect(()=>effectiveIntents(available,ui,{supported:['danger']})).toThrow(/expand/)
  expect(ui.supported).toEqual(['action','accent'])
})
it('keeps Core pins and blocks explicit medium without selecting a substitute',()=>{
  const {candidate,defaults}=previewThemeMigration(historical)
  expect(defaults).toEqual({button:'high',input:'low'})
  expect(candidate?.themes.revision?.generation?.controlSurface?.neutral.enabled).toBe(true)
  expect(historical.schemaVersion).toBe(49)
  expect(historical.themes.revision).toBeUndefined()
  const authored=structuredClone(historical)
  authored.themes.componentOverrides=[{...authored.themes.aliases[0],id:'theme/default/control/button/intent/action/treatment/solid/prominence/medium/state/default/background'}]
  expect(previewThemeMigration(authored).candidate).toBeUndefined()
  const revision:ThemeRevision={version:45,origin:'new'}
  expect(surfaceAxes('controlSurface',revision)).toEqual(['intent','treatment','state'])
  revision.prominence={enabled:true,defaultValue:'low'}
  expect(surfaceAxes('controlSurface',revision)).toContain('prominence')
  expect(surfaceAxes('cardSurface',revision)).toEqual(['intent','treatment','material','state'])
},30000)
it('traverses registered steps without assuming equal spacing',()=>{
  const steps=[0,15,110,230,500,750,1000]
  expect(patternStep(steps,15,1,'forward')).toBe(110)
  expect(patternStep(steps,15,1,'reverse')).toBe(500)
  expect(patternStep(steps,15,-1,'reverse')).toBe(1000)
  expect(patternStep(steps,15,0,'reverse')).toBe(750)
  expect(patternStep(steps,15,99,'reverse')).toBe(0)
})
it('retains distributions through config serialization and runtime seed changes',()=>{
  const c=fresh()
  c.colors.profile='hct'
  c.colors.distribution={type:'power',exponent:2}
  const config=normalizeEditorConfig(JSON.parse(JSON.stringify(c)))
  expect(config.schemaVersion).toBe(50)
  const manifest=colorManifest(config.colors,'alma')
  const runtime=createColorRuntime({manifest})
  runtime.set('accent','#284761')
  const source=config.colors.sources.find(s=>s.id===manifest.roles.accent.seedId)!
  const tokens=generateColors({...config.colors,sources:[{...source,hex:'#284761'}]})
  expect(runtime.getScale('accent').solid).toEqual(Object.fromEntries(tokens.map(row=>[row.step,row.hex])))
})

import {migrateInternalSlots} from '../src/editor/themeMigration'
import {initialize} from '../src'
it.each(['studio','materialized'])('converts %s internal channel dependencies to existing role and opacity references',fixture=>{
  const config=fixture==='studio'?initialize({}).config:historical
  const original=structuredClone(config)
  const bindings=migrateInternalSlots(config)
  expect(config).toEqual(original)
  expect(bindings.length).toBeGreaterThanOrEqual(60)
  for(const row of bindings){
    expect(row.light).toMatch(/^neutral\//)
    expect(row.dark).toMatch(/^neutral\//)
    expect(row.id).not.toMatch(/intent|prominence/)
  }
},30000)
import { newThemeRevision } from '../src'
it('removes public neutral from new themes, leaving mandatory Input bindings intact',()=>{
  const config=newThemeRevision(historical)
  const document=generateTokenDocument(config,true)
  const paths=document.theme.map(r=>r.id)
  expect(paths.filter(p=>p.includes('/controlSurface/intent/neutral/'))).toHaveLength(0)
  expect(paths.filter(p=>p.includes('/prominence/'))).toHaveLength(0)
  expect(JSON.stringify(document.componentRecipes)).not.toContain('prominence')
  expect(document.issues.filter(i=>i.severity==='error')).toEqual([])
  expect(document.contrast.filter(c=>c.foreground.includes('/control/')&&c.status==='unchecked')).toEqual([])
  expect(document.colorRoles.some(r=>r.name==='neutral/500')).toBe(true)
  expect(paths.some(p=>p.includes('/intent/action-inverse/'))).toBe(true)
},30000)

import {writeAppearanceReference,resetAppearanceReference} from '../src/editor/tokenAuthoringMutations'
import {buildTheme} from '../src/editor/engine/theme'
it('edits a single Panel treatment through the matrix and keeps action ceilings independent',()=>{
 const config=newThemeRevision(initialize({}).config)
 const root='theme/default/archetypes/'
 const panel=root+'panel/treatment/'
 const subtle=panel+'subtle/background'
 const solid=panel+'solid/background'
 const action=root+'controlSurface/intent/action/treatment/solid/state/default/background'
 const row=buildTheme(config,'light').generated.canonicalTheme.find(r=>r.id===subtle)!
 writeAppearanceReference(config,row,'light','accent/100')
 config.themes.revision!.actionBackgroundLimit={dark:'opacity/24'}
 const before=generateTokenDocument(config,false)
 const lookup=(id:string)=>before.theme.find(row=>row.id===id)!
 expect(lookup(subtle).light.colorRef).toBe('accent/100')
 expect(lookup(subtle).dark.colorRef).toBe(root+'page/background')
 expect(lookup(solid).light.colorRef).toBe('neutral/50')
 expect(lookup(action).light.opacityRef).toBe('opacity/48')
 config.axes!.selection.appearance='dark'
 const dark=generateTokenDocument(config,false)
 expect(dark.theme.find(row=>row.id===action)?.dark.opacityRef).toBe('opacity/24')
 resetAppearanceReference(config,subtle,'light')
 delete config.themes.revision!.actionBackgroundLimit
 const after=generateTokenDocument(config,false)
 expect(after.theme.find(row=>row.id===subtle)?.light.colorRef).toBe(root+'page/background')
 expect(after.theme.find(row=>row.id===action)?.dark.opacityRef).toBe('opacity/48')
},30000)

it('preserves contrast adjustments specific to each appearance during Button conversion',()=>{
 const legacy=initialize({}).config
 const next=newThemeRevision(legacy)
 for(const [appearance,role,state] of [
   ['light','warning','hover'],['dark','accent','pressed'],
   ['alma-frost-light','accent','pressed'],['alma-frost-dark','warning','default'],
 ] as const){
   legacy.axes!.selection.appearance=next.axes!.selection.appearance=appearance
   const mode=legacy.axes!.appearance[appearance].colorMode
   const original=generateTokenDocument(legacy,false)
   const converted=generateTokenDocument(next,false)
   const intent='/intent/'+role+'/treatment/solid'
   const channel='/state/'+state+'/foreground'
   const prior='theme/default/models/surface'+intent+'/prominence/high'+channel
   const slot='theme/default/control/button/controlSurface'+intent+channel
   const source=original.theme.find(row=>row.id===prior)
   expect(source).toBeDefined()
   expect(converted.theme.find(row=>row.id===slot)?.[mode]).toEqual(source![mode])
   expect(converted.issues.filter(i=>i.path===slot+'/'+mode)).toEqual([])
 }
},60000)

import {inputIntents} from '../src'
import {selectRecipeStyles} from '../src/editor/recipeStyles'
it('uses internal channels without a public Input intent, preserving legacy presentation, validation and disabled precedence',()=>{
 const old=structuredClone(historical)
 old.components.recipeOverrides={version:1,appearances:{light:{Input:[{when:{intent:'plain'},set:{}}]}}}
 const config=newThemeRevision(old)
 expect(config.components.recipeOverrides?.appearances.light.Input[0].when).toEqual({presentation:'plain'})
 expect(old.components.recipeOverrides.appearances.light.Input[0].when).toEqual({intent:'plain'})
 config.themes.revision!.generation={components:{input:{supported:['accent','danger','warning','neutral']},button:{supported:['accent']}}}
 expect(inputIntents(config).names.sort()).toEqual(['accent','danger','warning'])
 expect(inputIntents(config,{supported:['danger']}).names).toEqual(['danger'])
 expect(()=>inputIntents(config,{supported:['action']})).toThrow(/expand/)
 const doc=generateTokenDocument(config)
 const recipe=doc.componentRecipes.find(r=>r.id==='Input')!
 const field=recipe.styles
 expect(field.defaults.intent).toBeUndefined()
 expect(field.defaults.presentation).toBe('primary')
 expect(Object.keys(field.variants.intent).sort()).toEqual(['accent','danger','warning'])
 expect(doc.theme.some(row=>row.id.includes('control/input/intent/action/'))).toBe(false)
 const background=(selection:Record<string,string>)=>selectRecipeStyles(field,selection).root.background
 for(const state of field.statePriority){
   const fallback=background({state})
   expect(fallback).toEqual({token:'theme/default/control/input/treatment/solid/container/state/'+state+'/background'})
   for(const presentation of ['plain','primary']){
     expect(background({state,presentation})).toEqual(fallback)
     expect(background({state,intent:presentation})).toEqual(fallback)
   }
   const explicit=background({state,intent:'accent'})
   expect(JSON.stringify(explicit)).toContain('/intent/accent/')
   const invalid=background({state,validation:'invalid',intent:'accent'})
   expect(JSON.stringify(invalid)).toContain(state==='disabled'?'/intent/accent/':'/intent/danger/')
 }
 expect(()=>background({intent:'neutral'})).toThrow(/Unavailable/)
 expect(()=>background({intent:'action'})).toThrow(/Unavailable/)
 const restored=previewThemeMigration(old).candidate!
 const migrated=generateTokenDocument(restored).componentRecipes.find(r=>r.id==='Input')!.styles
 expect(selectRecipeStyles(migrated).root.background).toEqual(background({}))
 expect(JSON.stringify(selectRecipeStyles(migrated,{intent:'neutral'}).root.background)).toContain('/intent/neutral/')
 expect(generateTokenDocument(old).componentRecipes.find(r=>r.id==='Input')!.styles.defaults.intent).toBe('primary')
},60000)

it('snapshots reactive palette distributions before creating the editor runtime',()=>{
  const colors=fresh().colors
  colors.distribution=new Proxy({type:'power' as const,exponent:1.6},{})
  colors.sources[0].distribution=new Proxy({type:'linear' as const,reverse:true},{})
  for(const mode of ['light','dark'] as const){
    const manifest=colorManifest(colors,'alma',undefined,mode)
    expect(manifest.seeds[colors.sources[0].id].distribution).toEqual({type:'linear',reverse:true})
    expect(Object.values(manifest.seeds).some(seed=>seed.distribution?.exponent===1.6)).toBe(true)
    const runtime=createColorRuntime({manifest})
    runtime.destroy()
    expect(manifest.seeds[colors.sources[0].id].distribution).not.toBe(colors.sources[0].distribution)
  }
})
