import {it,expect} from 'vitest'
import {initialize,compileThemeOverrides,applyConfiguration} from '../src'
import {themeDelta} from '../src/editor/themeOverrides'

const pin={revisionId:'core-01',version:'1.0.0'}
const core=initialize({revision:45}).config
const before=JSON.stringify(core)
it('compiles sparse product settings on a pinned revision without altering another product',()=>{
 const blank=compileThemeOverrides(core,pin)
 expect(blank.overridesCss).toBe('')
 expect(blank.fullCss===blank.coreCss).toBe(true)
 const patch={seeds:{blue:'#7733FF'},dark:{roles:{accent:'blue'}},typography:{baseSize:18},radiusBase:6,spacingBase:2,strokeBase:2,
   extends:{roles:{promo:'blue'},tokens:{'brand.ink':{path:'color.role.promo.500'}}}}
 const next=compileThemeOverrides(core,pin,patch)
 expect(applyConfiguration(core,patch).colors.roles?.promo).toBeUndefined()
 expect(next.themeDefinition).toEqual(patch)
 expect(next.coreCss===blank.fullCss).toBe(true)
 for(const key of ['color-palette-blue-500','color-role-accent-500','sizing-radius-2','typography-body-md-fontsize','sizing-stroke','sizing-spacing'])
   expect(next.overridesCss.includes(key),key).toBe(true)
 expect(next.overridesCss.includes('color-palette-gray-500:')).toBe(false)
 expect(next.tokensCss).toContain('--alma-brand-ink: var(--alma-color-role-promo-500)')
 expect(next.overridesCss.includes('promo')).toBe(false)
 expect(next.dependency).toEqual(pin)
 expect(JSON.stringify(core)===before).toBe(true)
 expect(()=>compileThemeOverrides(core,pin,{roles:{removed:'blue'}})).toThrow()
 expect(()=>compileThemeOverrides(core,{...pin,revisionId:''},patch)).toThrow()
 for(const key of ['strokeBase','sizingBase','spacingBase','radiusBase'])expect(()=>applyConfiguration(core,{[key]:-1})).toThrow()
},120000)
it('rejects removed properties and conditions the token compiler cannot safely append',()=>{
 const base={declarations:new Map([['--alma-a','1']]),conditions:new Map()}
 expect(()=>themeDelta(base,{...base,declarations:new Map()},'alma')).toThrow(/removed declaration/)
 for(const query of ['@media screen','@layer product']){
   const next={...base,conditions:new Map([[query,base.declarations]])}
   expect(()=>themeDelta(base,next,'alma')).toThrow(/unsupported CSS condition/)
   expect(()=>themeDelta(next,base,'alma')).toThrow(/removed condition/)
 }
})
