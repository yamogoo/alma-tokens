import type {PublicTokenCategory,PublicTokenFamily} from '@alma-tokens/core-tokens/public-naming';
import type {generateTokenDocument,AppearanceExportOptions} from '../tokenIo';
import type {ComponentRecipeRecord} from '../componentRecipes';
import type {FacetExclusions} from './facets';

/** DTCG types are the normative 2025.10 vocabulary; opaque strings are not tokens. */
export type TokenType = import('@alma-tokens/core-tokens').DtcgType;
export type Layer = 'primitive'|'semantic'|'archetype'|'component'|'product';
export const LAYERS: readonly Layer[] = ['primitive','semantic','archetype','component','product'];
export type Category = PublicTokenCategory;
export type Family = PublicTokenFamily;
export interface TokenMetadata {
 id: string; sourcePath: string; owner: string; product?: string;
 layer: Layer; category: Category; family: Family; property: string;
 semanticRole?: string[]; archetype?: string; component?: string;
 intent?: string; treatment?: string; prominence?: string; state?: string;
 size?: string; polarity?:string; mode?:string; density?: string; viewport?: string; themeContext?: string;
 aliasTarget?: string; provenance: string; legacyIds?: string[];
}
export interface AliasValue { alias: string; property?: string[] }
export interface SourceToken { semanticType?: import('@alma-tokens/core-tokens').TokenTypeId; metadata: TokenMetadata; type: TokenType; value: unknown; variants?: Record<string,Record<string,unknown>>; extensions?: Record<string,unknown> }
export interface Registry {
 responsive?:Record<string,import('./recipes').ResponsiveRecipe>
 channels?:Record<string,ReturnType<typeof import('../namedChannels').channelInventory> extends Map<string,infer T>?T:never>;
 surfaceContracts?:ReturnType<typeof import('../surfaceContract').surfaceContracts>;
 borderContracts?:ReturnType<typeof import('../borderPattern').borderContracts>;
 interaction?: import('../projectInteraction').Interaction;
 effects?: import('../metaEffects').EffectCollection;
    recipeOverrides?: import('../recipeStyles').RecipeOverrides;
 surfaceMaterials?: import('@alma-tokens/tokens/materials').MaterialConfig;
 backgrounds?: import('@alma-tokens/tokens/backgrounds').BackgroundCollection;
 tokens: SourceToken[]; componentRecipes?:ComponentRecipeRecord[]; appearanceContexts?:Record<string,ReturnType<typeof generateTokenDocument>['appearanceContext'] & {sourceAppearance?:string;minimumContrast?:number}>; axes: Record<string,{default:string; contexts:string[]}>;
 coreVersion: number; profile: {id:string;version:number}; breakpoints: Record<string,number>;
 diagnostics: Diagnostic[];
}
export interface Diagnostic { severity:'error'|'warning'|'info'; code:string; id:string; sourcePath?:string; path?:string; message:string; correction:string }
export interface Token { $type:TokenType; $value:unknown; $description?:string; $extensions?:Record<string,unknown> }
export interface Document { [key:string]: unknown }
export interface Reference { $ref:string }
export interface SetDefinition { sources: Array<Document|Reference>; description?:string }
export interface Modifier { contexts: Record<string,Array<Document|Reference>>; default?:string; description?:string }
export interface Resolver { version:'2025.10'; $schema:string; sets:Record<string,SetDefinition>; modifiers:Record<string,Modifier>; resolutionOrder:Reference[] }
export interface NamingOptions { prefix:string; productPrefixes?:Record<string,string> }
export interface ExportOptions extends NamingOptions,AppearanceExportOptions { excludedFacets?:FacetExclusions; layers?:Layer[]; product?:string; aliasPolicy?:'preserve'|'resolve'; context?:Record<string,string>; timestamp?:string }
export const EXTENSION='org.alma';
export const isObject=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export const isAlias=(value:unknown):value is AliasValue=>isObject(value)&&typeof value.alias==='string';
export const alias=(id:string,property?:string[]):AliasValue=>({alias:id,...property?{property}:{}});
export const dimension=(value:number)=>({value,unit:'px' as const});
export class ExportError extends Error { constructor(public diagnostics:Diagnostic[]){super(diagnostics.slice(0,12).map(d=>`${d.id}${d.path?` → ${d.path}`:''}: ${d.message} ${d.correction}`).join('\n')+(diagnostics.length>12?`\n${diagnostics.length-12} additional diagnostics in the report.`:''));this.name='DtcgExportError';} }
export function fail(code:string,id:string,message:string,correction:string,path?:string):never {throw new ExportError([{severity:'error',code,id,path,message,correction}]);}
