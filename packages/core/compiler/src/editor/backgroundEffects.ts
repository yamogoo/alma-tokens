import {backgroundSource} from './gradientRegistry'
import {backgroundOwners, backgroundEffectId} from '@alma-tokens/tokens/backgrounds';
import {generateFoundations} from './foundationGeneration';
import {createColorMaterializer} from '../colorMaterialization';
import {semanticAxes} from '../semanticPath';
import type {ColorToken, FoundationToken, ResolvedAlias, ThemeBuilderConfig, ThemeMode} from './domain';
import type {AppearanceMode} from './themeAxes';
import {appearancePath, type SemanticOpacityToken} from './tokenArchitecture';

export { defaultBackgrounds, backgroundEffectId, type BackgroundAppearance } from '@alma-tokens/tokens/backgrounds';
export const BACKGROUND_EFFECT_OWNERS = backgroundOwners;
export type BackgroundEffectOwner = typeof BACKGROUND_EFFECT_OWNERS[number];

export function backgroundEffectOwner(path: string): BackgroundEffectOwner | undefined {
  const [, , kind, owner] = path.split('/');
  const surface = owner === 'controlSurface' || kind === 'models' && owner === 'surface' || kind === 'control' && ['button','input'].includes(owner);
  const legacyOwner=owner==='cardSurface'?'card':owner==='dialog'?'modal':owner==='notification'?'message':owner==='handle'?'thumb':owner;
  const key = surface ? `surface/${semanticAxes(path).treatment ?? 'solid'}` : ['archetypes','composed'].includes(kind) ? legacyOwner : undefined;
  return BACKGROUND_EFFECT_OWNERS.find(value => value === key);
}
export const backgroundEffectCssName = (owner: BackgroundEffectOwner, prefix = 'alma') => `--${prefix}-${backgroundEffectId(owner).replaceAll('/', '-')}`;

/** Keep the effect inventory identical in every appearance, including those without blur. */
export function backgroundEffectTokens(appearance: AppearanceMode,revision?:ThemeBuilderConfig['themes']['revision']) {
  return BACKGROUND_EFFECT_OWNERS.filter(owner=>revision||owner!=='surface/outline').map(owner => {
    const id = backgroundEffectId(owner);
    const reference = appearance.backgrounds?.[id]?.blur;
    return reference === undefined ? {id, value: 0} : {id, reference};
  });
}

/** Older projects could select any sizing slot. Preserve custom radii without rounding. */
export function migrateBackgroundBlur(config: ThemeBuilderConfig) {
  let foundations: FoundationToken[] | undefined;
  for (const appearance of Object.values(config.axes?.appearance ?? {})) {
    for (const effect of Object.values(appearance.backgrounds ?? {})) {
      if (!effect.blur?.startsWith('sizing/')) continue;
      foundations ??= generateFoundations(config.foundations);
      const radius = foundations.find(token => token.name === effect.blur)?.value;
      if (radius === 0) {
        delete effect.blur;
        continue;
      }
      const match = foundations.find(token => token.kind === 'blur' && token.value === radius);
      if (match) effect.blur = match.name;
    }
  }
}

export function backgroundOpacityReference(appearance: AppearanceMode, owner: BackgroundEffectOwner, foundations: FoundationToken[]): string | undefined {
  const requested = appearance.backgrounds?.[backgroundEffectId(owner)]?.opacity;
  if (!requested) return;
  const ceiling = Number(requested.split('/').at(-1)) / 100;
  if (!/^opacity\/\d+$/.test(requested) || !Number.isFinite(ceiling) || ceiling < 0 || ceiling > 1) throw new Error(`Invalid background opacity ${requested}`);
  return foundations.filter(token => token.kind === 'opacity' && token.value <= ceiling).sort((a,b) => b.value-a.value)[0]?.name;
}

/** Apply an appearance-local alpha ceiling to plane backgrounds, preserving more transparent states and inherited aliases. */
export function applyBackgroundAppearance(theme: ResolvedAlias[], appearance: AppearanceMode, foundations: FoundationToken[], colors: ColorToken[], opacity: SemanticOpacityToken[], revision?:ThemeBuilderConfig["themes"]["revision"]): ResolvedAlias[] {
  if (!revision && (!appearance.backgrounds || !Object.values(appearance.backgrounds).some(value => value.opacity))) return theme;
  const mode: ThemeMode = appearance.colorMode;
  const output = theme.map(token => ({...token, id: appearancePath(token)}));
  const byPath = new Map(output.map(token => [token.id,token]));
  for(const path of Object.keys(appearance.backgroundSources??{})){
    if(!byPath.has(path)||!path.endsWith('/background'))throw Error('Unavailable background coordinate '+path)
  }
  for(const token of output){
    const source=backgroundSource(appearance,token.id)
    if(!source)continue
    token.backgroundSource=source
    if(source.type==='color'){
      const opacityRef=source.opacityRef??token[`${mode}OpacityRef`]
      token[mode]=source.ref
      token[`${mode}ColorValue`]=opacityRef?{colorRef:source.ref,opacityRef}:undefined
      token[`${mode}OpacityRef`]=opacityRef
      token[`${mode}Origin`]='user'
      token[`${mode}Hex`]=colors.find(c=>c.name===source.ref)?.hex??byPath.get(source.ref)?.[`${mode}Hex`]
    }else if(source.type!=='gradient')throw Error('Invalid background source type')
  }
  const materializer = createColorMaterializer(output,colors,foundations,opacity);
  for(const token of output)if(token.backgroundSource?.opacityRef)materializer.resolveOpacityRatio(token.backgroundSource.opacityRef)
  const processed = new Set<string>();
  const ref = (token: ResolvedAlias) => token[`${mode}ColorValue`]?.colorRef ?? token[mode];
  function apply(path: string) {
    const token = byPath.get(path);
    if (!token || processed.has(path)) return;
    processed.add(path);
    apply(ref(token));
    const owner = path.endsWith('/background') ? backgroundEffectOwner(path) : undefined;
    if (!owner) return;
    const intent=semanticAxes(path).intent;
    const action=revision && owner.startsWith('surface/') && intent==='action';
    const local=appearance.backgrounds?.[backgroundEffectId(owner)]?.intentOpacity?.action;
    let opacityRef = backgroundOpacityReference(appearance,owner,foundations);
    if(action){
      const declared=local ?? revision.actionBackgroundLimit?.[mode] ?? 'opacity/48';
      const limit=foundations.find(token=>token.kind==='opacity'&&token.name===declared);
      if(!limit)throw Error('Unknown action opacity limit '+declared);
      if(!opacityRef || limit.value < materializer.resolveOpacityRatio(opacityRef))opacityRef=declared;
    }
    if(token.backgroundSource?.type==='gradient'){
      const requested=token.backgroundSource.opacityRef??token[`${mode}OpacityRef`]??'opacity/100'
      token.backgroundSource={...token.backgroundSource,opacityRef:opacityRef&&materializer.resolveOpacityRatio(opacityRef)<materializer.resolveOpacityRatio(requested)?opacityRef:requested}
    }
    if (!opacityRef) return;
    const limit = materializer.resolveOpacityRatio(opacityRef);
    if (materializer.resolve(path,mode).a <= limit) return;
    // A direct reference to an already translucent color would multiply alpha.
    // Keep its palette source when overriding the inherited opacity ceiling.
    let colorRef = ref(token);
    while (materializer.resolve(colorRef,mode).a < 1 && byPath.has(colorRef)) colorRef = ref(byPath.get(colorRef)!);
    token[mode] = colorRef;
    token[`${mode}ColorValue`] = {colorRef,opacityRef};
    token[`${mode}OpacityRef`] = opacityRef;
    token[`${mode}AlphaRef`] = opacityRef;
    token[`${mode}Alpha`] = limit;
    delete token[`${mode}Materialized`];
  }
  for (const token of output) apply(token.id);
  return output;
}

export function backgroundBlur(config: ThemeBuilderConfig, appearance: string, owner: BackgroundEffectOwner, foundations: FoundationToken[]): number {
  const reference = config.axes?.appearance[appearance]?.backgrounds?.[backgroundEffectId(owner)]?.blur;
  if (reference === undefined) return 0;
  const value = foundations.find(token => token.name === reference && (token.kind === 'blur' || token.kind === 'sizing'))?.value;
  if (value === undefined || !Number.isFinite(value) || value < 0) throw new Error(`Invalid backdrop blur reference ${reference}`);
  return value;
}
