import {CARD_SURFACE_ROOT} from './surfaceContract'
import {semanticAxes,resolveSemanticIdentity} from '../semanticPath'
import {effectiveSurfaceStateTones,shiftSurfaceTone,type SurfaceStateChannel} from './surfaceModel'
import type {ColorToken,ColorTreatment,ResolvedAlias,ThemeBuilderConfig} from './domain'

/** Material selects the existing Surface asset independently of these shared color coordinates. */
export function cardPath(path:string){
  const next=path.replace(/^theme\/default\/archetypes\/card\/intent\//,CARD_SURFACE_ROOT+'/intent/')
  if(!next.startsWith(CARD_SURFACE_ROOT+'/intent/')||next.includes('/state/'))return next
  return next.replace(/(\/treatment\/[^/]+)(?=\/|$)/,'$1/state/default')
}

export function projectCardStates(config:ThemeBuilderConfig,rows:ResolvedAlias[],colors:ColorToken[]){
  if(!config.themes.revision)return rows
  const result:ResolvedAlias[]=[]
  const byId=new Map(rows.map(t=>[t.exportId??t.id,t]))
  const roles=new Map(colors.map(c=>[c.name,c]))
  const {statePattern,transparency,states}=config.themes
  for(const seed of rows){
    const path=seed.exportId??seed.id
    const base=cardPath(path)
    if(path===base){result.push(seed);continue}
    const {treatment}=semanticAxes(base)
    const channel=base.split('/').at(-1) as SurfaceStateChannel
    const shifts=effectiveSurfaceStateTones(statePattern,transparency,channel,treatment as ColorTreatment)
    const foreground=channel==='foreground'?statePattern.treatmentPatterns?.[treatment as ColorTreatment]?.channelToneOffsets?.foreground:undefined
    for(const state of states){
      const id=base.replace('/state/default/','/state/'+state+'/')
      const token:ResolvedAlias={...seed,id,exportId:id,canonicalIdentity:id,semanticAxes:semanticAxes(id),semantic:resolveSemanticIdentity(id)}
      for(const mode of ['light','dark'] as const){
        if(state==='default')continue
        const source=seed[`${mode}ColorValue`]?.colorRef??seed[mode]
        const value=roles.get(byId.get(source)?.[mode]??source)
        token[`${mode}Origin`]='inherited'
        // An explicit zero keeps the seed tone. Its state can still require
        // independent contrast correction against a different background.
        if(!value||(!shifts[state]&&foreground?.[state]!==0)){
          token[mode]=base
          delete token[`${mode}ColorValue`]
          delete token[`${mode}OpacityRef`]
          delete token[`${mode}AlphaRef`]
          continue
        }
        const family=value.name.slice(0,value.name.lastIndexOf('/'))
        const scale=colors.filter(c=>c.name.slice(0,c.name.lastIndexOf('/'))===family&&(!c.supplemental||c.name===value.name))
        const shifted=shiftSurfaceTone(scale,value.name,shifts[state],mode).reference
        token[mode]=shifted
        token[`${mode}Hex`]=roles.get(shifted)?.hex
        const opacityRef=seed[`${mode}ColorValue`]?.opacityRef??seed[`${mode}OpacityRef`]
        if(opacityRef)token[`${mode}ColorValue`]={colorRef:shifted,opacityRef}
      }
      result.push(token)
    }
  }
  return result
}
