import {expect,it} from 'vitest'
import {componentContract,categoryFor,matchComponent,validateComponentGraph} from '../src'
import type {CatalogEntry} from '../src/editor/workbench/product/contracts/model'

const button:CatalogEntry={name:'Button',group:'Legacy',axes:{size:{choices:['md']},disabled:{choices:[false,true]}},
  required:[],outlets:{leading:['icon']},structure:{purpose:'Submit a form',capabilities:['activation'],relations:[],dependencies:['icon']}}
it('projects stable headless contracts without deriving behavior from taxonomy',()=>{
 const original=componentContract('button',button)
 expect(JSON.parse(JSON.stringify(original))).toEqual(original)
 expect(original).toMatchObject({id:'button',category:'Actions',extends:[],slots:['leading'],facets:['size'],stateChannels:['disabled']})
 expect(componentContract('button',{...button,group:'Different'})).toEqual(original)
 expect(matchComponent(original,'submit control','activation')).toBe(true)
 expect(matchComponent(original,'submit','value binding')).toBe(false)
 expect(()=>categoryFor('Unknown')).toThrow()
})
it('separates dependency and inheritance edges from possible slot occupants',()=>{
 const leaf={id:'icon',dependencies:[],extends:[]}
 const owner={id:'button',extends:[],dependencies:['icon']}
 validateComponentGraph([owner,{...leaf,extends:['button']}])
 expect(()=>validateComponentGraph([owner,owner])).toThrow(/Duplicate/)
 expect(()=>validateComponentGraph([owner])).toThrow(/Missing/)
 expect(()=>validateComponentGraph([owner,{...leaf,dependencies:['button']}])).toThrow(/Circular dependencies/)
 expect(()=>validateComponentGraph([{...owner,extends:['icon']},{...leaf,extends:['button']}])).toThrow(/Circular extends/)
})
