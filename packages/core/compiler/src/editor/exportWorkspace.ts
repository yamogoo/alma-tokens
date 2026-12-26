import{exportTokenDocument,importTokenDocument,exportTokenStylesheet,exportTokenTypeScript,compositionDocumentation,exportComponentRecipes}from './tokenIo';import type{ThemeBuilderConfig}from './domain';import type {AppearanceExportOptions} from './tokenIo';import type{AppearanceModeId}from './themeAxes';
import {registryStylesheet} from './dtcg/css';
import {registryTypeScript} from './dtcg/typescript';
import {selectTokens} from './dtcg/package';
import {profileDocument,profileSheets,fullSystem,type RecipeProfile} from './dtcg/recipeCss';
import {canonicalComponentRecipes} from './dtcg/recipes';
import {assertValid} from './dtcg/validator';
import type {Registry} from './dtcg/types';
import type {FacetExclusions} from './dtcg/facets';
export const EXPORT_FORMATS=[{id:'graph',label:'Token graph',filename:'alma-token-graph.json',mime:'application/json',includes:['Canonical alias graph','Light/Dark records and density mappings','Editable configuration, component recipes and diagnostics'],detail:'Alma token graph; re-importable with editable configuration.'},{id:'css',label:'CSS',filename:'alma-tokens.css',mime:'text/css',includes:['CSS custom properties','Alias relationships','Selected themes, all density and platform scopes'],detail:'The selected appearance and density are the default context.'},{id:'scss',label:'SCSS',filename:'alma-tokens.scss',mime:'text/x-scss',includes:['CSS-compatible SCSS','Alias relationships','Selected themes, all density and platform scopes'],detail:'The selected appearance and density are the default context.'},{id:'typescript',label:'TypeScript',filename:'alma-tokens.ts',mime:'text/typescript',includes:['Public token names and CSS variables','Resolved default values','Appearance, density and platform variants','Typed public token paths'],detail:'Uses the same resolved public token registry as CSS and DTCG.'},{id:'composition',label:'Composition mappings',filename:'alma-compositions.md',mime:'text/markdown',includes:['Existing composition recipes','Semantic presentation mappings','Generated geometry aliases','Component recipe documentation'],detail:'Consumer documentation from the current composition graph.'},{id:'component-recipes',label:'Component recipes',filename:'alma-component-recipes.json',mime:'application/json',includes:['Slot styles, sizes, variants and state priorities','Geometry, appearance, typography and effect references','Materialization policies and existing component aliases'],detail:'Version 2 visual recipes with token references and rules for combining variants.'},{id:'document',label:'Document variables',filename:'alma-document-variables.json',mime:'application/json',includes:['Raw collections, modes and variables','Alias target IDs','Preserved user-owned snapshot data'],detail:'The last loaded Figma snapshot, including local raw-variable edits. Not a re-importable Alma system.'}]as const;
export type ExportFormat=typeof EXPORT_FORMATS[number]['id'];
export const EXPORT_FORMAT_OPTIONS=[{value:'dtcg-public' as const,label:'DTCG 2025.10'},{value:'figma' as const,label:'Figma · W3C tokens'},...EXPORT_FORMATS.filter(item=>item.id!=='document').map(item=>({value:item.id,label:item.label}))];
export function prepareExport(config:ThemeBuilderConfig,format:ExportFormat,mode:AppearanceModeId,density:'default'|'compact'|'comfortable',prefix?:string,options:AppearanceExportOptions={}){
 if(format==='graph')return exportTokenDocument(config,options);if(format==='composition')return compositionDocumentation(config);if(format==='component-recipes')return exportComponentRecipes(config);if(format==='document'){if(!config.documentVariables)throw new Error('No Figma document snapshot is loaded. Load the plugin document before exporting raw variables.');return JSON.stringify(config.documentVariables,null,2)}
 const selected={...config,axes:config.axes?{...config.axes,selection:{...config.axes.selection,density}}:undefined};return format==='typescript'?exportTokenTypeScript(selected,mode,prefix,options):exportTokenStylesheet(selected,mode,format,prefix,options);
}
/** Registry-backed consumer exports use the same facet selection and dependency closure. */
export function prepareSelectedExport(registry:Registry,format:ExportFormat,mode:AppearanceModeId,density:'default'|'compact'|'comfortable',prefix:string,excludedFacets:FacetExclusions,profile?:RecipeProfile):string {
 const options={prefix,excludedFacets};
 if(format==='component-recipes'){
  assertValid(registry.diagnostics);
  const artifact=canonicalComponentRecipes(registry,options,selectTokens(registry,options));
  if(!profile)return JSON.stringify(artifact,null,2);
  profileSheets(profile,registry,options);
  return JSON.stringify({...artifact,adapter:profileDocument(profile,registry,fullSystem)},null,2);
 }
 const selected={...registry,axes:{...registry.axes,appearance:{...registry.axes.appearance,default:registry.axes.appearance.contexts.includes(mode)?mode:registry.axes.appearance.default},density:{...registry.axes.density,default:density}}};
 if(format==='typescript')return registryTypeScript(selected,options);
 if(format!=='css'&&format!=='scss')throw new Error('This format requires the complete editable document.');
 return registryStylesheet(selected,options,format);
}
export function prepareImport(raw:string){const config=importTokenDocument(raw);if(config.products.length)throw new Error(`This file contains ${config.products.length} declared Product configuration(s). The current editor generates Default only; import is blocked to prevent losing Product settings. Use the full file in a compatible consumer.`);return config}
export function importSummary(before:ThemeBuilderConfig,after:ThemeBuilderConfig){return{schema:after.schemaVersion,profile:{before:before.foundations.profile,after:after.foundations.profile},palettes:{before:before.colors.sources.length,after:after.colors.sources.length},semanticSeeds:{before:before.themes.aliases.length,after:after.themes.aliases.length},customVariables:{before:before.documentVariables?.variables.length??0,after:after.documentVariables?.variables.length??0},density:after.axes?.selection.density,modes:Object.values(after.axes?.appearance??{}).map(mode=>mode.label),strategy:'replace' as const}}
