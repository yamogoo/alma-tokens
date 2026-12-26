import {expect,it} from 'vitest'
import {compatibleReference,dtcgMapping,validTokenValue,tokenTypes} from '../src'
const px=(value:number)=>({value,unit:'px'})
it('enforces profile and owner constraints independently from native mappings',()=>{
  for(const descriptor of Object.values(tokenTypes))expect(descriptor.editor).toBeTruthy()
  expect(dtcgMapping('angle')).toBeUndefined()
  expect(dtcgMapping('lineHeight',px(20))).toBe('dimension')
  expect(dtcgMapping('lineHeight',1.2)).toBe('number')
  expect(validTokenValue('fontSize',px(0))).toBe(false)
  expect(validTokenValue('borderRadius',px(-1))).toBe(false)
  expect(validTokenValue('spacing',px(-1),{negativeSpacing:false})).toBe(false)
  expect(validTokenValue('spacing',px(-1),{negativeSpacing:true})).toBe(true)
  expect(validTokenValue('borderWidth',{value:1,unit:'dp'},{units:['dp']})).toBe(true)
  const target={type:'borderWidth',owner:'control',allowedOwners:['base']} as const
  expect(compatibleReference(target,{type:'dimension',owner:'base'})).toBe(true)
  expect(compatibleReference(target,{type:'borderRadius',owner:'base'})).toBe(false)
  expect(compatibleReference(target,{type:'dimension',owner:'other'})).toBe(false)
  expect(compatibleReference(target,{type:'dimension',owner:'base',unit:'dp'},{units:['px']})).toBe(false)
})
it('validates composite fields and requires explicit resource availability',()=>{
  const color={colorSpace:'srgb',components:[1,0,0]}
  expect(validTokenValue('gradient',[{color,position:0},{color,position:1}])).toBe(true)
  expect(validTokenValue('gradient',[{color,position:1.1}])).toBe(false)
  expect(validTokenValue('border',{color,width:px(1),style:'solid'})).toBe(true)
  expect(validTokenValue('transition',{duration:{unit:'ms',value:180},delay:{unit:'ms',value:0},timingFunction:[2,0,1,1]})).toBe(false)
  expect(validTokenValue('assetReference','picture')).toBe(false)
  expect(validTokenValue('assetReference','picture',{platform:'web',resourceAvailable:(id,type,platform)=>id==='picture'&&type==='assetReference'&&platform==='web'})).toBe(true)
})
