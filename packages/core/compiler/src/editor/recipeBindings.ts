import { cardAppearanceSeeds } from './domain'
import { moveScaleStep, resolveColorSteps } from './colorScales'
import { patternStep } from './intentPolicy'
import type { SemanticAlias, ThemeBuilderConfig, ThemeMode } from './domain'
import { semanticAxes, SURFACE_MODEL_ROOT } from '../semanticPath'
import { interactiveForegroundSeed, interactiveBackgroundSeed } from './interactiveInheritance'
import { intentDefinitions } from './intentPolicy'

import {COLOR_TREATMENTS as treatments} from '@alma-tokens/tokens/recipe-facets'
import {internalSlot} from './controlSlots'

export function activeControlAliases(config:ThemeBuilderConfig,aliases:SemanticAlias[]) {
  if(!config.themes.revision)return aliases
  const definitions=intentDefinitions(config,'controlSurface')
  const active=new Set(definitions.filter(d=>d.active).map(d=>d.name))
  const card=intentDefinitions(config,'cardSurface')
  const cardNames=new Set(card.filter(row=>row.active).map(row=>row.name))
  const result=aliases.filter(row=>{
    if(row.id.startsWith('card/intent/'))return cardNames.has(semanticAxes(row.id).intent)
    if(!row.id.startsWith(SURFACE_MODEL_ROOT+'/'))return true
    const name=semanticAxes(row.id).intent
    return name && active.has(name==='neutralInverse'?'neutral-inverse':name)
  })
  const ids=new Set(result.map(row=>row.id))
  const steps=resolveColorSteps(config.colors)
  for(const def of card){
    if(!def.active)continue
    const role=card.find(row=>row.roleRef===def.roleRef&&row.pattern==='default')!.name
    for(const row of cardAppearanceSeeds(role,def.name,config.themes.revision)){
      if(ids.has(row.id))continue
      for(const mode of ['light','dark'] as const){
        const step=moveScaleStep(Number(row[mode].split('/').at(-1)),0,steps)
        const direction=config.themes.revision.generation?.patterns?.[def.pattern]?.direction??(def.pattern==='inverse'?'reverse':'forward')
        row[mode]=role+'/'+patternStep(steps,step,0,direction)
      }
      result.push({...row,lightOrigin:'auto',darkOrigin:'auto'})
    }
  }
  for(const def of definitions) {
    if(!def.active)continue
    const role=definitions.find(d=>d.roleRef===def.roleRef&&d.pattern==='default')!.name
    if(role.includes('/'))throw Error('Select a single-segment intent name for '+role)
    const name=def.name==='neutral-inverse' && result.some(a=>semanticAxes(a.id).intent==='neutralInverse')?'neutralInverse':def.name
    for(const treatment of treatments)for(const channel of ['foreground','background','border']) {
      const id=SURFACE_MODEL_ROOT+'/intent/'+name+'/treatment/'+treatment+'/prominence/low/'+channel
      if(ids.has(id))continue
      const value=(mode:ThemeMode)=>channel==='foreground'?interactiveForegroundSeed(role,treatment,mode):interactiveBackgroundSeed(role,mode)
      result.push({id,label:def.name,light:value('light'),dark:value('dark'),lightOrigin:'auto',darkOrigin:'auto'})
    }
  }
  return result
}

export function internalReference(path:string,component:string){
  const {intent,treatment,state}=semanticAxes(path)
  if(intent!=='neutral'||!path.startsWith(SURFACE_MODEL_ROOT+'/'))return path
  if(component==='button')throw Error('ControlSurface.neutral requires explicit activation for public Button selections')
  return internalSlot('input',treatment,state,path.split('/').at(-1)!)
}
