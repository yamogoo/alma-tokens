import {COLOR_TREATMENTS} from '@alma-tokens/tokens/recipe-facets'
import {presets} from '@alma-tokens/tokens/materials'
import {borderContracts} from './borderPattern'
import {surfaceAxes,intentDefinitions,type ThemeRevision} from './intentPolicy'
import type {ThemeBuilderConfig} from './domain'
import {CONTROL_SURFACE_ROOT,semanticAxes} from '../semanticPath'

export const CARD_SURFACE_ROOT='theme/default/archetypes/cardSurface'
export const activeLevels=(revision:ThemeRevision)=>revision.prominence?.enabled?['low','high'] as const:[] as const
export function surfaceContracts(config:ThemeBuilderConfig){
  const revision=config.themes.revision
  if(!revision)return
  const capability=revision.prominence??{enabled:false}
  if(typeof capability.enabled!=='boolean'||!capability.enabled&&'defaultValue' in capability)
    throw Error('Inactive ControlSurface Prominence cannot have a value')
  const shared={treatments:COLOR_TREATMENTS,states:config.themes.states,
    backgroundSources:['color','gradient'],border:borderContracts(revision)}
  const intents=(owner:'cardSurface'|'controlSurface')=>intentDefinitions(config,owner).filter(row=>row.active).map(row=>row.name)
  const extensions=(owner:'cardSurface'|'controlSurface')=>config.themes.extended.archetypes?.[owner]?.length?{
    extensionPolicy:{operations:['add','override'],adjustable:['roleRef','bindings'],structure:'closed',source:'themes.extended.archetypes'},
    intentSources:intentDefinitions(config,owner).filter(d=>d.active).map(({name,id,operation,sourceId,roleRef,chain,bindings,pattern})=>
      ({name,id,operation:operation??'system',sourceId,roleRef,chain,bindings,pattern}))
  }:{}
  return {
    controlSurface:{...shared,...extensions('controlSurface'),root:CONTROL_SURFACE_ROOT,axes:surfaceAxes('controlSurface',revision),
      channels:['background','foreground','border','effect'],intents:intents('controlSurface'),
      prominence:{...capability,supported:true,values:activeLevels(revision),transition:'reviewProminence',requiresChangeSet:true}},
    cardSurface:{...shared,...extensions('cardSurface'),root:CARD_SURFACE_ROOT,axes:surfaceAxes('cardSurface',revision),
      channels:['background','foreground','border'],intents:intents('cardSurface'),
      materials:['none',...Object.keys(presets(config.themes.surfaceMaterials??{}))],
      recipes:{Card:{states:['default'],materialOwner:'Surface'},InteractiveCard:{states:config.themes.states,materialOwner:'Surface'}}}
  }
}

export function validateSurfacePath(path:string,revision:ThemeRevision){
  const card=path.startsWith(CARD_SURFACE_ROOT+'/')
  if(!card&&!path.startsWith(CONTROL_SURFACE_ROOT+'/')&&!path.startsWith('theme/default/control/button/controlSurface/'))return
  const {prominence,state,treatment}=semanticAxes(path)
  const enabled=!card&&revision.prominence?.enabled
  if(prominence&&(!enabled||!['low','high'].includes(prominence))||enabled&&state&&treatment&&!prominence)
    throw Error('Incompatible Prominence reference '+path)
}
