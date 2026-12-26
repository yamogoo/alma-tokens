import {expect,it} from 'vitest'
import {distribute,distributedLightness,generateColors,createColorConfig,createColorRuntime,colorEngineVersion} from '../src/index.js'

it('validates normalized boundaries and forward and reverse powers',()=>{
  expect(distribute(.25,{type:'power',exponent:2})).toBe(.0625)
  expect(distribute(.25,{type:'power',exponent:2,reverse:true})).toBe(.4375)
  for (const exponent of [0,.2, .251,4.01,Infinity,NaN]) expect(()=>distribute(.5,{type:'power',exponent})).toThrow()
  for (const min of [-1, .9, 1, NaN]) expect(()=>distribute(.5,{type:'linear',min,max:.9})).toThrow()
  expect(()=>distributedLightness(500,.4,{type:'linear',min:.45})).toThrow(/seed/)
  for (const t of [0,.1,.5,.9,1])
    expect(distribute(t,{type:'power',exponent:1,reverse:true})).toBe(distribute(t,{type:'linear'}))
  const steps=[0,100,250,500,750,900,1000]
  const resolved=steps.map(s=>distributedLightness(s,.5,{type:'linear',min:.1,max:.9}))
  expect(resolved).toEqual([...resolved].sort((a,b)=>b-a))
  expect(resolved[2]).toBeCloseTo(.7)
  expect(resolved[4]).toBeCloseTo(.3)
})

it.each(['hct','oklch'] as const)('shares %s stops across runtime and compilation without changing IDs',profile=>{
  const config=createColorConfig({profile})
  const legacy=generateColors(config)
  const distribution={type:'power' as const, exponent:2}
  const source=config.sources[0]
  const compiled=generateColors({...config,distribution})
  expect(compiled.map(t=>t.id)).toEqual(legacy.map(t=>t.id))
  expect(compiled).not.toEqual(legacy)
  expect(compiled.filter(t=>[0,500,1000].includes(t.step))).toEqual(legacy.filter(t=>[0,500,1000].includes(t.step)))
  const next={...source,distribution:{...distribution,reverse:true}}
  const local=generateColors({...config,distribution,sources:[next]})
  expect(local).not.toEqual(compiled)
  expect(generateColors({...config,distribution})).toEqual(compiled)
  expect(generateColors(config)).toEqual(legacy)
  const runtime=createColorRuntime({manifest:{schemaVersion:1,engineVersion:colorEngineVersion,prefix:'alma',gamut:'srgb',
    seeds:{base:{...next,algorithm:profile}},roles:{accent:{seedId:'base',stops:local.map(t=>({
      step:t.step,hex:t.hex,alphaByte:255,sourceRef:t.name,variable:'--alma-color-a-'+t.step,alphaVariable:'--alma-color-b-'+t.step
    }))}}}})
  runtime.set('accent','#B84252')
  const output=generateColors({...config,sources:[{...next,hex:'#B84252'}]})
  expect(runtime.getScale('accent').solid).toEqual(Object.fromEntries(output.map(t=>[t.step,t.hex])))
  runtime.reset('accent')
  expect(runtime.getScale('accent').solid).toEqual(Object.fromEntries(local.map(t=>[t.step,t.hex])))
})
