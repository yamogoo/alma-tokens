import {describe,expect,it} from 'vitest';
import {createTypographyConfig,generateTypography,getTypographyPresets} from '../src/index.js';
describe('standalone typography',()=>{
 it('generates complete styles from an independent configuration',()=>{const config=createTypographyConfig(),before=structuredClone(config),rows=generateTypography(config);expect(rows.length).toBeGreaterThan(10);expect(rows.every(row=>row.fontSize>0&&row.lineHeight>0&&Number.isFinite(row.letterSpacing))).toBe(true);expect(config).toEqual(before);});
 it('generates the Subhead reference metrics and keeps its sizes customizable',()=>{
  for(const preset of ['alma','modern-ide'] as const){
   const config=createTypographyConfig(preset);
   const subheads=generateTypography(config).filter(row=>row.role==='subhead');
   expect(subheads.map(row=>row.size)).toEqual(['sm']);
   expect(subheads[0]).toMatchObject({fontFamily:config.sansFont,fontSize:11,lineHeight:16,fontWeight:400,weightAlias:'weight/regular',letterSpacing:2.36});
   expect(config.calibration?.['subhead-lg']).toBeUndefined();
   expect(config.calibration?.['subhead-md']).toBeUndefined();
   config.calibration={...config.calibration,'subhead-sm':{letterSpacing:2},'subhead-md':{fontSize:14},'subhead-lg':{fontSize:20}};
   expect(generateTypography(config).some(row=>['subhead-lg','subhead-md'].includes(row.id))).toBe(false);
   expect(generateTypography(config).find(row=>row.id==='subhead-sm')?.letterSpacing).toBe(2);
   config.enabledRoles=config.enabledRoles.filter(role=>role!=='subhead');
   expect(generateTypography(config).some(row=>row.role==='subhead')).toBe(false);
  }
 });
 it('preserves explicit calibration',()=>{const config=createTypographyConfig(),id=generateTypography(config)[0].id;config.calibration={[id]:{fontSize:61,fontFamily:'Example Font'}};expect(generateTypography(config).find(row=>row.id===id)).toMatchObject({fontSize:61,fontFamily:'Example Font'});});
 it('returns editable copies of presets',()=>{const first=getTypographyPresets();first[0].name='Edited';expect(getTypographyPresets()[0].name).not.toBe('Edited');});
});

it('maintains the same fifteen styles across Foundation models and sizes tracking from em',()=>{
 const settings=createTypographyConfig('alma',{semanticScale:1})
 const rows=generateTypography(settings)
 expect(rows.map(r=>r.id)).toEqual(['display-lg','display-sm','heading-lg','heading-md','title-lg','title-sm','subhead','body-lg','body-md','body-sm','label-lg','label-sm','caption','code-md','code-sm'])
 expect(rows.map(r=>[r.fontSize,r.lineHeight])).toEqual([[56,64],[38,46],[48,58],[38,46],[30,40],[23,30],[12,16],[18,26],[16,24],[14,20],[14,20],[12,16],[11,16],[14,20],[12,16]])
 expect(rows[0].letterSpacing).toBe(-1.12)
 expect(rows[6].letterSpacing).toBe(1.92)
 expect(generateTypography({...settings,calibration:{subhead:{fontSize:14}}})[6].letterSpacing).toBe(2.24)
 for(const model of ['material3','apple-hig','advanced-ds'] as const){
   const mobile=generateTypography({...settings,enabledRoles:[],model,readingProfile:'touch'})
   expect(mobile.map(row=>row.id)).toEqual(rows.map(row=>row.id))
   expect(mobile.every(row=>row.fontSize>=12)).toBe(true)
   expect(mobile.at(-1)?.fontFamily).toBe(settings.monoFont)
 }
 expect(generateTypography({...settings,readingProfile:'hmi'}).every(r=>r.fontSize>=16)).toBe(true)
 expect(generateTypography(createTypographyConfig('modern-ide',{semanticScale:1}))).toHaveLength(15)
 expect(generateTypography({...settings,scale:1.3})[0].fontSize).toBeGreaterThan(56)
 expect(generateTypography(createTypographyConfig())).toHaveLength(22)
})
