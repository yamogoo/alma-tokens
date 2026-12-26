import {expect,it} from 'vitest'
import {initialize,changeCustomRole,channelInventory,changeChannel,readRegistry,registryStylesheet,normalizeEditorConfig,generateTokenDocument} from '../src'
import {newRole} from '../src/editor/themeTokens'
import {registryTypeScript} from '../src/editor/dtcg/typescript'
import {semanticFields,validateThemeParity} from '../src/editor/themeParity'
import {exportAppearances} from '../src/editor/tokenIo'

const core=initialize({revision:45}).config
const role=newRole('tile','Tile')
const child=newRole('tile/header','Header')
core.themes.extended.roles.push(role,child)
const add=changeChannel(core,role.id,{op:'add',type:'border',name:'inner',id:'stroke'})
const path='themes/extends/tile/border-inner'
it('keeps IDs and typed references across nested scopes, reordering and atomic migration',()=>{
 const draft=structuredClone(add)
 draft.themes.extended.roles[1].values.background!.light=path
 draft.axes!.appearance.dark.colorOverrides[path]='accent/400'
 expect(()=>changeChannel(draft,role.id,{op:'remove',key:'border-inner'})).toThrow(/referenced/)
 expect(()=>changeCustomRole(draft,role.id,null)).toThrow(/referenced/)
 const renamed=changeCustomRole(draft,role.id,{path:'other'})
 expect(renamed.themes.extended.roles[1].values.background!.light).toBe('themes/extends/other/border-inner')
 expect(renamed.themes.extended.roles[1].path).toBe('tile/header')
 const next=changeChannel(draft,role.id,{op:'rename',key:'border-inner',name:'outer'})
 const dest=path.replace('inner','outer')
 expect(next.themes.extended.roles[1].values.background!.light).toBe(dest)
 expect(next.axes!.appearance.dark.colorOverrides[dest]).toBe('accent/400')
 expect(channelInventory(next).get(dest)?.id).toBe('stroke')
 expect(channelInventory(draft).get(path)?.id).toBe('stroke')
 const copy=changeChannel(next,role.id,{op:'duplicate',key:'border-outer',name:'divider',id:'divider'})
 const moved=changeChannel(copy,role.id,{op:'move',key:'border-divider',index:0})
 expect(moved.themes.extended.roles[0].channels[0]).toBe('border-divider')
 expect(changeChannel(moved,role.id,{op:'remove',key:'border-divider'}).themes.extended.roles).toEqual(next.themes.extended.roles)
 expect(normalizeEditorConfig(moved).themes.extended.roles).toEqual(moved.themes.extended.roles)
 const {documents}=exportAppearances(next)
 expect(validateThemeParity(new Map([...documents].map(([key,doc])=>[key,semanticFields(doc)])))).toEqual([])
 for(const doc of documents.values())expect(doc.issues.filter(i=>i.severity==='error')).toEqual([])
},90000)
it('rejects invalid keys, duplicate IDs, cyclic and incompatible bindings',()=>{
 for(const name of ['inner','Inner','a.b','root','x--y'])expect(()=>changeChannel(add,role.id,{op:'add',type:'border',id:'other',name})).toThrow()
 expect(()=>changeChannel(add,role.id,{op:'add',type:'foreground',id:'stroke',name:'aux'})).toThrow()
 const next=structuredClone(add)
 next.themes.extended.roles[0].values['border-inner']!.dark=path
 expect(()=>generateTokenDocument(next)).toThrow(/Circular/)
 next.themes.extended.roles[0].values['border-inner']!.dark='themes/extends/tile/effect-shadow'
 expect(()=>channelInventory(next)).toThrow(/incompatible/)
})
it('projects multiple typed channels onto one state model and exports canonical identities',()=>{
 const input=changeChannel(add,role.id,{op:'add',id:'glow',type:'effect',name:'glow'})
 input.themes.extended.roles[0].interactive=true
 const extended=changeChannel(input,role.id,{op:'duplicate',key:'border-inner',name:'outer',id:'second'})
 const reg=readRegistry(extended)
 const leaf='themes/extends/surface/tile/solid/border-outer/hover'
 expect(reg.channels?.[leaf]).toMatchObject({id:'second',type:'border',key:'border-outer'})
 expect(reg.tokens.find(t=>t.metadata.id===leaf)?.extensions?.['org.alma.channel']).toEqual(reg.channels?.[leaf])
 const css=registryStylesheet(reg,{prefix:'alma'},'css')
 expect(css.includes('border-outer-hover')).toBe(true)
 expect(css.includes('effect-glow-hover')).toBe(true)
 expect(registryTypeScript(reg,{prefix:'alma'}).includes('border-outer')).toBe(true)
},90000)
