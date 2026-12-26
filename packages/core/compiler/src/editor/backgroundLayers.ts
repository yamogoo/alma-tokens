import {
  assetKinds, backgroundStyle, gradientVariant, roleVariable, checkBackgrounds, effectiveLayers, libraryDeclarations,
  type ThemeGradient, type BackgroundCollection, type BackgroundTarget, type PaintLibrary,
} from '@alma-tokens/tokens/backgrounds';
import { checkEmbeddedImageSize } from './imageAsset';
import { backgroundEffectOwner } from './backgroundEffects';
import { generateColorRoles, type ColorRoleToken, type ThemeBuilderConfig } from './domain';
import type { AppearanceMode } from './themeAxes';
import type { ContrastResult } from './contrast';

export const assetSections = assetKinds.map((id, index) => ({ id, label: ['Images', 'Patterns', 'BrandShapes'][index] }));

export function paintLibrary(config: ThemeBuilderConfig): PaintLibrary {
  return { gradients: config.themes.gradients, assets: config.assets };
}

export function validateBackgrounds(config: ThemeBuilderConfig) {
  const library = paintLibrary(config);
  libraryDeclarations(library, 'alma');
  for (const asset of Object.values(library.assets ?? {})) checkEmbeddedImageSize(asset.src);
  for (const appearance of Object.values(config.axes?.appearance ?? {}))
    checkBackgrounds(library, appearance.backgroundLayers ?? {});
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

export function previewLayers(config: ThemeBuilderConfig, appearance: string, target?: BackgroundTarget, state = 'default', colors?: readonly ColorRoleToken[]) {
  const bindings = config.axes?.appearance[appearance]?.backgroundLayers;
  if (!target || !bindings) return;
  const layers = effectiveLayers(bindings, target);
  if (!layers.gradient && !layers.image) return;
  const { idlePosition, transition, animation, ...style } = backgroundStyle(paintLibrary(config), layers, undefined, state);
  const item = layers.gradient && config.themes.gradients?.[layers.gradient];
  if (!item) return style;
  const roles = new Map((colors ?? generateColorRoles(config.colors, undefined, config.axes?.appearance[appearance]?.colorMode)).map(role => [role.name, role.hex]));
  const stack = gradientVariant(item, state)?.layers ?? item.layers;
  const variables = Object.fromEntries(stack.flatMap(layer => layer.stops.map(stop => [roleVariable(stop.color), roles.get(stop.color)])));
  return { ...style, ...variables, transition, animation, '--alma-gradient-idle-target': idlePosition };
}

export function backgroundUses(config: ThemeBuilderConfig, channel: 'gradient' | 'image', id: string) {
  return Object.values(config.axes?.appearance ?? {}).flatMap(mode =>
    Object.entries(mode.backgroundLayers ?? {}).flatMap(([key, value]) =>
      value[channel] === id ? [mode.label + ' · ' + key] : []));
}

/** Color-only contrast cannot certify a non-uniform paint. */
export function checkPaintContrast(checks: ContrastResult[], appearance: AppearanceMode): ContrastResult[] {
  const bindings = appearance.backgroundLayers;
  if (!bindings || !Object.keys(bindings).length) return checks;
  function painted(path?: string) {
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
