import {configurePlatform} from './platformContext'
import {defaultConfig,type ThemeBuilderConfig} from './domain'
import {createThemeAxes} from './themeAxes'
import {contractMetadata,foundationMetadata} from './dtcg/registry'
import {publicName} from './dtcg/naming'
import {cssName} from './dtcg/css'
import {CARD_DENSITIES} from './cardGeometry'
import type {PlatformContext} from '@alma-tokens/core-tokens/product'

/** Compile a single declared target at theme definition time. Keep the references
 * live in CSS so the normal theme and density scopes can still override them. */
export function compilePlatform(source:PlatformContext,prefix:string,base?:ThemeBuilderConfig){
  const config=base?structuredClone(base):defaultConfig()
  config.axes??=createThemeAxes(config.components.dimensions,config.foundations.profile)
  const {context,foundations}=configurePlatform(config,source)
  const names=new Map<string,string>()
  const primitives=new Map<string,string>()
  for(const {name,kind,value} of foundations){
    const {metadata,type}=foundationMetadata(name,kind)
    if(metadata.category!=='sizing'||type!=='dimension')continue
    const key=cssName(publicName(metadata,{prefix}))
    names.set(name,key)
    primitives.set(key,value+'px')
  }
  for(const path of Object.keys(context.geometry)){
    const id=path.replaceAll('.','/')
    names.set(id,cssName(publicName(contractMetadata(id,'sizing',config),{prefix})))
  }
  const scopes=Object.fromEntries(CARD_DENSITIES.map(mode=>{
    const declarations=new Map(primitives)
    for(const [path,values] of Object.entries(context.geometry)){
      const {reference,value}=values[mode]
      const dependency=reference&&names.get(reference.replaceAll('.','/'))
      if(reference&&!dependency)throw Error('Unresolved '+path+' → '+reference)
      declarations.set(names.get(path.replaceAll('.','/'))!,dependency?'var('+dependency+')':value+'px')
    }
    if(context.interaction.minTargetSize!==undefined)declarations.set('--'+prefix+'-platform-interaction-mintargetsize',context.interaction.minTargetSize+'px')
    return [mode,Object.freeze(Object.fromEntries(declarations))]
  }))
  return Object.freeze({context,scopes:Object.freeze(scopes)})
}
