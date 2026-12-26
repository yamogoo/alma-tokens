import {mergeIntents} from './archetypeExtensions'
import {cleanRolePath} from './colorRole'
import { moveScaleStep } from '@alma-tokens/colors'
import { buttonDefaults, inputDefaults } from '@alma-tokens/tokens/recipe-facets'
import type { InteractionState, ThemeBuilderConfig } from './domain'
import type { SurfaceStateChannel, SurfaceStateToneOffsets } from './surfaceModel'

export type IntentOwner = 'controlSurface' | 'cardSurface'
export interface IntentRule { enabled?: boolean; generateInverse?: boolean }
export interface IntentSelection { supported?: string[]; defaultIntent?: string }
export interface IntentPattern {
  direction?: 'forward'|'reverse'
  offsets?: Partial<SurfaceStateToneOffsets>
  channels?: Partial<Record<SurfaceStateChannel,Partial<SurfaceStateToneOffsets>>>
}
export interface IntentPolicy {
  controlSurface?: Record<string,IntentRule>
  cardSurface?: Record<string,IntentRule>
  components?: Record<string,IntentSelection>
  patterns?: Partial<Record<'default'|'inverse',IntentPattern>>
}
export interface ThemeRevision {
  borderPattern?:import('./borderPattern').BorderPattern
  borderBindings?:import('./borderPattern').BorderBindings
  version:45
  origin:'new'|'migration'
  generation?:IntentPolicy
  intentReplacements?:Record<string,string>
  /** Sparse, appearance-specific role bindings in the converted recipe. */
  convertedSlots?:string[]
  appearanceBindings?:Record<string,Record<string,{colorRef:string;opacityRef?:string}>>
  actionBackgroundLimit?:Partial<Record<'light'|'dark',string>>
  prominence?:{enabled:false}|{enabled:true;defaultValue:'low'|'high'}
}
export const defaultsByComponent={button:buttonDefaults.prominence,input:inputDefaults.prominence} as const
export function surfaceAxes(owner:IntentOwner, revision:ThemeRevision) {
  if(owner==='cardSurface')return ['intent','treatment','material','state']
  if (revision.prominence?.enabled && !['low','high'].includes(revision.prominence.defaultValue)) throw Error('Invalid ControlSurface prominence')
  return revision.prominence?.enabled?['intent','treatment','prominence','state']:['intent','treatment','state']
}

export function systemIntents(config:ThemeBuilderConfig,owner:IntentOwner, inherited?:IntentPolicy) {
  const revision=config.themes.revision
  const local=revision?.generation?.[owner]
  const roles=new Map<string,string>()
  for (const {role,id} of config.colors.sources) {
    const name=cleanRolePath(role)
    if (!name || name==='none')continue
    if (roles.has(name))throw Error('Duplicate color role '+name)
    roles.set(name,id)
  }
  for (const name of Object.keys(config.colors.roles??{})) if (!roles.has(name)) roles.set(name,name)
  const known=new Set(roles.values())
  for(const rules of [local,inherited?.[owner]])for(const [id,rule] of Object.entries(rules??{})) {
    if(!known.has(id))throw Error('Unknown color role reference '+id)
    if(!rule || Object.entries(rule).some(([k,v])=>!['enabled','generateInverse'].includes(k)||typeof v!=='boolean'))
      throw Error('Invalid generation rule '+id)
  }
  return [...roles].flatMap(([name,roleRef])=>{
    const defaults={enabled:owner==='cardSurface'||name!=='neutral',generateInverse:owner==='controlSurface'&&name==='action'}
    const parent=inherited?.[owner]?.[roleRef],patch=local?.[roleRef]
    const rule={...defaults,...parent,...patch}
    const inverseName=name+'-inverse'
    if(roles.has(inverseName)||roles.has(name+'Inverse'))throw Error('Inverse intent name collision '+name)
    const from=(key:keyof IntentRule)=>patch?.[key]!==undefined?'local':parent?.[key]!==undefined?'inherited':'default'
    const definition={roleRef,owner,rule,provenance:{enabled:from('enabled'),generateInverse:from('generateInverse')}}
    return [
      {...definition,id:roleRef,name,active:rule.enabled,pattern:'default' as const},
      {...definition,id:roleRef+':inverse',name:inverseName,base:roleRef,active:rule.enabled && rule.generateInverse,pattern:'inverse' as const},
    ]
  })
}

export function intentDefinitions(config:ThemeBuilderConfig,owner:IntentOwner,inherited?:IntentPolicy){
  return mergeIntents(config,owner,systemIntents(config,owner,inherited))
}

export function effectiveIntents(definitions:ReturnType<typeof intentDefinitions>, ui:IntentSelection, product?:IntentSelection, optional=false) {
  const active=definitions.filter(d=>d.active).map(d=>d.id)
  const supported=ui.supported??active
  const requested=product?.supported??supported
  for(const list of [supported,requested]){
    if(!Array.isArray(list)||new Set(list).size!==list.length)throw Error('Invalid intent selection')
    for(const id of list) if(!definitions.some(d=>d.id===id))throw Error('Missing intent '+id)
  }
  if(requested.some(id=>!supported.includes(id)))throw Error('ProductDS cannot expand UIKit intents')
  const values=active.filter(id=>requested.includes(id))
  if(!values.length)throw Error('Empty effective intent selection')
  for(const [id,set] of [[ui.defaultIntent,active.filter(v=>supported.includes(v))],[product?.defaultIntent??ui.defaultIntent,values]] as const){
    if(optional && id===undefined)continue
    if(!id || !set.includes(id))throw Error('Unavailable default intent '+id)
  }
  return {values,defaultIntent:product?.defaultIntent??ui.defaultIntent,excluded:definitions.filter(d=>!values.includes(d.id)).map(d=>({
    id:d.id,reason:!d.active?'theme':!supported.includes(d.id)?'uikit':'product'
  }))}
}

/** State offsets address actual ordered stops, regardless of the scale's distribution. */
export function patternStep(steps:readonly number[],anchor:number,shift:number,direction:'forward'|'reverse'){
  if(!steps.includes(anchor)||!Number.isSafeInteger(shift)||!['forward','reverse'].includes(direction))
    throw Error('Invalid state pattern anchor, shift or direction')
  const start=direction==='reverse'?steps[steps.length-1-steps.indexOf(anchor)]:anchor
  return moveScaleStep(start,direction==='reverse'?-shift:shift,steps)
}
export function stateShift(pattern:IntentPattern|undefined,channel:SurfaceStateChannel,state:InteractionState,offset:number) {
  return state==='default'?0:pattern?.channels?.[channel]?.[state]??pattern?.offsets?.[state]??offset
}

/** Filter a component's active public domain before emitting variants or colors. */
export function buttonIntents(config:ThemeBuilderConfig,product?:IntentSelection) {
  const definitions=intentDefinitions(config,'controlSurface')
  const ui=config.themes.revision?.generation?.components?.button
  const domain=effectiveIntents(definitions,{
    defaultIntent:definitions.find(row=>row.name===buttonDefaults.intent)?.id,...ui,
  },product)
  const names=definitions.filter(row=>domain.values.includes(row.id)).map(row=>row.name)
  return {...domain,defaultIntent:domain.defaultIntent!,names,defaultName:definitions.find(row=>row.id===domain.defaultIntent)!.name}
}

/** Input exposes a semantic choice only when requested. Presentation stays local. */
export function inputIntents(config:ThemeBuilderConfig,product?:IntentSelection) {
  const definitions=intentDefinitions(config,'controlSurface')
  const ui=config.themes.revision?.generation?.components?.input??{}
  const domain=effectiveIntents(definitions,ui,product,true)
  const names=definitions.filter(row=>domain.values.includes(row.id)).map(row=>row.name)
  if(names.some(name=>name==='primary'||name==='plain'))throw Error('Input intent conflicts with a local presentation')
  return {...domain,names,defaultName:definitions.find(row=>row.id===domain.defaultIntent)?.name}
}
