import packageInfo from '../../../package.json';
import type {ThemeBuilderConfig} from '../domain';
import {readRegistry} from './registry';
import {resolveNames,PUBLIC_NAMING_VERSION} from './naming';
import {EXTENSION,LAYERS,ExportError,fail,isObject,isAlias,type SourceToken,type TokenMetadata,type Token,type Document,type ExportOptions,type Registry,type Resolver,type Diagnostic} from './types';
import {serializeToken,put,stableJson,flatten,resolveGraph,resolvedDocument} from './graph';
import {assertValid,validateDocument,validateResolverStructure} from './validator';
import {resolveSources,contextCombinations} from './resolver';
import {sha256,zipFiles} from './zip';
import type {ComponentRecipeDocument} from '../componentRecipes';
import {COMPONENT_RECIPES_FILE,COMPONENT_RECIPES_EXTENSION,recipeDependencyIds,publicComponentRecipes} from './recipes';
import {requestedToken} from './facets';

export const EXPORT_SCHEMA_VERSION='2.1.0';
/** Contexts are case-sensitive inputs, not public name segments. Encode UTF-8
 * outside lowercase filename characters without collapsing distinct contexts. */
function fileSegment(value:string):string{return Array.from(new TextEncoder().encode(value),byte=>byte>=97&&byte<=122||byte>=48&&byte<=57||byte===45||byte===95?String.fromCharCode(byte):'%'+byte.toString(16).padStart(2,'0')).join('');}
import {tokenClosure} from './tokenClosure';
export function selectTokens(registry:Registry,options:ExportOptions):SourceToken[]{
 const available=registry.tokens.filter(token=>!token.metadata.product||!options.product||options.product==='all'||token.metadata.product===options.product);
 return tokenClosure(registry,options,recipeDependencyIds(registry,options,available));
}
function valueAt(t:SourceToken,context:Record<string,string>,axes:Registry['axes']):unknown {
 let value=t.value;for(const axis of ['density','platform','viewport','appearance']){const selected=context[axis]??axes[axis]?.default;const variants=t.variants?.[axis];if(variants&&selected!==undefined){if(!Object.hasOwn(variants,selected))fail('token-context',t.metadata.id,`Missing ${axis}:${selected} value.`,'Provide every declared source context.');value=variants[selected];}}return value;
}
export interface PreparedPackage {
 registry:Registry; tokens:SourceToken[]; names:ReturnType<typeof resolveNames>;
 files:Record<string,Document>; resolver:Resolver; diagnostics:Diagnostic[]; componentRecipes?:ComponentRecipeDocument;
 counts:{total:number;layers:Record<string,number>;categories:Record<string,number>};
}
/** Pure package planning: no downloads, persistence, Figma writes, or clock reads. */
export function preparePackage(config:ThemeBuilderConfig,options:ExportOptions):PreparedPackage {
 return prepareRegistry(readRegistry(config,'oklch',options),options);
}
/** Explicit metadata entry point for external/profile registries; no path-based ownership inference. */
export function prepareRegistry(registry:Registry,options:ExportOptions):PreparedPackage {
 assertValid(registry.diagnostics);
 // A geometry-only registry has no paint library or color dependencies to publish.
 if((registry.backgrounds||registry.effects) && !registry.tokens.some(token=>token.type==='color')) registry={...registry,backgrounds:undefined,effects:undefined};
 const tokens=selectTokens(registry,options),names=resolveNames(tokens,options),files:Record<string,Document>={},baseFiles=new Set<string>();
 const counts={total:tokens.length,layers:{} as Record<string,number>,categories:{} as Record<string,number>};
 for(const t of tokens){const m=t.metadata;counts.layers[m.layer]=(counts.layers[m.layer]??0)+1;counts.categories[m.category]=(counts.categories[m.category]??0)+1;
  const filename=m.product?`tokens/products/${fileSegment(m.product)}.tokens.json`:m.family==='typography'||m.family==='typographyConfig'||m.family==='weight'?'tokens/typography.tokens.json':`tokens/${m.layer}.tokens.json`;
  files[filename]??={};put(files[filename]!,names.byId.get(m.id)!,serializeToken(t,t.value,names.byId));baseFiles.add(filename);
 }
 const modifiers:Resolver['modifiers']={};
 // Baseline files hold all identities. A modifier emits only its own changed values;
 // appearance is last because the existing axis can override typography as well as color.
 for(const axis of ['density','platform','viewport','appearance']){
  const definition=registry.axes[axis]!;const contexts:Record<string,Array<{$ref:string}>>={};
  for(const context of definition.contexts){const output:Document={};
   for(const t of tokens){const variant=t.variants?.[axis]?.[context];if(variant!==undefined&&stableJson(variant)!==stableJson(t.value))put(output,names.byId.get(t.metadata.id)!,serializeToken(t,variant,names.byId));}
   const filename=`tokens/${axis}/${fileSegment(context)}.tokens.json`;
   if(Object.keys(output).length){files[filename]=output;contexts[context]=[{$ref:encodeURI(filename)}];}
   // Empty sources are legal; don't create empty token files or synthetic tokens.
   else contexts[context]=[];
  }
  modifiers[axis]={contexts,default:definition.default};
 }
 const resolver:Resolver={$schema:'https://www.designtokens.org/schemas/2025.10/resolver.json',version:'2025.10',sets:{base:{sources:[...baseFiles].sort().map(file=>({$ref:encodeURI(file)}))}},modifiers,resolutionOrder:[{$ref:'#/sets/base'},...Object.keys(modifiers).map(axis=>({$ref:`#/modifiers/${axis}`}))]};
 const sourcesByLength=[...tokens].sort((a,b)=>b.metadata.id.length-a.metadata.id.length);
 const diagnostics=[...new Map([...registry.diagnostics,...names.diagnostics,...validateResolverStructure(resolver)].map(d=>{
  const token=sourcesByLength.find(t=>d.id===t.metadata.id||d.id.startsWith(t.metadata.id+'/'));
  const enriched=token?{...d,sourcePath:d.sourcePath??d.id,id:token.metadata.id,path:d.path??names.byId.get(token.metadata.id)}:d;
  return[stableJson(enriched),enriched];
 })).values()];
 for(const [filename,doc]of Object.entries(files))diagnostics.push(...validateDocument(doc,true).map(d=>({...d,id:filename+':'+d.id})));
 assertValid(diagnostics);return{registry,tokens,names,files,resolver,diagnostics,counts,componentRecipes:publicComponentRecipes(registry,options,tokens,names.byId)};
}
export function resolvePackage(prepared:PreparedPackage,context:Record<string,string>={},aliasPolicy:'preserve'|'resolve'='preserve'):Document {
 const doc=resolveSources(prepared.resolver,prepared.files,context);assertValid(validateDocument(doc));
 const expectedIds=new Set(prepared.tokens.map(t=>t.metadata.id));const actual=flatten(doc);
 if(actual.size!==expectedIds.size)fail('token-count','registry','Resolved token count differs from source registry.','Repair package composition before export.');
 for(const [path,t]of actual){const meta=t.$extensions?.[EXTENSION];if(!isObject(meta)||!expectedIds.delete(String(meta.id)))fail('identity','registry','Unexpected or repeated stable identity.','Preserve the registry identity extension.',path);}
 if(expectedIds.size)fail('missing-token',[...expectedIds][0]!,'Missing stable identity.','Include all selected source tokens.');
 const output=aliasPolicy==='resolve'?resolvedDocument(doc):doc;
 const appearance=prepared.registry.appearanceContexts?.[context.appearance??prepared.registry.axes.appearance?.default];
 if(prepared.componentRecipes||appearance)output.$extensions={...isObject(output.$extensions)?output.$extensions:{},...prepared.componentRecipes?{[COMPONENT_RECIPES_EXTENSION]:prepared.componentRecipes}:{},...appearance?{'org.alma.appearance':appearance}:{}};
 if(prepared.registry.effects)output.$extensions={...isObject(output.$extensions)?output.$extensions:{},'org.alma.effects':prepared.registry.effects};
 if(prepared.registry.backgrounds)output.$extensions={...isObject(output.$extensions)?output.$extensions:{},'org.alma.backgrounds':prepared.registry.backgrounds};
 return output;
}
/** Independent per-record source selection is compared with composed resolver output. */
export function verifyContexts(prepared:PreparedPackage):{combinations:number;tokenComparisons:number} {
 let comparisons=0;const combinations=contextCombinations(prepared.registry.axes);
 for(const context of combinations)comparisons+=verifyContext(prepared,context);
 return{combinations:combinations.length,tokenComparisons:comparisons};
}
function verifyContext(prepared:PreparedPackage,context:Record<string,string>):number {
 let comparisons=0;
  const doc=resolvePackage(prepared,context),resolved=resolveGraph(doc),expected:Document={};
  for(const t of prepared.tokens)put(expected,prepared.names.byId.get(t.metadata.id)!,serializeToken(t,valueAt(t,context,prepared.registry.axes),prepared.names.byId));
  const source=resolveGraph(expected);
  for(const [path,token]of source){if(stableJson(token.$value)!==stableJson(resolved.get(path)?.$value))fail('context-equivalence',String(token.$extensions?.[EXTENSION]&&isObject(token.$extensions[EXTENSION])?token.$extensions[EXTENSION].id:path),'Resolver result differs from the source context.','Repair modifier precedence.',path);comparisons++;}
 return comparisons;
}
export async function buildPackage(prepared:PreparedPackage,options:ExportOptions={prefix:'alma'},onProgress?:(done:number,total:number)=>void,signal?:AbortSignal) {
 const combinations=contextCombinations(prepared.registry.axes);let tokenComparisons=0;
 for(let index=0;index<combinations.length;index++){
  if(signal?.aborted)throw new Error('Export cancelled.');
  tokenComparisons+=verifyContext(prepared,combinations[index]!);onProgress?.(index+1,combinations.length);
  // Give the plugin a chance to render progress and process cancellation between contexts.
  if(onProgress)await new Promise(resolve=>setTimeout(resolve,0));
 }
 const verification={combinations:combinations.length,tokenComparisons},files:Record<string,string>=Object.fromEntries(Object.entries(prepared.files).map(([p,d])=>[p,stableJson(d)]));
 files['theme.resolver.json']=stableJson(prepared.resolver);
 if(prepared.registry.effects)files['effects.json']=stableJson(prepared.registry.effects);
 if(prepared.registry.backgrounds)files['backgrounds.json']=stableJson(prepared.registry.backgrounds);
 if(prepared.componentRecipes)files[COMPONENT_RECIPES_FILE]=stableJson(prepared.componentRecipes);
 files['naming-audit.json']=stableJson({schemaVersion:PUBLIC_NAMING_VERSION,diagnostics:prepared.diagnostics.map(d=>({...d,blocksExport:d.severity==='error'})),mappings:prepared.tokens.map(t=>({id:t.metadata.id,sourcePath:t.metadata.sourcePath,publicName:prepared.names.byId.get(t.metadata.id),layer:t.metadata.layer,category:t.metadata.category,severity:'info',problem:null,recommendedAction:'Keep the stable source identity; use this public translation.',blocksExport:false}))});
 const registryChecksum=await sha256(stableJson({tokens:prepared.tokens,effects:prepared.registry.effects,axes:prepared.registry.axes,profile:prepared.registry.profile,...(prepared.registry.backgrounds?{backgrounds:prepared.registry.backgrounds}:{}),appearanceContexts:prepared.registry.appearanceContexts,surfaceMaterials:prepared.componentRecipes?.surfaceMaterials,componentRecipes:prepared.componentRecipes?.recipes}));
 const checksums=Object.fromEntries(await Promise.all(Object.entries(files).map(async([p,s])=>[p,await sha256(s)])));
 const manifest={exportSchemaVersion:EXPORT_SCHEMA_VERSION,dtcgFormatVersion:'2025.10',generator:{name:packageInfo.name,version:packageInfo.version},almaContractVersion:prepared.registry.coreVersion,foundationProfile:prepared.registry.profile,exportProfile:{prefix:options.prefix,product:options.product??'all',layers:options.layers??LAYERS,excludedFacets:options.excludedFacets??{}},timestamp:options.timestamp??'1970-01-01T00:00:00.000Z',registryChecksum,namingSchemaVersion:PUBLIC_NAMING_VERSION,contexts:prepared.registry.axes,appearanceContexts:prepared.registry.appearanceContexts,breakpoints:prepared.registry.breakpoints,counts:prepared.counts,...prepared.componentRecipes?{componentRecipes:{file:COMPONENT_RECIPES_FILE,count:prepared.componentRecipes.recipes.length,schemaVersion:prepared.componentRecipes.schemaVersion}}:{},validation:{status:'passed',warnings:prepared.diagnostics.filter(d=>d.severity==='warning').length,...verification},checksums,reverseLookup:Object.fromEntries(prepared.names.byName),notes:['manifest.json is Alma metadata, not a DTCG standard document.','Desktop and Mobile use the source typography metrics; no responsive scaling is synthesized.','Dependencies of selected tokens and recipes are included.','Foundation profile belongs to this export; other profiles require their own package.']};
 files['manifest.json']=stableJson(manifest);
 if(signal?.aborted)throw new Error('Export cancelled.');
 return {files,manifest,verification,zip:zipFiles(Object.fromEntries(Object.entries(files).map(([p,s])=>['alma-dtcg/'+p,s])))};
}
/** Diff is an Alma feature. The payload is a partial DTCG document plus baseline metadata. */
export async function buildDiff(current:Document,baseline:Document,scope?:ExportOptions){
 assertValid(validateDocument(current));assertValid(validateDocument(baseline));
 const old=flatten(baseline),next=flatten(current),tokens:Document={};
 const partialScope=scope&&Object.values(scope.excludedFacets??{}).some(values=>values.length);
 const inScope=(token:Token)=>{
  if(!partialScope)return true;
  const meta=token.$extensions?.[EXTENSION];
  // Partial exports may use a baseline without Alma metadata; only declare a
  // removal when the baseline token can be identified as part of this scope.
  if(!isObject(meta)||['id','layer','category','family','property'].some(key=>typeof meta[key]!=='string')||meta.semanticRole!==undefined&&(!Array.isArray(meta.semanticRole)||meta.semanticRole.some(part=>typeof part!=='string')))return false;
  return requestedToken({metadata:meta as unknown as TokenMetadata,type:token.$type,value:token.$value},scope!);
 };
 for(const [path,token]of next)if(stableJson(old.get(path))!==stableJson(token))put(tokens,path,token);
 const recipeMetadata=(document:Document)=>isObject(document.$extensions)?document.$extensions[COMPONENT_RECIPES_EXTENSION]??null:null;
 const effectMetadata=(document:Document)=>isObject(document.$extensions)?document.$extensions['org.alma.effects']??null:null;
 const effects=effectMetadata(current),effectChange=stableJson(effects)!==stableJson(effectMetadata(baseline));
 const backgroundMetadata=(document:Document)=>isObject(document.$extensions)?document.$extensions['org.alma.backgrounds']??null:null;
 const backgrounds=backgroundMetadata(current),backgroundChange=stableJson(backgrounds)!==stableJson(backgroundMetadata(baseline));
 const recipes=recipeMetadata(current),recipeChange=stableJson(recipes)!==stableJson(recipeMetadata(baseline));
 return {tokens,metadata:{feature:'alma-dtcg-diff',version:1,baselineChecksum:await sha256(stableJson(baseline)),removed:[...old].filter(([path,token])=>!next.has(path)&&inScope(token)).map(([path])=>path).sort(),partial:true,...partialScope?{excludedFacets:scope!.excludedFacets}:{},...recipeChange?{componentRecipes:recipes}:{},...backgroundChange?{backgrounds}:{},...effectChange?{effects}:{}}};
}
export function exportDiagnostics(error:unknown):Diagnostic[]{return error instanceof ExportError?error.diagnostics:[{severity:'error',code:'export',id:'registry',message:error instanceof Error?error.message:String(error),correction:'Repair the source graph before downloading.'}];}
