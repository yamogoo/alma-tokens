import { expect, it } from 'vitest'
import { applyConfiguration, defaultConfig, normalizeEditorConfig, configurationRoles, type ConfigurationPatch } from '../src'
const core=normalizeEditorConfig(defaultConfig())
const [one,two]=core.colors.sources
import { colorPrimitiveName } from '../src/editor/domain'
const first=colorPrimitiveName(one.name),second=colorPrimitiveName(two.name)
const role=[...configurationRoles(core)][0]

it('validates sparse configuration before applying preview changes',()=>{
  const patch:ConfigurationPatch={roles:{[role]:second},typography:{baseSize:18},dark:{roles:{[role]:first}},extends:{roles:{promo:first}}}
  const a=applyConfiguration(core,JSON.parse(JSON.stringify(patch)))
  const b=applyConfiguration(core,{roles:{[role]:first},extends:{roles:{highlight:second}}})
  expect(a.colors.roles?.[role]).toBe(second)
  expect(a.colors.dark?.roles?.[role]).toBe(first)
  expect(b.colors.roles?.promo).toBeUndefined()
  expect(a.colors.roles?.highlight).toBeUndefined()
  expect(core.colors.roles?.promo).toBeUndefined()
  expect(applyConfiguration(core,patch,{typography:{baseSize:20}}).typography.baseSize).toBe(20)
  expect(a.typography.baseSize).toBe(18)
  expect(applyConfiguration(core,{})).toEqual(core)
})
it.each([{seeds:false},{extends:''},{typography:false},{roles:{extra:'missing'}},{roles:{[role]:null}},{roles:{[role]:'missing'}},{extends:{roles:{[role]:first}}},
  {appearance:'unknown'},{radiusBase:-1},{typography:{baseSize:0}},{typography:{scale:'12px'}},{platform:'web'},
  {seeds:{[first]:'#invalid'}},{extends:{tokens:{promo:{path:'unknown'}}}}])('rejects invalid scoped writes %o',value=>{
    expect(()=>applyConfiguration(core,value as unknown as ConfigurationPatch)).toThrow()
})

it('resolves a local extension reference only when its role and step exist',()=>{
  const tokens={promoBackground:{path:'color.role.promo.500'}}
  expect(()=>applyConfiguration(core,{extends:{roles:{promo:first},tokens}})).not.toThrow()
  expect(()=>applyConfiguration(core,{extends:{tokens}})).toThrow()
})
