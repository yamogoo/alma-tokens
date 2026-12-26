import {expect,it} from 'vitest'
import {defaultConfig,normalizeEditorConfig,newThemeRevision,previewThemeMigration,readRegistry,registryStylesheet,generateTokenDocument} from '../src'
import {registryTypeScript} from '../src/editor/dtcg/typescript'
import {generateDtcgSystemDocument} from '../src/editor/dtcgExport'
import {themeTypography} from '../src/editor/themeGeometry'
import {generateTypography,legacyTypographyBindings} from '@alma-tokens/typography'

const old=normalizeEditorConfig(defaultConfig())
it('migrates authored calibrations atomically, keeping unresolved projects on the old pin',()=>{
 const input=structuredClone(old)
 input.typography.calibration={'caption-sm':{fontSize:11},'caption-md':{fontSize:12}}
 const before=structuredClone(input)
 const review=previewThemeMigration(input)
 expect(review.candidate).toBeUndefined()
 expect(review.conflicts.join(' ')).toContain('caption / fontSize')
 expect(input).toEqual(before)
 delete input.typography.calibration['caption-sm']
 const next=previewThemeMigration(input).candidate!
 expect(next.typography.calibration).toEqual({caption:{fontSize:12}})
 const local=themeTypography(next.typography,[{id:'child',geometry:{typography:{sizes:{caption:{fontSize:14}}}}}])
 expect(local.effective.calibration.caption.fontSize).toBe(14)
 expect(generateTypography(next.typography).find(r=>r.id==='caption')?.fontSize).toBe(12)
})
it('projects the same inventory to every mode and recipe, including CSS, TS and DTCG',()=>{
 const config=newThemeRevision(old)
 const doc=generateTokenDocument(config)
 const ids=doc.typography.map(t=>t.id)
 expect(ids).toHaveLength(15)
 expect(new Set(doc.typography.map(t=>t.role)).size).toBe(8)
 expect(doc.issues.filter(t=>t.severity==='error')).toEqual([])
 const registry=readRegistry(config)
 const fields=registry.tokens.filter(t=>t.metadata.family==='typography')
 expect(fields).toHaveLength(75)
 for(const t of fields){
   expect(Object.keys(t.variants!.appearance!)).toEqual(expect.arrayContaining(['light','dark']))
   expect(JSON.stringify(t)).toContain('org.alma.typography')
 }
 const recipes=JSON.stringify(registry.componentRecipes)
 for(const legacy of Object.keys(legacyTypographyBindings))expect(recipes.includes('typography/'+legacy+'"')).toBe(false)
 expect(recipes.includes('typography/label-lg')).toBe(true)
 const css=registryStylesheet(registry,{prefix:'alma'},'css')
 const ts=registryTypeScript(registry,{prefix:'alma'})
 const dtcg=JSON.stringify(generateDtcgSystemDocument(config))
 for(const id of ids){
   expect(css.includes('typography-'+id+'-')).toBe(true)
   expect(ts.includes(id)).toBe(true)
   expect(dtcg.includes('"'+id+'"')).toBe(true)
 }
},90000)
