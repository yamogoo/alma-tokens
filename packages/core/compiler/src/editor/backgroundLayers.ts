import {gradientsOf,gradientId,gradientRoot,backgroundSource} from './gradientRegistry'
import {
  assetKinds, backgroundStyle, gradientVariant, roleVariable, checkBackgrounds, effectiveLayers, libraryDeclarations,
  type ThemeGradient, type BackgroundCollection, type BackgroundTarget, type PaintLibrary,
} from '@alma-tokens/tokens/backgrounds';
import {resolveAssetImage} from './assetPacks';
import { checkEmbeddedImageSize } from './imageAsset';
import { backgroundEffectOwner } from './backgroundEffects';
import { generateColorRoles, type ColorRoleToken, type ThemeBuilderConfig } from './domain';
import type { AppearanceMode } from './themeAxes';
import type { ContrastResult } from './contrast';

export const assetSections = assetKinds.map((id, index) => ({ id, label: ['Images', 'Patterns', 'BrandShapes'][index] }));

export function paintLibrary(config: ThemeBuilderConfig): PaintLibrary {
  let assets = config.assets
  for(const mode of Object.values(config.axes?.appearance??{})){
    for(const {image} of Object.values(mode.backgroundLayers??{})){
      if(!image?.startsWith('module://'))continue
      const asset=resolveAssetImage(config,image)
      if(!asset)throw Error('Unavailable module asset '+image)
      if(assets===config.assets)assets={...assets}
      assets![image]=asset
    }
  }
  return { gradients: gradientsOf(config.themes), assets };
}

export function validateBackgrounds(config: ThemeBuilderConfig) {
  const library = paintLibrary(config);
  libraryDeclarations(library, 'alma');
  for (const asset of Object.values(library.assets ?? {})) checkEmbeddedImageSize(asset.src);
  for (const appearance of Object.values(config.axes?.appearance ?? {}))
  {
    checkBackgrounds(library, appearance.backgroundLayers ?? {});
    for(const [id,source] of Object.entries(appearance.backgroundSources??{})){
      if(!config.themes.revision||!/^theme\/default\/archetypes\/(controlSurface|cardSurface)\/.+\/background$/.test(id)||
        !source||!['color','gradient'].includes(source.type)||!source.ref)throw Error('Invalid background source '+id)
      if(source.type==='gradient'&&!Object.hasOwn(library.gradients??{},gradientId(source.ref)))throw Error('Missing gradient '+source.ref)
    }
  }
}

export function backgroundCollection(config: ThemeBuilderConfig, appearances: Record<string, AppearanceMode['backgroundLayers']>): BackgroundCollection | undefined {
  const library = paintLibrary(config);
  if (!Object.keys(library.assets ?? {}).length && !Object.keys(library.gradients ?? {}).length) return;
  return { ...library, appearances: Object.fromEntries(Object.entries(appearances).map(([id, bindings]) => [id, bindings ?? {}])) };
}

export function backgroundTarget(path: string, component?: string): BackgroundTarget | undefined {
  const owner = backgroundEffectOwner(path);
  if (!owner?.startsWith('surface/')) return owner;
  const control = component ?? (path.split('/')[2] === 'control' ? path.split('/')[3] : undefined);
  return control === 'button' || control === 'input' ? owner.replace('surface', control) as BackgroundTarget : owner;
}

export function gradientPreview(surface: ThemeGradient, state: string) {
  const { idlePosition, ...style } = backgroundStyle({ gradients: { sample: surface } }, {gradient:'sample'}, undefined, state);
  return { ...style, '--alma-gradient-idle-target': idlePosition };
}

export function previewSource(config:ThemeBuilderConfig,source:import('@alma-tokens/tokens/backgrounds').BackgroundSource,state:string,colors:readonly ColorRoleToken[]){
  const item=gradientsOf(config.themes)?.[gradientId(source.ref)]
  if(!item)return
  const style=gradientPreview(item,state)
  const roles=new Map(colors.map(c=>[c.name,c.hex]))
  const stack=gradientVariant(item,state)?.layers??item.layers
  const vars=Object.fromEntries(stack.flatMap(layer=>layer.stops.map(stop=>[roleVariable(stop.color),roles.get(stop.color)])))
  return {...vars,'--preview-image':style.backgroundImage,'--preview-position':style.backgroundPosition,
    '--preview-size':style.backgroundSize,'--preview-opacity':Number(source.opacityRef?.split('/')[1]??100)/100}
}

export function previewLayers(config: ThemeBuilderConfig, appearance: string, target?: BackgroundTarget, state = 'default', colors?: readonly ColorRoleToken[]) {
  const bindings = config.axes?.appearance[appearance]?.backgroundLayers;
  if (!target || !bindings) return;
  const layers = effectiveLayers(bindings, target);
  if (!layers.gradient && !layers.image) return;
  const { idlePosition, transition, animation, ...style } = backgroundStyle(paintLibrary(config), layers, undefined, state);
  const item = layers.gradient && gradientsOf(config.themes)?.[layers.gradient];
  if (!item) return style;
  const roles = new Map((colors ?? generateColorRoles(config.colors, undefined, config.axes?.appearance[appearance]?.colorMode)).map(role => [role.name, role.hex]));
  const stack = gradientVariant(item, state)?.layers ?? item.layers;
  const variables = Object.fromEntries(stack.flatMap(layer => layer.stops.map(stop => [roleVariable(stop.color), roles.get(stop.color)])));
  return { ...style, ...variables, transition, animation, '--alma-gradient-idle-target': idlePosition };
}

export function backgroundUses(config: ThemeBuilderConfig, channel: 'gradient' | 'image', id: string) {
  return Object.values(config.axes?.appearance ?? {}).flatMap(mode =>
    [...Object.entries(mode.backgroundSources??{}).flatMap(([key,value])=>channel==='gradient'&&value.type==='gradient'&&value.ref===gradientRoot+id?[mode.label+' · '+key]:[]),
    ...Object.entries(mode.backgroundLayers ?? {}).flatMap(([key, value]) =>
      value[channel] === id ? [mode.label + ' · ' + key] : [])]);
}

/** Color-only contrast cannot certify a non-uniform paint. */
export function checkPaintContrast(checks: ContrastResult[], appearance: AppearanceMode): ContrastResult[] {
  const bindings = appearance.backgroundLayers;
  if (!appearance.backgroundSources&&(!bindings || !Object.keys(bindings).length)) return checks;
  function painted(path?: string) {
    const source=path&&backgroundSource(appearance,path)
    if(source)return source.type==='gradient'
    if(!bindings)return false
    const target = path && backgroundTarget(path);
    if (!target) return false;
    const { gradient, image } = effectiveLayers(bindings!, target);
    return (gradient && gradient !== 'none') || (image && image !== 'none');
  }
  return checks.map(check => check.mode === appearance.colorMode && check.status !== 'exempt' &&
    (painted(check.background) || painted(check.backdrop))
    ? { ...check, ratio: null, status: 'unchecked', reason: 'Review contrast across the gradient or image.' } : check);
}

/** Names may change without invalidating a binding or a published CSS variable. */
export function libraryId(name: string, fallback: string, entries: object) {
  const stem = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const base = /^[a-z]/.test(stem) && !['none','inherit','constructor','prototype'].includes(stem) ? stem : fallback;
  let id = base;
  for (let index = 2; Object.hasOwn(entries, id); index++) id = base + '-' + index;
  return id;
}
