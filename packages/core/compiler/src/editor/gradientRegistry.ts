import type {ThemeBuilderConfig} from './domain'
type Themes=ThemeBuilderConfig['themes']
export const gradientRoot='theme/default/meta/gradient/'
export function gradientsOf(themes:Themes){
  return themes.revision?themes.default?.meta?.gradient??themes.gradients:themes.gradients
}
export function editableGradients(themes:Themes){
  if(!themes.revision)return themes.gradients??={}
  const meta=(themes.default??={}).meta??={}
  return meta.gradient??={}
}
export function migrateGradients(themes:Themes){
  if(!themes.revision||!themes.gradients)return
  const library=editableGradients(themes)
  for(const [id,value] of Object.entries(themes.gradients)){
    if(Object.hasOwn(library,id)&&JSON.stringify(library[id])!==JSON.stringify(value))
      throw Error('Conflicting gradient identity '+id)
    library[id]=value
  }
  delete themes.gradients
}

import type {AppearanceMode} from './themeAxes'
import type {BackgroundSource} from '@alma-tokens/tokens/backgrounds'

export function sourceAppearance(config:ThemeBuilderConfig,appearance:AppearanceMode):AppearanceMode{
  const parent=appearance.inherits&&config.axes?.appearance[appearance.inherits]?.backgroundSources
  if(!parent)return appearance
  return {...appearance,backgroundSources:{...parent,...appearance.backgroundSources}}
}
export function backgroundSource(appearance:AppearanceMode,path:string):BackgroundSource|undefined{
  const sources=appearance.backgroundSources
  if(!sources)return
  const key=path.replace('theme/default/control/button/controlSurface/','theme/default/archetypes/controlSurface/')
  return sources[path]??sources[key]
}
export function gradientId(ref:string){
  if(!ref.startsWith(gradientRoot))throw Error('Expected meta.gradient reference')
  return ref.slice(gradientRoot.length)
}
