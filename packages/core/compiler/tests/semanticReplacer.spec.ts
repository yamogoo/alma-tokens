import {beforeAll, expect,it} from 'vitest'
import {initialize,buttonIntents,commitRoleChanges,configurationRoles,defaultConfig,emptyProduct,generateTokenDocument,
  newThemeRevision, normalizeEditorConfig,readRegistry,registryStylesheet,reviewRoleChanges,type RoleChange,type RoleScope} from '../src'
import {productDelivery,productRules} from '../src/editor/workbench/product/contracts/productRules'
import {buildTheme} from '../src/editor/engine/theme'
import {adaptiveSelect} from '@alma-tokens/core-tokens/product'

let scope:RoleScope
const change:RoleChange[]=[
  {id:'danger',rename:'error'},
  {id:'action',remove:true,replacement:'accent',inverseReplacement:'accent:inverse'},
  {id:'warning',remove:true,replacement:'danger'},
  {id:'info',remove:true,replacement:'accent'}
]
beforeAll(()=>{
 const config=newThemeRevision(normalizeEditorConfig(defaultConfig()))
 config.themes.revision!.generation={controlSurface:{accent:{generateInverse:true}}}
 const product=emptyProduct()
 product.responsive=adaptiveSelect()
 product.intents={button:{supported:['accent','warning','danger','info'],defaultIntent:'accent'}}
 scope={config,products:[product]}
},60000)

it('requires separate explicit base and inverse decisions, and protects required roles',()=>{
 const review=(op:RoleChange)=>reviewRoleChanges(scope,[op])
 expect(review({id:'action',remove:true}).conflicts.join()).toMatch(/replacement/)
 expect(review({id:'action',remove:true,replacement:'accent'}).conflicts.join()).toMatch(/inverse/)
 expect(review({id:'neutral',remove:true,replacement:'accent'}).conflicts.join()).toMatch(/Required/)
 expect(review({id:'danger',rename:'success'}).conflicts.join()).toMatch(/Duplicate/)
 expect(review({id:'danger',rename:'none'}).candidate).toBeUndefined()
 expect(review({id:'action',remove:true,replacement:'action'}).candidate).toBeUndefined()
})

it('migrates only a reviewed revision and validates a portable control, input and card export',()=>{
 const original=structuredClone(scope)
 const plan=reviewRoleChanges(scope,change)
 expect(scope).toEqual(original)
 expect(plan.conflicts).toEqual([])
 const stale=structuredClone(scope)
 stale.config.colors.sources[0].hex='#000000'
 expect(()=>commitRoleChanges(stale,plan)).toThrow(/Revision/)
 const {next,undo}=commitRoleChanges(scope,plan)
 expect(undo).toEqual(original)
 const config=normalizeEditorConfig(JSON.parse(JSON.stringify(next.config)))
 expect([...configurationRoles(config)].sort()).toEqual(['accent','error','neutral','success'])
 expect(config.colors.sources.find(row=>row.id==='danger')?.role).toBe('error')
 const product=next.products![0]
 expect(buttonIntents(config,product.intents!.button).names).toEqual(['accent','error'])
 const d=generateTokenDocument(config)
 expect(d.issues.filter(i=>i.severity==='error')).toEqual([])
 expect(d.theme.some(t=>t.id.includes('/cardSurface/intent/error/'))).toBe(true)
 expect(d.theme.some(t=>t.id.includes('/controlSurface/intent/action'))).toBe(false)
 expect(d.contrast.filter(row=>row.foreground.includes('/control/input/')).length).toBeGreaterThan(0)
 const registry=readRegistry(config)
 expect(registryStylesheet(registry,{prefix:'alma'},'css')).toContain('error')
 const {generated}=buildTheme(config,'light')
 const rules=productRules(config,generated,product)
 expect(rules.core).toBe(45)
 expect(rules.recipes.Button.facets.intent).toEqual(['accent','error'])
 expect(rules.recipes.Button.facets.prominence).toBeUndefined()
 const delivery=productDelivery(rules,{viewport:1024,container:320,pointer:true,touch:true,keyboard:true,supported:['Sheet','Popover']},config)
 for(const item of Object.values(delivery.result.components))for(const source of Object.values(item.paint))
   expect(delivery.theme.paint).toHaveProperty([source])
},90000)

it('keeps an explicitly renamed error role when reopening a Studio project',()=>{
 const config=newThemeRevision(initialize({}).config)
 config.themes.revision!.generation={controlSurface:{accent:{generateInverse:true}}}
 const plan=reviewRoleChanges({config,products:[emptyProduct()]},change)
 expect(plan.conflicts).toEqual([])
 const reopened=normalizeEditorConfig(JSON.parse(JSON.stringify(plan.candidate!.config)))
 const roles=configurationRoles(reopened)
 expect(roles.has('error')).toBe(true)
 expect(roles.has('danger')).toBe(false)
 expect(reopened.colors.sources.find(source=>source.id==='danger')?.role).toBe('error')
 expect(generateTokenDocument(reopened).issues.filter(row=>row.severity==='error')).toEqual([])
},90000)
