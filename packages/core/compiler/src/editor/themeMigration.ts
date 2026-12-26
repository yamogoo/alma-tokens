import {migrateTypography} from './typographyMigration'
import {initializeControlGeometry} from './domain'
import {migrateGradients} from './gradientRegistry'
import {ensureOutline} from './outline'
import type { SemanticAlias, ThemeBuilderConfig, ThemeMode } from './domain'
import {migrateRecipePadding} from './recipeStyles'
import { controlPath,appearanceReference, canonicalSemanticPath, semanticAxes, SURFACE_MODEL_ROOT } from '../semanticPath'
import { internalSlot, inputRoot, controlRoot, treatments } from './controlSlots'
import {inputSelection} from '@alma-tokens/tokens/recipe-facets'
import { archetypePath } from './archetypeRevision'
import { concreteAppearanceSlots } from './tokenArchitecture'
import { generateTokenDocument } from './tokenIo'
import { defaultsByComponent, intentDefinitions } from './intentPolicy'

const modes=['light','dark'] as const

/**
 * Resolve legacy source aliases once, during preset conversion. Preserve role and opacity
 * references separately so a palette change is still observed by every consuming slot.
 */
export function migrateInternalSlots(legacy:ThemeBuilderConfig,buttonDifferences?:Set<string>) {
  if (legacy.themes.revision) throw Error('Expected the original Core revision for binding conversion')
  const document=generateTokenDocument(legacy,false)
  const rows=new Map(document.theme.map(row=>[row.id,row]))
  const roles=new Set(document.colorRoles.map(token=>token.name))
  const result=new Map<string,SemanticAlias>()
  function binding(source:string,mode:ThemeMode){
    const visited=new Set<string>()
    let opacityRef:string|undefined
    while (!roles.has(source)) {
      const row=rows.get(source)
      if (!row || visited.has(source))throw Error('Activate neutral or resolve the internal binding '+source)
      visited.add(source)
      const value=row[mode]
      if (opacityRef && value.opacityRef)throw Error('Nested opacity requires explicit neutral activation at '+source)
      opacityRef??=value.opacityRef
      source=value.colorRef
    }
    return {role:source,opacityRef}
  }
  function add(id:string,source:string) {
    const row:SemanticAlias={id,label:id.replaceAll('/','.'),light:'',dark:'',required:true}
    for(const mode of modes) {
      const {role,opacityRef}=binding(source,mode)
      row[mode]=role
      if(opacityRef)row[`${mode}OpacityRef`]=opacityRef
    }
    result.set(id,row)
  }
  for(const {slot,source} of concreteAppearanceSlots('input')){
    const path=appearanceReference(source)
    if(semanticAxes(path).intent==='neutral') add(canonicalSemanticPath(inputRoot+slot),path)
  }
  for (const treatment of treatments)for (const state of legacy.themes.states) {
    for(const channel of ['background','foreground','border']){
      const root=SURFACE_MODEL_ROOT+'/intent/neutral/treatment/'+treatment+'/prominence/'
      const tail='/state/'+state+'/'+channel
      const input=internalSlot('input',treatment,state,channel)
      if(!result.has(input))add(input,root+'low'+tail)
      // Only the solid menu/date triggers and transparent copy action use this binding.
      if(treatment!=='subtle')add(internalSlot('button',treatment,state,channel),root+'high'+tail)
    }
  }
  if(buttonDifferences)for(const path of rows.keys()){
    if(!path.startsWith(SURFACE_MODEL_ROOT+'/'))continue
    const {prominence}=semanticAxes(path)
    if(prominence!==defaultsByComponent.button)continue
    const suffix=path.slice(SURFACE_MODEL_ROOT.length)
      .replace('/prominence/'+prominence+'/','/').replace('/intent/neutralInverse/','/intent/neutral-inverse/')
    const base=path.replace('/prominence/'+prominence+'/','/prominence/'+defaultsByComponent.input+'/')
    const differs=modes.some(mode=>{
      const from=binding(path,mode),to=binding(base,mode)
      return from.role!==to.role || from.opacityRef!==to.opacityRef
    })
    const slot=controlRoot+'controlSurface'+suffix
    if(differs)buttonDifferences.add(slot)
    add(slot,path)
  }
  return [...result.values()]
}

/** A new theme takes over compatible channel bindings from the original preset once.
 * A migrated project's authored intent availability stays on its own revision. */
export function newThemeRevision(legacy:ThemeBuilderConfig){
  return convertPreset(legacy,'new')
}
export function convertPreset(legacy:ThemeBuilderConfig,origin:'new'|'migration'){
  if(legacy.themes.revision)return structuredClone(legacy)
  const config=structuredClone(legacy)
  const theme=config.themes.default??={}
  const bindings=theme.bindings??=[]
  // Upgrade only canonical bindings. Keep source aliases in the historical vocabulary.
  for(const binding of [...bindings,...config.themes.componentOverrides??[]]){
    if(!binding.id.startsWith('theme/default/archetypes/icon/'))binding.id=archetypePath(binding.id)
    binding.light=archetypePath(binding.light)
    binding.dark=archetypePath(binding.dark)
  }
  for(const entries of Object.values(config.components.recipeOverrides?.appearances??{})){
    for(const {when} of entries.Input??[]){
      if(when.intent!=='primary' && when.intent!=='plain')continue
      when.presentation=inputSelection(when.intent,when.presentation).presentation
      delete when.intent
    }
  }
  const authored=new Set([...bindings,...config.themes.componentOverrides??[]].map(t=>t.id))
  const axes=legacy.axes
  if(!axes)throw Error('Normalize the preset before converting recipe bindings')
  const converted=new Map<string,SemanticAlias[]>()
  // A difference in even one appearance requires the correct original binding
  // for every mode. The opposite mode in a single generated document may have
  // different contrast adjustments from the selected appearance.
  const differences=new Set<string>()
  for(const id of Object.keys(axes.appearance)){
    const context={...legacy,axes:{...axes,selection:{...axes.selection,appearance:id}}}
    converted.set(id,migrateInternalSlots(context,differences))
  }
  const defaults=new Map<string,SemanticAlias>()
  for(const mode of modes){
    const rows=converted.get(mode)
    if(!rows)throw Error('Missing base appearance '+mode)
    for(const row of rows){
      if(authored.has(row.id))continue
      if(row.id.startsWith(controlRoot+'controlSurface/')&&!differences.has(row.id))continue
      const target=defaults.get(row.id)??{...row}
      target[mode]=row[mode]
      target[`${mode}OpacityRef`]=row[`${mode}OpacityRef`]
      defaults.set(row.id,target)
    }
  }
  const revision:NonNullable<ThemeBuilderConfig['themes']['revision']>={version:45,origin,appearanceBindings:{}}
  for(const [id,rows] of converted){
    const {colorMode:mode}=axes.appearance[id]
    for(const row of rows){
      const source=defaults.get(row.id)
      if(!source)continue
      const opacityRef=row[`${mode}OpacityRef`]
      // Background ceilings belong to applyBackgroundAppearance, including Frost.
      if(row[mode]!==source[mode] || (!row.id.endsWith('/background') && opacityRef!==source[`${mode}OpacityRef`])){
        const patch=revision.appearanceBindings![id]??={}
        patch[row.id]={colorRef:row[mode],opacityRef}
      }
    }
  }
  if(origin==='migration'){
    const neutral=intentDefinitions(legacy,'controlSurface').find(def=>def.name==='neutral')
    if(neutral)revision.generation={controlSurface:{[neutral.roleRef]:{enabled:true,generateInverse:true}}}
  }
  revision.convertedSlots=[...defaults.keys()]
  bindings.push(...defaults.values())
  if(theme.surfaceEffects){
    const effects:typeof theme.surfaceEffects={}
    for(const [id,value] of Object.entries(theme.surfaceEffects)){
      const path=controlPath(id,revision)
      if(Object.hasOwn(effects,path)&&JSON.stringify(effects[path])!==JSON.stringify(value))
        throw Error('Select a Surface effect explicitly before migration: '+path)
      effects[path]=value
    }
    theme.surfaceEffects=effects
  }
  if(origin==='new'&&config.themes.surfaceModel?.version===3){
    // Start both optional levels at the baseline in new themes only.
    config.themes.surfaceModel.tones.high=0
  }
  config.themes.revision=revision
  initializeControlGeometry(config)
  migrateTypography(config)
  migrateGradients(config.themes)
  migrateRecipePadding(config.components.recipeOverrides)
  ensureOutline(config)
  config.schemaVersion=50
  return config
}

/** Keep explicit Medium references on their pin until the author resolves each one. */
export function previewThemeMigration(config:ThemeBuilderConfig) {
  const conflicts=new Set<string>()
  const check=(path?:string)=>{
    if (path && semanticAxes(path).prominence==='medium') conflicts.add(path)
  }
  for (const row of [...config.themes.aliases,...config.themes.componentOverrides??[],...config.themes.default?.bindings??[]]){
    check(row.id);check(row.exportId);check(row.light);check(row.dark)
  }
  for(const map of [config.themes.default?.surfaceEffects,config.themes.stateOverrides,config.themes.stateApplications,config.themes.surfaceBases?.branches,
    config.themes.surfaceBases?.offsets,config.themes.transparency.overrides,...Object.values(config.axes?.appearance??{}).map(a=>a.colorOverrides)])
    for (const path of Object.keys(map??{}))check(path)
  for(const [mode,entries] of Object.entries(config.components.recipeOverrides?.appearances??{}))
    for(const [component,rules] of Object.entries(entries))for(const [index,rule] of rules.entries()) {
      if(rule.when.prominence==='medium')conflicts.add([mode,component,index,'prominence','medium'].join('.'))
      for(const slot of Object.values(rule.set))for(const value of Object.values(slot))
        if(typeof value==='object'&&'token' in value)check(value.token)
    }
  let candidate:ThemeBuilderConfig|undefined
  if(!conflicts.size)try{candidate=convertPreset(config,'migration')}catch(error){
    if(!(error instanceof Error)||!error.message.startsWith('Review ')||!error.message.includes('typography'))throw error
    conflicts.add(error.message)
  }
  return {candidate,conflicts:[...conflicts],defaults:defaultsByComponent}
}
