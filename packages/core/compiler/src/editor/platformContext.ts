import {getAlmaFoundationProfile} from '@alma-tokens/foundations'
import {platformProfile,platformTarget,type PlatformContext,type ResolvedPlatformContext} from '@alma-tokens/core-tokens/product'
import {formatTokenPath} from '@alma-tokens/core-tokens/token-path'
import {defaultThemeDimensions,generateFoundations,generateThemeContract,type ThemeBuilderConfig,type FoundationToken} from './domain'
import {createThemeAxes} from './themeAxes'
import {defaultCardGeometry,CARD_DENSITIES} from './cardGeometry'
import {defaultCompositionConfig} from './composition'
import {generateComponentContracts,geometryResolver,type ComponentToken} from './tokenArchitecture'
import {initialInteraction,projectContext,validateInteraction,problems} from './projectInteraction'
import {foundationPlatform} from './sizingMigration'

const root='component.default.archetypes.'
function profileFor(id:PlatformContext['name']){
  return platformProfile(id,getAlmaFoundationProfile(id)?.version)
}

// Keep authored Core calibrations. Only inherited slots participate in profile adaptation.
function adapt(current:object,previous:object,next:object) {
  for(const [key,value] of Object.entries(next)){
    const before=Reflect.get(previous,key)
    const inherited=Reflect.get(current,key)
    if(!Object.hasOwn(current,key)||inherited===before)Reflect.set(current,key,value)
    else if(value&&before&&inherited&&typeof value==='object'&&typeof inherited==='object'&&typeof before==='object')
      adapt(inherited,before,value)
  }
}

/** Operates on applyConfiguration's working copy only. A preview uses the same entry point. */
export function configurePlatform(config:ThemeBuilderConfig,source:PlatformContext) {
  if(!config.axes)throw Error('Platform requires initialized theme axes')
  const profile=profileFor(source.name)
  const {target}=platformTarget(profile,source)
  const old=config.foundations.profile??'web'
  const next=source.name==='mobile'?'ios':source.name
  if(old!==next){
    const previous=defaultThemeDimensions(old)
    const initial={...config,components:{...config.components,dimensions:previous}}
    const card=defaultCardGeometry(initial)
    const view=defaultCompositionConfig(initial)
    const dimensions=defaultThemeDimensions(next)
    config.foundations.profile=next
    adapt(config.components.dimensions,previous,dimensions)
    adapt(config.axes.density,createThemeAxes(previous,old).density,createThemeAxes(dimensions,next).density)
    if(config.components.card){
      adapt(config.components.card.density,card.density,defaultCardGeometry(config).density)
      config.components.card.profile=next
    }
    if(config.composition){
      adapt(config.composition.view,view.view,defaultCompositionConfig(config).view)
      config.composition.profile=next
    }
  }
  config.axes.selection.platform=source.name
  Object.assign(config.platform,{target:target.context.platform,carrier:target.context.carrier,context:structuredClone(source)})
  const settings=config.settings??={persistLocalConfig:true,syncStyles:true}
  const interaction=settings.interaction??initialInteraction(config)
  const {conflict,outputIds,...inherited}=interaction
  const project=settings.interaction={...inherited,targets:[target],defaultTargetId:target.id,output:'Shared'}
  validateInteraction(project)
  const issues=problems(project)
  if(issues.length)throw Error(source.name+' · '+issues.join(', '))
  projectContext(config,target.id)
  const tokens=generateComponentContracts(config,generateThemeContract(config))
  const foundations=generateFoundations(config.foundations)
  return {context:resolvedPlatform(config,tokens,foundations)!,components:tokens,foundations}
}

export function resolvedPlatform(config:ThemeBuilderConfig,tokens:ComponentToken[],foundations:FoundationToken[]):ResolvedPlatformContext|undefined {
  const source=config.platform.context
  if(!source)return
  const profile=profileFor(source.name)
  if(source.name!==foundationPlatform(config.foundations.profile)||config.axes?.selection.platform!==source.name)
    throw Error('Inconsistent platform and Foundation. Rebuild the selected profile.')
  const {capabilities,interaction,provenance}=platformTarget(profile,source)
  const resolve=geometryResolver(tokens,foundations)
  const geometry:Record<string,ResolvedPlatformContext['geometry'][string]>={}
  for(const token of tokens){
    const path=formatTokenPath(token.id)
    if(!path.startsWith(root))continue
    const local=source.geometry?.[path]
    const values=CARD_DENSITIES.map(density=>{
      const ref=token.density?.[density]??token.reference
      const key=path+'.'+density
      const origin=local?.density?.[density]?'product.density':local?.reference?'product':
        config.components.overrides.some(item=>item.id===token.id)?'core':'profile'
      provenance[key]=origin
      try{
        const value=resolve(token.id,density)
        if(value<0)throw Error('Negative geometry '+value)
        return [density,Object.freeze({value,...(ref?{reference:formatTokenPath(ref)}:{})})]
      }catch(error){throw Error([source.name,key,origin,ref,error].join(' · '))}
    })
    geometry[path]=Object.freeze(Object.fromEntries(values)) as ResolvedPlatformContext['geometry'][string]
  }
  return Object.freeze({profileId:profile.id,profileVersion:profile.version,capabilities:Object.freeze(capabilities),
    interaction:Object.freeze(interaction),geometry:Object.freeze(geometry),provenance:Object.freeze(provenance)})
}
