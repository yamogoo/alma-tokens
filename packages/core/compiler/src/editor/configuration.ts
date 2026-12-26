import {checkModuleBindings} from './moduleAssets'
import {moduleRegistry,modulePlatform,resolveModules,type ModuleSettings} from './moduleRegistry'
import { resolveAppearanceValues, validateRoleBindings } from '@alma-tokens/tokens/appearance'
import { isTokenPath, themeColorSteps } from '@alma-tokens/tokens/theme'
import { colorPrimitiveName, sourceColorRoles, type ThemeBuilderConfig } from './domain'
import { setPaletteSeed } from './specializedEditors'
import type { DensityModeId } from './themeAxes'
import {configurePlatform} from './platformContext'
import { validateTokenBindings } from './tokenBindings'

// Sparse writes into the existing editable schema. The effective document is derived.
export const fontFields = {
  sansFont: { label: 'Sans', kind: 'font' }, monoFont: { label: 'Mono', kind: 'font' },
  displayFont: { label: 'Display', kind: 'font' }, headingFont: { label: 'Heading', kind: 'font' },
  baseSize: { label: 'Base size', kind: 'number', min: 0.01, unit: 'px' },
  scale: { label: 'Scale', kind: 'number', min: 0.01, unit: '' },
} as const
type Font = Partial<Pick<ThemeBuilderConfig['typography'],keyof typeof fontFields>>
type Bindings = Record<string,string>
export const foundationFields={
  radiusBase:{label:'Radius base',min:0},
  spacingBase:{label:'Spacing base',min:0.01},
  strokeBase:{label:'Stroke base',min:0.01},
  sizingBase:{label:'Sizing base',min:0.01},
} as const
export interface ConfigurationPatch extends Partial<Pick<ThemeBuilderConfig['foundations'],keyof typeof foundationFields>> {
  modules?:ModuleSettings
  platform?:import('@alma-tokens/core-tokens/product').PlatformContext
  typography?: Font
  seeds?: Bindings
  roles?: Bindings
  light?: { roles?: Bindings }
  dark?: { roles?: Bindings }
  density?: DensityModeId
  appearance?: string
  extends?: { roles?: Bindings; tokens?: Record<string,number|string|{path:string}> }
}

function fields(value:unknown,keys:string[]|undefined,path:string) {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw Error(path+' requires an object')
  for (const [key,item] of Object.entries(value)) {
    if (key in Object.prototype || (keys && !keys.includes(key)) || item==null) throw Error('Invalid configuration field '+path+'.'+key)
  }
}

export function configurationRoles(core:ThemeBuilderConfig) {
  return new Set(sourceColorRoles(core.colors).map(role=>role.name.slice(0,role.name.lastIndexOf('/'))))
}

// Legacy Vue preset extensions may still live alongside the editable Core.
type ExistingExtensions = { roles?: Readonly<Record<string,unknown>>; tokens?: Readonly<Record<string,unknown>> }
export function applyConfiguration(core:ThemeBuilderConfig,patch:ConfigurationPatch,preview?:ConfigurationPatch,
  inherited?:ExistingExtensions): ThemeBuilderConfig {
  fields(patch,['modules','platform','typography','seeds','roles','light','dark','density','appearance',...Object.keys(foundationFields),'extends'],'config')
  const next=structuredClone(core)
  if (patch.typography!==undefined) {
    fields(patch.typography,Object.keys(fontFields),'typography')
    for (const [field,value] of Object.entries(patch.typography)) {
      const schema=fontFields[field as keyof Font]
      if (schema.kind==='number' ? typeof value!=='number'||!Number.isFinite(value)||value<schema.min
        : typeof value!=='string'||!value.trim()) throw Error('Invalid typography.'+field)
    }
    Object.assign(next.typography,patch.typography)
  }
  for(const key of Object.keys(foundationFields) as (keyof typeof foundationFields)[]){
    const value=patch[key]
    if(value===undefined)continue
    if(!Number.isFinite(value)||value<foundationFields[key].min)throw Error('Invalid foundations.'+key)
    next.foundations[key]=value
  }
  for (const axis of ['density','appearance'] as const) {
    const value=patch[axis]
    if (value===undefined)continue
    if (!next.axes || typeof value!=='string'||!Object.hasOwn(next.axes[axis],value)) throw Error('Invalid '+axis+' selection')
    Object.assign(next.axes.selection,{[axis]:value})
  }
  const colors=next.colors
  const palettes=new Map(colors.sources.map(item=>[colorPrimitiveName(item.name),item]))
  if (patch.seeds!==undefined) {
    fields(patch.seeds,undefined,'seeds')
    for (const [name,hex] of Object.entries(patch.seeds)) {
      const item=palettes.get(name)
      if (!item || typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex)) throw Error('Invalid seed '+name)
      setPaletteSeed(next,item,hex)
    }
  }
  const roles=configurationRoles(core)
  const extended=patch.extends
  if (extended!==undefined) {
    fields(extended,['roles','tokens'],'extends')
    const names=new Set([...roles,...Object.keys(colors.roles??{}),...Object.keys(inherited?.roles??{}),...Object.keys(inherited?.tokens??{})].map(key=>key.replaceAll('/','.')))
    for (const group of ['roles','tokens'] as const) {
      const values=extended[group]??{}
      fields(values,undefined,'extends.'+group)
      for (const key of Object.keys(values)) {
        if (!/^[a-z][\w-]*(\.[a-z][\w-]*)*$/i.test(key)||key.split('.').some(part=>part in Object.prototype)||
            names.has(key)||key.startsWith('typography.')||isTokenPath(key)||isTokenPath('color.role.'+key+'.500')) throw Error('Reserved or duplicate extension '+key)
        names.add(key)
      }
    }
    const validReference=(path:unknown)=>{
      if(typeof path!=='string')return false
      if(isTokenPath(path))return true
      const role=/^color\.role\.(.+)\.(\d+)$/.exec(path)
      return !!role && themeColorSteps.some(step=>String(step)===role[2]) &&
        (Object.hasOwn(extended.roles??{},role[1]) || Object.hasOwn(inherited?.roles??{},role[1]) || Object.hasOwn(colors.roles??{},role[1].replaceAll('.','/')))
    }
    for (const [key,value] of Object.entries(extended.tokens??{})) {
      if (typeof value==='string' ? !/^(?:#[a-f\d]{3,4}|#[a-f\d]{6}(?:[a-f\d]{2})?|[\w.-]+%?|oklch\([\d.% /-]+\))$/i.test(value) : typeof value==='number' ? !Number.isFinite(value)
        : typeof value!=='object'||Object.keys(value).length!==1||!validReference(value.path)) throw Error('Invalid token extension '+key)
    }
    validateRoleBindings(extended.roles,'extends.roles',name=>palettes.has(name))
  }
  const additions=Object.fromEntries(Object.entries(core.themes.revision?{}:extended?.roles??{}).map(([k,v])=>[k.replaceAll('.','/'),v]))
  const allowed=(name:string)=>roles.has(name)
  validateRoleBindings(patch.roles,'roles',name=>palettes.has(name),allowed)
  if (patch.roles||Object.keys(additions).length)
    colors.roles=resolveAppearanceValues(colors.roles,patch.roles,additions)
  for (const mode of ['light','dark'] as const) {
    if (patch[mode]!==undefined) fields(patch[mode],['roles'],mode)
    const overrides=patch[mode]?.roles
    validateRoleBindings(overrides,mode+'.roles',name=>palettes.has(name),allowed)
    if (overrides || patch.roles) colors[mode]={...colors[mode],roles:resolveAppearanceValues(colors[mode]?.roles,patch.roles,overrides)}
  }
  if(patch.platform!==undefined)configurePlatform(next,patch.platform)
  if(core.modules!==undefined||patch.modules!==undefined)
    next.modules=resolveModules(moduleRegistry,modulePlatform(next),core.modules,patch.modules).settings
  if(patch.modules!==undefined)checkModuleBindings(next)
  validateTokenBindings(next)
  return preview!==undefined ? applyConfiguration(next,preview,undefined,{
    roles:{...inherited?.roles,...extended?.roles},tokens:{...inherited?.tokens,...extended?.tokens},
  }) : next
}
