import { themeTypography } from './themeGeometry';
import {readingProfile} from './typographyMigration'
import { densityReference } from '@alma-tokens/core-tokens/product';
import {getAlmaFoundationProfile} from '@alma-tokens/foundations';
import {foundationPlatform} from './sizingMigration';
import {geometryModelPath} from "../semanticPath";
import type {FoundationProfileId,SemanticAlias,ThemeDimensionConfig,ThemeBuilderConfig,PlatformConstraintToken,ThemeContractToken} from "./domain";
import {defaultBackgrounds, type BackgroundAppearance} from './backgroundEffects';
import {resolveLayoutRelationships} from "./archetypeRelationships";

export type AppearanceModeId=string;
export type DensityModeId="compact"|"default"|"comfortable";
export type PlatformModeId="web"|"desktop"|"mobile"|"hmi";
export interface AppearanceMode {backgroundSources?:Record<string,import('@alma-tokens/tokens/backgrounds').BackgroundSource>;id:AppearanceModeId;label:string;colorMode:"light"|"dark";colorOverrides:Record<string,string>; backgrounds?:Record<string,BackgroundAppearance>; backgroundLayers?:import('@alma-tokens/tokens/backgrounds').BackgroundBindings; inherits?:"light"|"dark";typographyOverrides?:Partial<Pick<ThemeBuilderConfig["typography"],"sansFont"|"displayFont"|"monoFont"|"baseSize"|"lineHeightMode">>}
export interface ThemeConfiguration {platform:PlatformModeId;appearance:AppearanceModeId;density:DensityModeId}
export interface ThemeAxes {selection:ThemeConfiguration;appearance:Record<string,AppearanceMode>;density:Record<DensityModeId,ThemeDimensionConfig>;platform:Record<PlatformModeId,{minTargetSize:number}>;presets:Array<{id:string;label:string;selection:ThemeConfiguration}>}
export interface ResolvedThemeAxes {context:ThemeConfiguration;aliases:SemanticAlias[];dimensions:ThemeDimensionConfig;platform:PlatformConstraintToken[];typography:ThemeBuilderConfig["typography"]}

const clone=<T>(value:T):T=>JSON.parse(JSON.stringify(value)) as T;
/** Numeric density offsets are bounded by the selected Foundation profile. */
export function foundationReferenceMaxima(profile:FoundationProfileId='desktop'):Record<string,number>{
 const {modules}=getAlmaFoundationProfile(foundationPlatform(profile));
 const maxima:Record<string,number>={};
 for(const family of ['spacing','sizing','radius','strokeWidth']){
  maxima[family]=Math.max(...(modules[family]??[]).map(path=>Number(path.split('/').at(-1))).filter(Number.isFinite));
 }
 return maxima;
}
export const remapFoundationReference = (reference: string, delta: -1 | 0 | 1, maxima = foundationReferenceMaxima()) =>
  densityReference(reference,delta,maxima);
const remap=(source:ThemeDimensionConfig,delta:-1|0|1,profile:FoundationProfileId):ThemeDimensionConfig=>{
 const maxima=foundationReferenceMaxima(profile);
 const shift=(value:unknown):unknown=>typeof value==="string"?remapFoundationReference(value,delta,maxima):value&&typeof value==="object"?Object.fromEntries(Object.entries(value).map(([key,nested])=>[key,shift(nested)])):value;
 return shift(clone(source)) as ThemeDimensionConfig;
};

/** Migrate the former generated contrast contexts to their source modes. */
export function normalizeThemeAppearances(axes: ThemeAxes): ThemeAxes {
 const baseAppearance = (id: string) => id === 'light-contrast' ? 'light' : id === 'dark-contrast' ? 'dark' : id;
 const frostIds = ['alma-frost-light','alma-frost-dark'];
 if (frostIds.every(id => Object.hasOwn(axes.appearance,id))
  && Object.keys(axes.appearance).every(id => baseAppearance(id) === id)
  && baseAppearance(axes.selection.appearance) === axes.selection.appearance
  && axes.presets.every(preset => baseAppearance(preset.selection.appearance) === preset.selection.appearance)) return axes;
 const appearance = Object.fromEntries(Object.entries(axes.appearance).filter(([id]) => baseAppearance(id) === id));
 for (const colorMode of ['light','dark'] as const) {
  const id = `alma-frost-${colorMode}`;
  appearance[id] ??= {id,label:`AlmaFrost · ${colorMode === 'light' ? 'Light' : 'Dark'}`,colorMode,inherits:colorMode,colorOverrides:{},backgrounds:defaultBackgrounds('alma-frost')};
 }
 const selection = {...axes.selection, appearance: baseAppearance(axes.selection.appearance)};
 const presets = axes.presets.map(preset => ({...preset, selection: {...preset.selection, appearance: baseAppearance(preset.selection.appearance)}}));
 return {...axes, appearance, selection, presets};
}

export function createThemeAxes(dimensions:ThemeDimensionConfig,profile:FoundationProfileId="web"):ThemeAxes{return normalizeThemeAppearances({selection:{platform:"desktop",appearance:"light",density:"default"},appearance:{light:{id:"light",label:"Light",colorMode:"light",colorOverrides:{}},dark:{id:"dark",label:"Dark",colorMode:"dark",colorOverrides:{}}},density:{compact:remap(dimensions,-1,profile),default:clone(dimensions),comfortable:remap(dimensions,1,profile)},platform:{web:{minTargetSize:44},desktop:{minTargetSize:32},mobile:{minTargetSize:44},hmi:{minTargetSize:56}},presets:[{id:"web-light",label:"Web Light",selection:{platform:"web",appearance:"light",density:"default"}},{id:"hmi-dark",label:"HMI Dark",selection:{platform:"hmi",appearance:"dark",density:"default"}}]})}

export function resolveThemeAxes(config:ThemeBuilderConfig,axes:ThemeAxes,aliases:SemanticAlias[]):ResolvedThemeAxes{
 axes=normalizeThemeAppearances(axes);
 const context=axes.selection,appearance=axes.appearance[context.appearance];
 if(!appearance)throw new Error(`Unknown appearance context ${context.appearance}`);
 const base=appearance.inherits?axes.appearance[appearance.inherits]:undefined;
 const colorOverrides={...base?.colorOverrides,...appearance.colorOverrides};
 const foundation={...config.typography,...base?.typographyOverrides,...appearance.typographyOverrides,
   ...(config.themes.revision?{semanticScale:1 as const,readingProfile:readingProfile(config)}:{})};
 const geometry=config.themes.default?.geometry;
 const typography=geometry?themeTypography(foundation,[{id:'default',geometry}]).effective:foundation;
 const source=clone(axes.density[context.density]),dimensions=config.relationships?resolveLayoutRelationships(source,config.relationships,context.density):source;
 return{context,aliases:aliases.map(alias=>({...alias,[appearance.colorMode]:colorOverrides[alias.id]??alias[appearance.colorMode],[`${appearance.colorMode}Origin`]:colorOverrides[alias.id]!==undefined?"user":alias[`${appearance.colorMode}Origin`]})),dimensions,platform:[{id:"platform/interaction/minTargetSize",type:"number",value:axes.platform[context.platform].minTargetSize}],typography};
}

export function applyConfigurationPreset(axes:ThemeAxes,presetId:string):void{const preset=axes.presets.find(item=>item.id===presetId);if(preset)axes.selection={...preset.selection}}
export function densityContractTokens(tokens:ThemeContractToken[],dimensions:ThemeDimensionConfig):ThemeContractToken[]{return tokens.map(token=>{if(token.id.startsWith("component/default/archetypes/card/"))return token;const marker="component/default/archetypes/";if(!token.id.startsWith(marker))return token;const reference=geometryModelPath(token.id.slice(marker.length)).split("/").reduce<unknown>((value,key)=>value&&typeof value==="object"?(value as Record<string,unknown>)[key]:undefined,dimensions);return typeof reference==="string"?{...token,reference}:token})}
export function migrateThemeAxesDimensions(axes:ThemeAxes,fallback:ThemeDimensionConfig,profile:FoundationProfileId="web"):void{for(const densityId of["compact","default","comfortable"]as const){const current=axes.density[densityId] as Partial<ThemeDimensionConfig>&{container?:ThemeDimensionConfig["card"]};const replacement=remap(fallback,densityId==="compact"?-1:densityId==="comfortable"?1:0,profile);for(const key of Object.keys(replacement)as Array<keyof ThemeDimensionConfig>)if(current[key])Object.assign(replacement,{[key]:clone(current[key])});if(current.container)replacement.card=clone(current.container);axes.density[densityId]=replacement}}
