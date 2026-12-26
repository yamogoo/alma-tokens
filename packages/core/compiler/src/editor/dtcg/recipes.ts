import {materialDocument} from '../materials';
import {materialOwners} from '@alma-tokens/tokens/materials';
import {projectStyles,validateRecipeBindings} from '../recipeStyles';
import {COMPONENT_RECIPE_EXPORT_VERSION,type ComponentRecipeDocument,type ComponentRecipeRecord,type RecipeTokenReferences} from '../componentRecipes';
import type {ExportOptions,Registry,SourceToken} from './types';
import {matchesFacets,selectedRecipe} from './facets';

import type {Product,Context} from '../workbench/product/contracts/model'
import {effectiveMatrix,emptyMatrix,responsiveRows,type ResponsiveMatrix} from '../workbench/product/contracts/responsive'

export interface ResponsiveRecipe {
 target:string
 matrix:ResponsiveMatrix
 inherited?:ResponsiveMatrix
 dependencies:string[]
}
export function responsiveRecipes(product:Product,ctx:Context){
 const result:Record<string,ResponsiveRecipe>={}
 const source=effectiveMatrix(product)
 for(const [id,entry] of Object.entries(ctx.catalog)){
  if(!Object.hasOwn(source.targets,id)&&!Object.hasOwn(source.targets,'group/'+entry.group))continue
  const resolved=responsiveRows(product,ctx,id)
  if(resolved.issues.length)throw Error(resolved.issues.join(', '))
  const inherited=emptyMatrix(),matrix=emptyMatrix()
  function collect(input:ResponsiveMatrix|undefined,out:ResponsiveMatrix){
   if(!input)return
   for(const key of ['group/'+entry.group,id]){
    if(Object.hasOwn(input.targets,key))out.targets[key]=input.targets[key]
   }
  }
  collect(product.extends?.matrix,inherited)
  collect(product.matrix,matrix)
  const visit=(binding:ResponsiveMatrix['targets'][string])=>{
   for(const key of binding.extends??[]){
    if(Object.hasOwn(matrix.patterns,key))continue
    matrix.patterns[key]=source.patterns[key]
    visit(source.patterns[key])
   }
   for(const rule of binding.rules){
    if(rule.above)matrix.thresholds[rule.above]=source.thresholds[rule.above]
    if(rule.below)matrix.thresholds[rule.below]=source.thresholds[rule.below]
   }
  }
  for(const binding of [...Object.values(inherited.targets),...Object.values(matrix.targets)])visit(binding)
  result[entry.name]={target:id,matrix,...Object.keys(inherited.targets).length&&{inherited},dependencies:resolved.dependencies}
 }
 return result
}

function selectedResponsive(registry:Registry,recipes:ComponentRecipeRecord[],tokens:SourceToken[]){
 if(!registry.responsive)return
 const entries:Record<string,ResponsiveRecipe>={}
 const available=new Set(tokens.filter(t=>t.type==='dimension').map(t=>t.metadata.id))
 for(const recipe of recipes){
  const row=registry.responsive[recipe.id]
  if(!row)continue
  for(const ref of row.dependencies)if(!available.has(ref))throw Error('Missing responsive dimension '+recipe.id+' · '+ref)
  entries[recipe.id]=row
 }
 if(Object.keys(entries).length)return entries
}

export const COMPONENT_RECIPES_FILE='recipes/components.json';
export const COMPONENT_RECIPES_EXTENSION='org.alma.component-recipes';

function registryReferences(recipe:ComponentRecipeRecord,tokens:readonly SourceToken[]):RecipeTokenReferences {
 const ids=new Set(tokens.map(token=>token.metadata.id));
 const refs=recipe.tokenRefs;
 const existing=(values:string[])=>values.filter(id=>ids.has(id));
 // The public registry expands each canonical typography row into property tokens.
 const typography=tokens.filter(token=>token.metadata.family==='typography'&&refs.typography.some(path=>token.metadata.sourcePath.startsWith(path+'/'))).map(token=>token.metadata.id);
 return {foundations:existing(refs.foundations),effects:existing(refs.effects),geometry:existing(refs.geometry),appearance:existing(refs.appearance),composition:existing(refs.composition),typography,materialized:existing(refs.materialized)};
}
function selectedRecipes(registry:Registry,options:ExportOptions){return (registry.componentRecipes??[]).filter(recipe=>selectedRecipe(recipe,options));}

// Keep overrides separate from the base recipe, including when a filtered
// package needs a token that only occurs in a theme-specific patch.
function overrideReferences(registry:Registry,recipes:ComponentRecipeRecord[]):string[] {
 validateRecipeBindings(registry.recipeOverrides);
 const refs=new Set<string>();
 for(const appearance of registry.axes.appearance.contexts){
  const entries=registry.recipeOverrides?.appearances[appearance];
  if(!entries)continue;
  for(const recipe of recipes)for(const {set} of entries[recipe.id]??[]){
   for(const slot of Object.values(set))for(const value of Object.values(slot)){
    if(typeof value==='object'&&value&&'token' in value)refs.add(value.token);
   }
  }
 }
 return [...refs];
}

export function recipeDependencyIds(registry:Registry,options:ExportOptions,available:SourceToken[]):string[]{
 const eligible=available.filter(token=>matchesFacets(token,options.excludedFacets,true));
 const recipes=selectedRecipes(registry,options);
 const media=selectedResponsive(registry,recipes,available)
 const refs=recipes.flatMap(recipe=>[...Object.values(registryReferences(recipe,eligible)).flat(),...media?.[recipe.id]?.dependencies??[]]);
 return [...new Set([...refs,...overrideReferences(registry,recipes)])];
}

export function projectedRecipes(registry:Registry,options:ExportOptions,tokens:SourceToken[],canonical:boolean):ComponentRecipeRecord[] {
 const available=tokens.filter(token=>matchesFacets(token,options.excludedFacets,true));
 const rows=new Map(available.filter(token=>token.metadata.family==='typography').map(({metadata})=>[metadata.sourcePath,metadata.id]));
 const rowIds=new Set([...rows.keys()].map(path=>path.slice(0,path.lastIndexOf('/'))));
 const excluded=options.excludedFacets??{};
 const allowed=(axis:string,value:string)=>!excluded[axis as keyof typeof excluded]?.includes(value);
 return selectedRecipes(registry,options).map(recipe=>{
  const tokenRefs=registryReferences(recipe,available);
  if(canonical)tokenRefs.typography=recipe.tokenRefs.typography.filter(path=>rowIds.has(path));
  const ids=new Set(Object.values(tokenRefs).flat());
  const styles=projectStyles(recipe.styles,ref=>{
   if(!ref.field)return ids.has(ref.token)?ref:undefined;
   const id=rows.get(ref.token+'/'+ref.field);
   return id?(canonical?ref:{token:id}):undefined;
  },allowed);
  const contract=recipe.contract?{...recipe.contract,appearanceBindings:recipe.contract.appearanceBindings.filter(binding=>ids.has(binding.source))}:undefined;
  return {...recipe,styles,stateModel:styles.statePriority,tokenRefs,...contract?{contract}:{}};
 });
}

function overrides(registry:Registry,recipes:ComponentRecipeRecord[]) {
 const patches=registry.recipeOverrides;
 if(!patches)return {};
 const selected=new Set(recipes.map(recipe=>recipe.id));
 const appearances=Object.fromEntries(Object.entries(patches.appearances)
   .filter(([appearance])=>registry.axes.appearance.contexts.includes(appearance))
   .map(([appearance,entries])=>[appearance,Object.fromEntries(Object.entries(entries).filter(([id])=>selected.has(id)))]));
 return {recipeOverrides:{version:patches.version,appearances}};
}

function materials(registry:Registry,recipes:ComponentRecipeRecord[]){
 const owners=materialOwners.filter(owner=>recipes.some(r=>r.id===owner));
 return registry.surfaceMaterials && owners.length?{surfaceMaterials:materialDocument(registry.surfaceMaterials,owners)}:{};
}

/** Translate only existing selected identities into the package's public vocabulary. */
export function publicComponentRecipes(registry:Registry,options:ExportOptions,tokens:SourceToken[],names:Map<string,string>):ComponentRecipeDocument|undefined {
 const recipes=projectedRecipes(registry,options,tokens,false);
 if(!recipes.length)return;
 const responsive=selectedResponsive(registry,recipes,tokens)
 const refs=recipes.flatMap(recipe=>[...Object.values(recipe.tokenRefs).flat(),...responsive?.[recipe.id]?.dependencies??[]]);
 const ids=[...new Set([...refs,...overrideReferences(registry,recipes)])].sort();
 return {schemaVersion:COMPONENT_RECIPE_EXPORT_VERSION,semanticCoreVersion:registry.coreVersion,...(registry.surfaceContracts?{surfaceContracts:registry.surfaceContracts}:{}),...materials(registry,recipes),...overrides(registry,recipes),recipes,...responsive&&{responsive},publicNames:Object.fromEntries(ids.map(id=>[id,names.get(id)!]))};
}

/** Standalone recipe exports retain the canonical typography-row identities. */
export function canonicalComponentRecipes(registry:Registry,options:ExportOptions,tokens:SourceToken[]):ComponentRecipeDocument {
 const recipes=projectedRecipes(registry,options,tokens,true);
 const responsive=selectedResponsive(registry,recipes,tokens)
 return {schemaVersion:COMPONENT_RECIPE_EXPORT_VERSION,semanticCoreVersion:registry.coreVersion,...(registry.surfaceContracts?{surfaceContracts:registry.surfaceContracts}:{}),...materials(registry,recipes),...overrides(registry,recipes),recipes,...responsive&&{responsive},...(registry.backgrounds?{backgrounds:registry.backgrounds}:{})};
}
