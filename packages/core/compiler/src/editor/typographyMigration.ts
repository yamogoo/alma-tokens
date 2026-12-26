import {isSemanticTypographyId,legacyTypographyBindings,typographyRoles,getModernIdeTypographyPreset} from '@alma-tokens/typography'
import type {ThemeBuilderConfig,TypographyCalibration} from './domain'

/** A conflict leaves the entire old project on its original pin, including local calibrations. */
export function migrateTypography(config:ThemeBuilderConfig){
  if(!config.themes.revision)return
  const font=config.typography
  const preset=font.presetId==='modern-ide'?getModernIdeTypographyPreset().calibration:undefined
  const pending:(()=>void)[]=[]
  function migrate(values:Record<string,TypographyCalibration>|undefined,scope:string){
    if(!values)return
    const merged:typeof values={}
    for(const [id,value] of Object.entries(values)){
      const next=legacyTypographyBindings[id]??id
      if(!isSemanticTypographyId(next))throw Error('Review typography mapping '+scope+' / '+id)
      if(next!==id&&scope==='foundation'&&preset?.[id]&&JSON.stringify(value)===JSON.stringify(preset[id]))continue
      const row=merged[next]??={}
      for(const [field,v] of Object.entries(value)){
        if(Object.hasOwn(row,field)&&Reflect.get(row,field)!==v)
          throw Error('Review conflicting typography mappings '+scope+' / '+next+' / '+field)
        Reflect.set(row,field,v)
      }
    }
    pending.push(()=>{
      for(const key of Object.keys(values))delete values[key]
      Object.assign(values,merged)
    })
  }
  migrate(font.calibration,'foundation')
  migrate(config.themes.default?.geometry?.typography?.sizes,'default')
  for(const theme of config.themes.default?.scopes?.definitions??[])migrate(theme.geometry?.typography?.sizes,theme.id)
  for(const entries of Object.values(config.components.recipeOverrides?.appearances??{}))
    for(const rules of Object.values(entries))for(const rule of rules)
      for(const slot of Object.values(rule.set))for(const ref of Object.values(slot)){
        if(typeof ref!=='object'||!('token' in ref)||!ref.token.startsWith('typography/'))continue
        const [root,id,...tail]=ref.token.split('/')
        if(legacyTypographyBindings[id])pending.push(()=>{ref.token=[root,legacyTypographyBindings[id],...tail].join('/')})
      }
  for(const apply of pending)apply()
  font.semanticScale=1
  font.enabledRoles=Object.keys(typographyRoles)
  font.readingProfile=readingProfile(config)
}

export function readingProfile(config:ThemeBuilderConfig){
  const carrier=config.platform.carrier
  return carrier==='hmi'?'hmi' as const:carrier==='mobile'||config.foundations.profile==='ios'?'touch' as const:'desktop' as const
}
