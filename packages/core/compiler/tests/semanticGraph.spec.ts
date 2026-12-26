import { expect, it } from 'vitest'
import { resolveGraph } from '../src/editor/dtcg/graph'
import { EXTENSION } from '../src/editor/dtcg/types'

const dimension=(kind:string,value:unknown)=>({
  $type:'dimension',$value:value,
  $extensions:{[EXTENSION]:{sourcePath:kind+'/md',family:'foundation',layer:'semantic',property:kind}},
})
it('checks semantic compatibility alongside generic alias rules',()=>{
  const radius=dimension('radius',{unit:'px',value:4})
  expect(resolveGraph({radius,other:dimension('radius','{radius}')}).get('other')?.$value).toEqual(radius.$value)
  expect(()=>resolveGraph({radius,other:dimension('stroke','{radius}')})).toThrow()
  expect(()=>resolveGraph({radius:dimension('radius','{absent}')})).toThrow()
  expect(()=>resolveGraph({radius:dimension('radius','{radius}')})).toThrow()
})
