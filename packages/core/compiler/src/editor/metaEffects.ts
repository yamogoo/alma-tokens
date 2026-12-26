import {channelAllowed,resolveStates} from './projectInteraction';
import { ALMA_INTERACTION_STATES, extendedRoleTokenPath, type InteractionState, type ThemeBuilderConfig, type ThemeMode } from './domain';
import { ELEVATION_DEPTH_REFERENCES, elevationDepthPath } from './elevation';
import { validMetaName } from './keyColorReference';
import {intentDefinitions} from './intentPolicy'
import {LEGACY_COLOR_TREATMENTS} from '@alma-tokens/tokens/recipe-facets'
import { CONTROL_SURFACE_ROOT,SURFACE_MODEL_ROOT, SURFACE_INTENTS, COLOR_TREATMENTS, PROMINENCES, semanticAxes } from '../semanticPath';

export const effectTypes = ['shadow', 'glow', 'blur'] as const;
export type EffectType = typeof effectTypes[number];
export type EffectParameters = { x: number; y: number; blur: number; spread: number; opacity: number; color: string };
export type MetaEffect = {
  label: string;
  type: EffectType;
  light: EffectParameters;
  dark: EffectParameters;
  /** The built-in shadows use multiples of the existing depth and inherit its shadow color. */
  level?: string;
};
export type EffectBindings = Partial<Record<InteractionState, Partial<Record<ThemeMode, string>>>>;
export const effectRoot = 'theme/default/meta/effects/';
const levels = Object.keys(ELEVATION_DEPTH_REFERENCES);
export const elevationEffect = (level: string) => 'shadow/elevation-' + level;
export function createEffect(type: EffectType, label: string, color = 'neutral/900', level?: string): MetaEffect {
  const params = {x: 0, y: level ? 1 : type === 'shadow' ? 4 : 0, blur: level ? 3 : 12, spread: 0,
    color, opacity: level ? 100 : type === 'glow' ? 48 : 24};
  return {type, label, light: {...params}, dark: {...params}, ...(level ? {level} : {})};
}
export function metaEffects(config: ThemeBuilderConfig): Record<string, MetaEffect> {
  const defaults = levels.map(level => [elevationEffect(level), createEffect('shadow', 'Elevation ' + level, '', level)]);
  return {...Object.fromEntries(defaults), ...config.themes.default?.meta?.effects};
}
export function saveEffect(config: ThemeBuilderConfig, key: string, effect: MetaEffect) {
  const meta = (config.themes.default ??= {}).meta ??= {};
  (meta.effects ??= {})[key] = effect;
}
export function effectReference(bindings: EffectBindings | undefined, state: InteractionState, mode: ThemeMode, fallback = 'none') {
  return bindings?.[state]?.[mode] ?? bindings?.default?.[mode] ?? fallback;
}
export function effectInUse(config: ThemeBuilderConfig, key: string) {
  const theme = config.themes.default;
  if(config.settings?.interaction?.targets.some(t=>Object.values(t.overrides.cells??{}).some(pair=>pair.light===key||pair.dark===key)))return true;
  return [...Object.values(theme?.surfaceEffects ?? {}), ...Object.values(theme?.elevationEffects ?? {}),
    ...config.themes.extended.roles.map(role => role.effect)].some(bindings =>
      Object.values(bindings ?? {}).some(pair => pair.light === key || pair.dark === key));
}

/** Keep the public inventory of unedited projects unchanged. */
export function hasAuthoredEffects(config: ThemeBuilderConfig) {
  const theme = config.themes.default;
  return !!Object.keys(theme?.meta?.effects ?? {}).length ||
    !!Object.keys(theme?.surfaceEffects ?? {}).length ||
    Object.values(theme?.elevationEffects ?? {}).some(bindings=>Object.keys(bindings).length>0) ||
    config.themes.extended.roles.some(role=>role.channels.some(k=>k==='effect'||k.startsWith('effect-')));
}

export function effectCollection(config: ThemeBuilderConfig, colors?: readonly {name:string}[]) {
  const library = metaEffects(config);
  const roles = colors && new Set(colors.map(c => c.name));
  for (const [key, effect] of Object.entries(library)) {
    const [type, name, extra] = key.split('/');
    if (!validMetaName(name) || extra !== undefined || type !== effect.type || !effectTypes.includes(effect.type) ||
      typeof effect.label !== 'string' || !effect.label.trim() ||
      (effect.level !== undefined && (!levels.includes(effect.level) || key !== elevationEffect(effect.level)))) throw Error('Invalid Meta effect ' + key);
    for (const p of [effect.light, effect.dark]) {
      if (!p || ![p.x,p.y,p.blur,p.spread,p.opacity].every(Number.isFinite) || p.blur < 0 || p.opacity < 0 || p.opacity > 100 ||
        (!effect.level && effect.type !== 'blur' && roles && !roles.has(p.color))) throw Error('Invalid parameters for ' + key);
    }
  }
  const tokens: Record<string, Record<ThemeMode,string>> = {};
  const project=config.settings?.interaction;
  const allowed=resolveStates(project,'Effect',ALMA_INTERACTION_STATES).shared;
  const enabled=project?.targets.filter(t=>t.enabled);
  const cells=enabled?.length===1?enabled[0].overrides.cells:undefined;
  const add = (path: string, bindings: EffectBindings | undefined, state: InteractionState, fallback?: string) => {
    const read = (mode: ThemeMode) => {
      const scoped=cells?.[path]?.[mode];
      const parent=cells?.[path.replace('/state/'+state+'/effect','/state/default/effect').replace(new RegExp('/(effect(?:-[a-z0-9-]+)?)/'+state+'$'),'/$1/default')]?.[mode];
      const base=parent==='inherit'?undefined:parent;
      const key=scoped&&scoped!=='inherit'?scoped:
       state!=='default'&&(scoped==='inherit'||bindings?.[state]?.[mode]===undefined)?base??effectReference(bindings,'default',mode,fallback):
       effectReference(bindings,state,mode,fallback);
      if (key === 'none' && !fallback) return key;
      if (!Object.hasOwn(library,key) || (fallback && library[key].type !== 'shadow')) throw Error('Invalid effect reference at ' + path);
      return effectRoot + key;
    };
    if (Object.hasOwn(tokens,path)) throw Error('Duplicate effect path ' + path);
    const pair={light:read('light'),dark:read('dark')};
    if(fallback||allowed.includes(state)&&channelAllowed(project,'effect'))tokens[path]=pair;
  };
  for (const level of levels) add('theme/default/archetypes/elevation/'+level+'/effect',
    config.themes.default?.elevationEffects?.[level], 'default', elevationEffect(level));
  for (const [path,bindings] of Object.entries(config.themes.default?.surfaceEffects ?? {})) {
    const {intent,treatment,prominence} = semanticAxes(path);
    if(config.themes.revision){
      const levels=config.themes.revision.prominence?.enabled
      const active=intentDefinitions(config,'controlSurface').some(row=>row.active&&row.name===intent)
      const expected=CONTROL_SURFACE_ROOT+'/intent/'+intent+'/treatment/'+treatment+(levels?'/prominence/'+prominence:'')
      if(!active||!COLOR_TREATMENTS.some(t=>t===treatment)||levels&&!['low','high'].includes(prominence)||path!==expected)
        throw Error('Invalid ControlSurface effect path '+path)
    }else if (!SURFACE_INTENTS.some(i=>i===intent) || !LEGACY_COLOR_TREATMENTS.some(t=>t===treatment) || !PROMINENCES.some(p=>p===prominence) ||
        path !== `${SURFACE_MODEL_ROOT}/intent/${intent}/treatment/${treatment}/prominence/${prominence}`) throw Error('Invalid Surface effect path ' + path);
    for (const state of ALMA_INTERACTION_STATES) add(path+'/state/'+state+'/effect',bindings,state);
  }
  for (const role of config.themes.extended.roles) for(const key of role.channels){
    if(key!=='effect'&&!key.startsWith('effect-'))continue
    const value=key==='effect'?role.effect:role.channelEffects?.[key]
    if (role.interactive) for (const state of ALMA_INTERACTION_STATES) add(extendedRoleTokenPath(role,key,state),value,state);
    else add(extendedRoleTokenPath(role,key),value,'default');
  }
  return {version:1 as const, library, tokens};
}
export type EffectCollection = ReturnType<typeof effectCollection>;

type Resolve = (id: string) => string | number | undefined;
export function effectStyle(effect: MetaEffect | undefined, mode: ThemeMode, resolve: Resolve) {
  if (!effect) return {};
  const p = effect[mode];
  if (effect.type === 'blur') return {filter: 'blur('+p.blur+'px)'};
  const depth = effect.level ? resolve(elevationDepthPath(effect.level)) : 1;
  const color = resolve(effect.level ? 'theme/default/archetypes/elevation/'+effect.level+'/background' : 'colors/roles/'+p.color);
  if (!depth || !color) return {};
  const length = (n: number) => typeof depth === 'number' ? n * depth + 'px' : `calc(${depth} * ${n})`;
  const paint = p.opacity === 100 ? color : `color-mix(in srgb, ${color} ${p.opacity}%, transparent)`;
  const offset = effect.type === 'glow' ? '0 0' : length(p.x)+' '+length(p.y);
  return {boxShadow: [offset,length(p.blur),length(p.spread),paint].join(' ')};
}

export function effectDeclarations(collection: EffectCollection, mode: ThemeMode, prefix: string, resolve: Resolve) {
  const result = new Map<string,string>();
  const root = '--'+prefix+'-effect-';
  const slug = (id:string) => id.replaceAll('/','-').toLowerCase();
  const base = (key:string) => root+'meta-'+slug(key);
  for (const [key,effect] of Object.entries(collection.library)) {
    const style = effectStyle(effect,mode,resolve);
    if (style.boxShadow) result.set(base(key)+'-shadow',style.boxShadow);
    if (style.filter) result.set(base(key)+'-filter',style.filter);
  }
  for (const [path,refs] of Object.entries(collection.tokens)) {
    const key = refs[mode] === 'none' ? undefined : refs[mode].slice(effectRoot.length);
    const axes = semanticAxes(path);
    const name = root+(path.startsWith(SURFACE_MODEL_ROOT+'/')
      ? ['surface',axes.intent,axes.treatment,axes.prominence,axes.state].join('-').toLowerCase()
      : slug(path.replace(/^theme\/default\/archetypes\//,'').replace(/^themes\/extends\//,'extension/').replace(/\/effect(\/[^/]+)?$/,'$1')));
    for (const part of ['shadow','filter']) {
      const source = key ? base(key)+'-'+part : '';
      if (result.has(name+'-'+part)) throw Error('Duplicate CSS effect name '+name);
      result.set(name+'-'+part, result.has(source) ? 'var('+source+')' : 'none');
    }
  }
  return result;
}
