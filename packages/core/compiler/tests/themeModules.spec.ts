import {expect,it} from 'vitest'
import {initialize,moduleBranch,moduleOverrides,modulePreview,moduleThemes,normalizeEditorConfig,readRegistry} from '../src'
import {emptyScopes} from '../src/editor/themeScopes'
import {scopeRegistry,syntaxDeclarations,syntaxWarnings} from '../src/editor/scopeColors'
import {generateColorRoles,generateColors} from '../src/editor/domain'
import {newRole} from '../src/editor/themeTokens'

const config=initialize({revision:45}).config
const palette=generateColors(config.colors)
const colors=[...palette,...generateColorRoles(config.colors,palette)]
const keyword='code/syntax/keyword',background='code/surface/background'
function fixture(){
 const draft=structuredClone(config)
 const scopes=emptyScopes()
 ;(draft.themes.default??={}).scopes=scopes
 scopes.definitions.push(
   {id:'paper',domain:'ui',name:'Paper',values:{}},
   {id:'sea',domain:'syntax',name:'Sea',extends:'night',values:{[keyword]:'danger/500'}},
   {id:'wave',domain:'syntax',name:'Wave',extends:'sea',values:{}},
   {id:'sky',domain:'syntax',name:'Sky',extends:'day',values:{[keyword]:'neutral/500'}},
 )
 return {draft,scopes}
}
it('keeps independent previews, resolves root assignments and excludes incompatible definitions',()=>{
 const {draft,scopes}=fixture()
 expect(moduleThemes(emptyScopes(),'code')).toEqual([])
 expect(moduleThemes(scopes,'code').map(d=>d.id)).toEqual(['sea','wave','sky'])
 const reg=scopeRegistry(draft,colors)
 const snapshot=JSON.stringify(draft)
 expect(modulePreview(reg,scopes,'code','light').theme.id).toBe('day')
 expect(modulePreview(reg,scopes,'code','dark').theme.id).toBe('night')
 const preview=modulePreview(reg,scopes,'code','light','wave')
 expect(preview.context.ui.id).toBe('light')
 expect(preview.values[keyword]).toEqual({ref:'danger/500',from:'sea'})
 expect(modulePreview(reg,scopes,'code','dark','sky').values[keyword].from).toBe('sky')
 expect(()=>modulePreview(reg,scopes,'code','dark','paper')).toThrow()
 expect(()=>moduleOverrides(draft,'code','paper')).toThrow()
 expect(JSON.stringify(draft)).toBe(snapshot)
 scopes.rootThemes.syntax='sea'
 expect(modulePreview(scopeRegistry(draft,colors),scopes,'code','light').theme.id).toBe('sea')
})
it('resets a single branch, follows later parent edits and refreshes contrast and runtime declarations',()=>{
 const {draft,scopes}=fixture()
 const wave=moduleOverrides(draft,'code','wave')
 const branch=()=>moduleBranch(scopeRegistry(draft,colors),'code','wave')
 expect(branch().mode).toBe('dark')
 wave.write(keyword,'dark','neutral/500')
 wave.write(background,'dark','neutral/500')
 expect(wave.count()).toBe(2)
 expect(syntaxWarnings(branch().values,new Map(colors.map(c=>[c.name,c.hex])),4.5).some(s=>s.startsWith(keyword))).toBe(true)
 wave.reset(keyword,'dark')
 expect(branch().values[keyword]).toEqual(branch().inherited[keyword])
 expect(wave.count()).toBe(1)
 wave.reset()
 expect(scopes.definitions[2].values).toEqual({})
 expect(scopes.definitions[3].values[keyword]).toBe('neutral/500')
 expect(scopes.definitions[1].values[keyword]).toBe('danger/500')
 moduleOverrides(draft,'code','sea').write(keyword,'dark','success/600')
 expect(Object.values(syntaxDeclarations(branch().values,ref=>ref))).toContain('success/600')
 expect(branch().values[keyword].ref).toBe('success/600')
})
it('serializes only authored root modes, keeping roles, nested definitions and module inclusion',()=>{
 const {draft,scopes}=fixture()
 const root=moduleOverrides(draft,'code')
 const custom=newRole('tile','Tile')
 draft.themes.extended.roles.push(custom)
 root.write(keyword,'light','danger/500')
 root.write(keyword,'dark','success/600')
 root.write(background,'light','neutral/100')
 expect(root.count()).toBe(3)
 root.reset(keyword,'light')
 expect(root.read(keyword,'dark')).toBe('success/600')
 expect(root.count(keyword)).toBe(1)
 const copy=normalizeEditorConfig(JSON.parse(JSON.stringify(draft)))
 expect(copy.themes.modules.code.overrides?.[keyword]).toEqual({dark:'success/600'})
 root.reset(keyword)
 expect(root.count()).toBe(1)
 root.reset()
 expect(draft.themes.modules.code.overrides).toBeUndefined()
 expect(draft.themes.modules.code.enabled).toBe(true)
 expect(draft.themes.extended.roles).toContainEqual(custom)
 expect(scopes.definitions).toHaveLength(4)
 const reg=readRegistry(normalizeEditorConfig(JSON.parse(JSON.stringify(draft))))
 expect(reg.tokens.some(token=>token.metadata.id.endsWith(keyword))).toBe(true)
 expect(reg.diagnostics.filter(i=>i.severity==='error')).toEqual([])
},90000)
