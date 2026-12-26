import {it,expect} from 'vitest'
import {borderPath,borderPattern,buildTheme,defaultConfig,derivedBorders,newThemeRevision,normalizeEditorConfig,prepareRegistry,readRegistry,webFiles} from '../src'
import {borderContracts} from '../src/editor/borderPattern'
import {deriveBorderChannels} from '../src/editor/borderChannels'
import {applyColorChanges,colorManifest} from '../src/editor/runtimeColors'
import {scopeRegistry,uiThemeConfig} from '../src/editor/scopeColors'
import {writeAppearanceReference} from '../src/editor/tokenAuthoringMutations'
import {selectRecipeStyles} from '../src/editor/recipeStyles'
import {CONTROL_SURFACE_ROOT} from '../src/semanticPath'
const legacy=normalizeEditorConfig(defaultConfig())
const modern=newThemeRevision(legacy)
const path=CONTROL_SURFACE_ROOT+'/intent/action/treatment/outline/state/default/border'
const output=buildTheme(modern,'light').generated
const rows=new Map(output.canonicalTheme.map(t=>[t.id,t]))
it('resolves relative to the effective border in both modes without adding an axis',()=>{
  const bases=[...rows.keys()].filter(id=>id.startsWith(CONTROL_SURFACE_ROOT+'/')&&id.endsWith('/border'))
  expect(bases.length).toBeGreaterThan(100)
  for(const id of bases)for(const channel of derivedBorders){
    const child=rows.get(borderPath(id,channel))!
    expect(child.semanticAxes).toEqual(rows.get(id)!.semanticAxes)
    expect(child.borderDerivation?.source).toBe(id)
    for(const mode of ['light','dark'] as const){
      const base=rows.get(id)!
      expect(child[`${mode}OpacityRef`]).toBe(base[`${mode}OpacityRef`])
      if(channel==='medium')expect(child[mode]).toBe(base[mode])
    }
  }
  expect(derivedBorders.map(k=>rows.get(borderPath(path,k))!.light)).toEqual(['action/400','action/500','action/600','action/300'])
  expect(derivedBorders.map(k=>rows.get(borderPath(path,k))!.dark)).toEqual(['action/600','action/500','action/400','action/700'])
})
it('preserves local state changes and the independent separator, and clamps within the source role',()=>{
  const config=structuredClone(modern)
  const hover=path.replace('/default/border','/hover/border')
  writeAppearanceReference(config,rows.get(hover)!,'light','danger/600')
  config.themes.revision!.borderPattern={high:100}
  const next=new Map(buildTheme(config,'light').generated.canonicalTheme.map(t=>[t.id,t]))
  expect(next.get(hover)?.light).toBe('danger/600')
  expect(next.get(hover+'High')?.borderDerivation?.modes.light).toMatchObject({from:'danger/600',status:'boundary'})
  expect(next.get(hover+'High')!.light).toMatch(/^danger\//)
  for(const [id,t] of rows)if(id.includes('/archetypes/separator/')||id===path||id===hover.replace(/border$/,'background'))expect(next.get(id)).toEqual(t)
  expect(next.get(path+'Medium')?.light).toBe(rows.get(path)!.light)
},60000)
it('diagnoses non-tonal bindings, refuses cycles and never makes a transparent stroke visible',()=>{
  const config=structuredClone(modern)
  const graph={colors:[...output.colors,...output.colorRoles],foundations:output.foundations,opacity:config.opacity,
    theme:structuredClone(output.canonicalTheme.filter(t=>!t.borderDerivation))}
  const base=graph.theme.find(t=>t.id===path)!
  base.light='#112233'
  base.lightColorValue={colorRef:base.light,opacityRef:'opacity/0'}
  base.darkColorValue={colorRef:base.dark,opacityRef:'opacity/0'}
  const high=deriveBorderChannels(config,graph).find(t=>t.id===path+'High')!
  expect(high.borderDerivation?.modes.light?.status).toBe('unresolved')
  expect(high.light).toBe(path)
  expect(high.darkOpacityRef).toBe('opacity/0')
  base.lightColorValue.colorRef=path
  expect(()=>deriveBorderChannels(config,graph)).toThrow(/Circular/)
  expect(()=>borderPattern({high:0.5})).toThrow()
  expect(()=>borderContracts({...config.themes.revision!,borderBindings:{input:'separator' as never}})).toThrow()
})
it('tracks runtime role changes through the same palette without touching other roles',()=>{
  const c=structuredClone(modern)
  const manifest=colorManifest(c.colors,'alma')
  c.colors=applyColorChanges(c,manifest,{action:{hex:'#dd6500'}})
  const next=new Map(buildTheme(c,'light').generated.canonicalTheme.map(t=>[t.id,t]))
  expect(next.get(path+'High')!.lightHex).not.toBe(rows.get(path+'High')!.lightHex)
  const other=path.replace('/action/','/danger/')
  expect(next.get(other+'High')!.lightHex).toBe(rows.get(other+'High')!.lightHex)
  expect(next.get(path+'High')!.light).toMatch(/^action\//)
},60000)
it('inherits sparse shifts along the UI lineage and restores them on reset',()=>{
  const c=structuredClone(modern)
  c.themes.revision!.borderPattern={medium:1}
  const child={id:'child',domain:'ui' as const,name:'Child',extends:'parent',values:{},borderPattern:{low:-3}}
  const registry=scopeRegistry(c,[...output.colors,...output.colorRoles],{rootThemes:{},instances:{},definitions:[
    {...child,id:'parent',extends:'dark',borderPattern:{low:-2,high:3}},child
  ]})
  const effective=()=>uiThemeConfig(c,registry,child).draft.themes.revision!.borderPattern
  expect(effective()).toEqual({low:-3,medium:1,high:3})
  expect(child.borderPattern).toEqual({low:-3})
  Reflect.deleteProperty(child.borderPattern,'low')
  expect(effective()?.low).toBe(-2)
})
it('exports typed bindings, provenance, CSS and non-text checks with enabled prominence',()=>{
  const config=structuredClone(modern)
  config.themes.revision!.borderBindings={input:'high',button:'low',separator:'surface'}
  config.themes.revision!.prominence={enabled:true,defaultValue:'low'}
  const registry=readRegistry(config)
  expect(registry.borderContracts?.separator.selected).toBe('surface')
  const id=path.replace('/state','/prominence/high/state')
  const high=registry.tokens.find(t=>t.metadata.id===id+'High')
  expect(high?.extensions?.['org.alma.border']).toMatchObject({light:{source:id}})
  const prepared=prepareRegistry(registry,{prefix:'alma'})
  expect(prepared.diagnostics.filter(d=>d.severity==='error')).toEqual([])
  const files=webFiles(registry,{prefix:'alma'},{semantic:true,foundations:true,themes:true,recipes:true,components:true,overrides:true})
  expect(files['tokens.css']).toContain('--alma-color-controlsurface-action-outline-high-default-border-separator')
  for(const [name,slot,suffix] of [['Button','strokeColor','Low'],['Input','borderColor','High']]){
    const recipe=registry.componentRecipes!.find(t=>t.id===name)!
    const {root}=selectRecipeStyles(recipe.styles,{intent:'action',treatment:'outline',prominence:'high',state:'default'})
    expect((root[slot] as {token:string}).token).toMatch(new RegExp('border'+suffix+'$'))
  }
  const checks=buildTheme(config,'light').contrast
  expect(checks.some(t=>t.foreground===id+'High'&&t.kind==='nonText')).toBe(true)
  expect(checks.some(t=>t.foreground.endsWith('borderSeparator'))).toBe(false)
},90000)
