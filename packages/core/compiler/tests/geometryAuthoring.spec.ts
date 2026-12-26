import { expect, it } from 'vitest'
import { defaultConfig, normalizeEditorConfig } from '../src'
import { generateFoundations, generateThemeContract } from '../src/editor/domain'
import { generateComponentContracts, resolveGeometryToken } from '../src/editor/tokenArchitecture'
import { inspectGeometryEdit } from '../src/editor/geometryAuthoring'

function project() {
  const config = normalizeEditorConfig(defaultConfig())
  const contracts = () => generateComponentContracts(config, generateThemeContract(config))
  const foundations = () => generateFoundations(config.foundations)
  const prepare = (path:string,value:string|number) =>
    inspectGeometryEdit(config,contracts(),foundations(),{path,value,density:'default'})
  const resolve = (path:string) => resolveGeometryToken(contracts(),foundations(),path,'default')
  return {config,prepare,resolve}
}
const height = 'component/default/archetypes/control/size/md/height'
it('projects a density change without writing anything until apply',()=>{
  const {config,prepare,resolve} = project()
  const before=structuredClone(config)
  const plan=prepare(height,'sizing/8')
  expect(plan.value).not.toBe(resolve(height))
  expect(config).toEqual(before)
  plan.apply()
  expect(resolve(height)).toBe(plan.value)
  expect(config.axes!.density.compact).toEqual(before.axes!.density.compact)
  expect(config.components.overrides).toEqual(before.components.overrides)
})
it('changes an existing primitive and resolves dependents through the same contract',()=>{
  const {prepare,resolve}=project()
  const original=resolve(height)
  const plan=prepare('sizing/7',original+1)
  expect(resolve(height)).toBe(original)
  plan.apply()
  expect(resolve(height)).toBe(original+1)
})
it('rejects cycles, absent, incompatible and unmanaged sources before mutation',()=>{
  const {config,prepare}=project()
  const before=structuredClone(config)
  for(const value of [height,'spacing/3','sizing/missing','component/default/archetypes/control/size/unknown/height',-1])
    expect(()=>prepare(height,value)).toThrow()
  expect(()=>prepare('component/default/control/button/size/md/height','sizing/7')).toThrow()
  expect(()=>prepare('sizing/7',NaN)).toThrow()
  expect(config).toEqual(before)
})
