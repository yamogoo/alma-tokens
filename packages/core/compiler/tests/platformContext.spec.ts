import {expect,it} from 'vitest'
import {applyConfiguration,buildTheme,compilePlatform,defaultConfig,emptyProduct,newThemeRevision,normalizeEditorConfig,productRules,readRegistry,type PlatformContext} from '../src'
import {resolveProduct} from '@alma-tokens/core-tokens/product'
import {resolveStates} from '../src/editor/projectInteraction'
import {resolvedPlatform} from '../src/editor/platformContext'

const core=newThemeRevision(normalizeEditorConfig(defaultConfig()))
const path='component.default.archetypes.control.size.md.height'
const authored:PlatformContext={name:'hmi',capabilities:{keyboard:true,rotary:true},interaction:{minTargetSize:64},
  geometry:{[path]:{reference:'sizing.7',density:{compact:'sizing.6'}}}}
it('keeps authored data sparse, derives one build and never writes preview data to Core',()=>{
  const snapshot=JSON.stringify(core)
  const preview=applyConfiguration(core,{},{platform:authored})
  const local=applyConfiguration(core,{platform:authored})
  expect(preview).toEqual(local)
  expect(JSON.stringify(core)).toEqual(snapshot)
  const {generated:g}=buildTheme(local,'light')
  const context=resolvedPlatform(local,g.components,g.foundations)!
  expect(context.geometry[path].compact.reference).toBe('sizing.6')
  expect(context.geometry[path].comfortable.reference).toBe('sizing.7')
  expect(context.provenance[path+'.compact']).toBe('product.density')
  expect(context.capabilities).toMatchObject({rotary:true,hover:false,keyboard:true,touch:true})
  expect(resolveStates(local.settings?.interaction,'Button',['default','hover','focused']).shared).toEqual(['default','focused'])
  const rules=productRules(local,g,emptyProduct())
  expect(Object.keys(rules.profiles)).toEqual(['hmi'])
  expect(rules.authoredPlatform).toEqual(authored)
  expect(resolveProduct(rules,{viewport:760}).components.Button.minimum).toBe(64)
  expect(()=>resolveProduct(rules,{viewport:760,profile:'desktop'})).toThrow(/separate build/)
  expect(readRegistry(local,'oklch',{appearanceIds:['light']}).axes.platform.contexts).toEqual(['hmi'])
  expect(compilePlatform(authored,'alma',core).context).toEqual(context)
},60000)
it('rejects unsupported, conflicting, missing, cyclic and mistyped paths without mutating the source',()=>{
  const before=JSON.stringify(authored)
  for(const ref of ['sizing.12345','spacing.2',path]){
    expect(()=>applyConfiguration(core,{platform:{...authored,geometry:{[path]:{reference:ref}}}})).toThrow()
  }
  expect(()=>applyConfiguration(core,{platform:{...authored,capabilities:{hover:true}}})).toThrow(/pointing device/)
  expect(()=>applyConfiguration(core,{platform:{...authored,geometry:{'control.unknown':{reference:'spacing.3'}}}})).toThrow()
  expect(JSON.stringify(authored)).toBe(before)
},30000)
it('retains authored references when changing the selected build profile',()=>{
  const a=compilePlatform(authored,'alma',core)
  const b=compilePlatform({...authored,name:'desktop',capabilities:{touch:true}},'alma',core)
  expect(a.context.geometry[path].default.reference).toBe(b.context.geometry[path].default.reference)
  expect(a.context.geometry[path].default.value).not.toBe(b.context.geometry[path].default.value)
  expect(b.context.capabilities).toMatchObject({keyboard:true,mouse:true,touch:true})
  expect(a.context.profileId).toBe('hmi')
})

it('pins an explicit build context independently of the recipe format',()=>{
  const config=applyConfiguration(normalizeEditorConfig(defaultConfig()),{platform:authored})
  const rules=productRules(config,buildTheme(config,'light').generated,emptyProduct())
  expect(rules.version).toBe(1)
  expect(Object.keys(rules.profiles)).toEqual(['hmi'])
  expect(()=>resolveProduct(rules,{viewport:500,platform:'mobile'})).toThrow(/separate build/)
},60000)
