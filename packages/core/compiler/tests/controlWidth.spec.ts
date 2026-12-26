import {beforeAll,expect,it} from 'vitest'
import {initialize,newThemeRevision,normalizeEditorConfig,generateThemeContract,generateTokenDocument,readRegistry,registryStylesheet,prepareRegistry,type ThemeBuilderConfig} from '../src'
import {generateComponentContracts,resolveGeometryToken} from '../src/editor/tokenArchitecture'
import {writeGeometryReference} from '../src/editor/geometryAuthoring'
import {generateFoundations,minimumStrokeWidth,validateSemanticDimensions} from '../src/editor/domain'
const root='component/default/archetypes/control/size/'
let config:ThemeBuilderConfig
beforeAll(()=>{
  const old=initialize({}).config
  config=newThemeRevision(old)
  expect(generateThemeContract(old).some(t=>t.id.startsWith(root)&&t.id.endsWith('/borderWidth'))).toBe(false)
},90000)

it('migrates the active scale for each size after Radius, independently of density and overrides',()=>{
  const draft=structuredClone(config)
  const foundations=generateFoundations(draft.foundations)
  expect(minimumStrokeWidth(foundations)).toBe('strokeWidth/1')
  expect(minimumStrokeWidth(foundations.map(t=>t.name==='strokeWidth/1'?{...t,value:0}:t))).toBe('strokeWidth/2')
  delete draft.axes!.density.compact.control.md.borderWidth
  const cfg=normalizeEditorConfig(draft)
  cfg.components.enabled.push(...['button','input'].filter(id=>!cfg.components.enabled.includes(id)))
  const tokens=()=>generateComponentContracts(cfg,generateThemeContract(cfg))
  const rows=tokens()
  for(const size of ['sm','md','lg','xl']){
    const i=rows.findIndex(t=>t.id===root+size+'/radius')
    expect(rows[i+1].id).toBe(root+size+'/borderWidth')
    expect(Object.values(rows[i+1].density!)).toEqual(Array(3).fill('strokeWidth/1'))
  }
  const path=root+'md/borderWidth'
  const md=rows.find(t=>t.id===path)!
  expect(()=>writeGeometryReference(cfg,md,'default','radius/3')).toThrow()
  writeGeometryReference(cfg,md,'default','strokeWidth/4')
  const after=tokens()
  expect(resolveGeometryToken(after,foundations,path,'compact')).toBe(0.5)
  for(const id of ['button/size/md','input/control/size/md'])
    expect(resolveGeometryToken(after,foundations,'component/default/control/'+id+'/borderWidth','default')).toBe(2)
  expect(resolveGeometryToken(after,foundations,root+'lg/borderWidth','default')).toBe(0.5)
  cfg.components.dimensions.control.xl.borderWidth='spacing/1'
  expect(validateSemanticDimensions(cfg,foundations).some(i=>i.path.endsWith('xl/borderWidth'))).toBe(true)
})

it('binds size to inside strokes and border-box fields while preserving the explicit Select profile',()=>{
  const doc=generateTokenDocument(config)
  const styles=(id:string)=>doc.componentRecipes.find(r=>r.id===id)!.styles
  expect(styles('Button').size.xl.root.strokeWidth).toEqual({token:root+'xl/borderWidth'})
  expect(styles('Input').size.md.root).toMatchObject({boxSizing:'border-box',borderWidth:{token:root+'md/borderWidth'}})
  expect(styles('Select').base.trigger.borderWidth).toBe(0)
  const registry=readRegistry(config)
  expect(registry.tokens.find(t=>t.metadata.id===root+'md/borderWidth')?.semanticType).toBe('borderWidth')
  expect(registryStylesheet(registry,{prefix:'alma'},'css')).toContain('--alma-sizing-archetype-control-md-borderwidth: var(--alma-sizing-strokewidth-1)')
  expect(prepareRegistry(registry,{prefix:'alma'}).diagnostics.filter(d=>d.severity==='error')).toEqual([])
},90000)
