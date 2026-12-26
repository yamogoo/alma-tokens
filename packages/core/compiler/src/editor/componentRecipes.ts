import {legacyTypographyBindings} from '@alma-tokens/typography'
import {activeLevels,surfaceContracts} from './surfaceContract'
import {borderContracts,borderPath} from './borderPattern'
import {archetypePath,archetypeName} from './archetypeRevision'
import {componentStyles,cardStyles} from './componentStyles';
import {internalReference} from './recipeBindings';
import {buttonIntents,inputIntents,intentDefinitions} from './intentPolicy';
import {resolveStates,channelAllowed} from './projectInteraction';
import {materialFacet} from './materials';
import {materialOwners,materialParts,type MaterialOwner} from '@alma-tokens/tokens/materials';
import {logicalPadding,projectStyles} from './recipeStyles';
import {controlPath,CONTROL_SURFACE_ROOT,semanticAxes,appearanceReference,canonicalSemanticPath,SURFACE_MODEL_ROOT} from '../semanticPath';
import type {ResolvedAlias,ThemeBuilderConfig,TypographyRow} from './domain';
import {appearancePath,COMPONENT_APPEARANCE_CONTRACT_VERSIONS,COMPONENT_GEOMETRY_CONTRACT_VERSIONS,CONCRETE_COMPONENTS,concreteAppearanceSlots,RECIPES,type ComponentDefinition,type ComponentToken,type ConcreteAppearanceBinding,type ConcreteMaterialization,type RecipeDefinition} from './tokenArchitecture';

export const COMPONENT_RECIPE_EXPORT_VERSION=2;
export interface RecipeTokenReferences {
 foundations:string[];
 effects:string[];
 geometry:string[];
 appearance:string[];
 composition:string[];
 typography:string[];
 materialized:string[];
}
export interface ComponentRecipeRecord extends RecipeDefinition {
 material?:ReturnType<typeof materialFacet>;
 contract?:{
  id:string;
  category:ComponentDefinition['category'];
  enabled:boolean;
  materialization:ConcreteMaterialization;
  appearanceContractVersion?:string;
  geometryContractVersion?:string;
  border?:ReturnType<typeof borderContracts>['button'];
  appearanceBindings:ConcreteAppearanceBinding[];
 };
 tokenRefs:RecipeTokenReferences;
}
export interface ComponentRecipeDocument {
 responsive?:Record<string,import('./dtcg/recipes').ResponsiveRecipe>
 surfaceContracts?:ReturnType<typeof import('./surfaceContract').surfaceContracts>;
 recipeOverrides?:import('./recipeStyles').RecipeOverrides;
 surfaceMaterials?:ReturnType<typeof import('./materials').materialDocument>;
 backgrounds?:import('@alma-tokens/tokens/backgrounds').BackgroundCollection;
 schemaVersion:typeof COMPONENT_RECIPE_EXPORT_VERSION;
 semanticCoreVersion:number;
 recipes:ComponentRecipeRecord[];
 publicNames?:Record<string,string>;
}
const within=(path:string,root:string)=>path===root||path.startsWith(root+'/');
const unique=(paths:string[])=>[...new Set(paths)].sort();

export function materialRecipe(owner: MaterialOwner): RecipeDefinition {
 const slot=materialParts[owner];
 const appearance=owner==='Surface'?'panel':owner.toLowerCase();
 return {id:owner,geometry:[appearance],appearance:[appearance],slots:[slot],anatomy:[slot],
  behavior:['Apply material only to '+slot+'. Preserve content, border, shadow and focus.'],
  styles:{base:{[slot]:{backgroundColor:{token:'theme/default/archetypes/'+appearance+({panel:'/background',popover:'/polarity/default/background',sidebar:'/mode/default/background'}[appearance] ?? '/background')}}},
   size:{md:{}},defaults:{size:'md',state:'default'},states:{default:{}},statePriority:['default'],variants:{},compoundVariants:[]},
  stateModel:['default']};
}

// These profiles publish a fixed typography vocabulary. Keep authored role
// exclusions in advanced-ds intact instead of silently substituting a role.
const typographyRows: Record<string, Record<string,string>> = {
 'apple-hig': {
  'label-sm':'subheadline', 'label-md':'headline', 'label-lg':'headline',
  'body-md':'body', 'body-sm':'footnote', 'caption-md':'caption', 'code-md':'body',
 },
 material3: {'caption-md':'body-sm', 'code-md':'body-md'},
};

// Both the inspector and export must use the same materialized slot when present.
export function recipeColorReference(id:string, bindings:ConcreteAppearanceBinding[], concrete:ReadonlySet<string>,revision?:ThemeBuilderConfig['themes']['revision']){
 const aliases=new Map<string,string>();
 const component=CONCRETE_COMPONENTS.find(item=>item.id===id);
 const owner='theme/default/'+component?.category+'/'+id;
 if(component && id!=='button' && concrete.size){
  for(const binding of bindings){
   const path=canonicalSemanticPath(owner+'/'+binding.slot);
   if(!concrete.has(path))continue;
   const part=id==='input'?binding.slot.split('/').find(key=>['container','value','placeholder','icon'].includes(key)):'';
   aliases.set(binding.source+'#'+part,path);
  }
 }
 const resolve=(token:string,slot:string)=>{
  if(id==='button' && token.startsWith(CONTROL_SURFACE_ROOT+'/')){
   const path=owner+'/controlSurface'+token.slice(CONTROL_SURFACE_ROOT.length);
   return concrete.has(path)?path:token;
  }
  if(id==='button' && token.startsWith(SURFACE_MODEL_ROOT+'/')){
   const path=owner+token.slice(SURFACE_MODEL_ROOT.length);
   return concrete.has(path)?path:token;
  }
  const part=id!=='input'?'':slot==='input'?'value':slot==='root'?(token.endsWith('/foreground')?'value':'container'):slot;
  return aliases.get(token+'#'+part)??token;
 };
 return (token:string,slot:string)=>{
   const path=resolve(token,slot)
   if(!revision||(id!=='button'&&id!=='input')||!path.endsWith('/border')||path.includes('/accessibility/'))return path
   return borderPath(path,revision.borderBindings?.[id]??'default')
 }
}

export function recipeGeometryReference(component: ComponentDefinition, token: string, available: { has(path: string): boolean }) {
 const prefix = 'component/default/archetypes/';
 if (!token.startsWith(prefix)) return token;
 const local = token.slice(prefix.length);
 if (!component.geometryArchetypes.includes(local.split('/')[0])) return token;
 const candidate = 'component/default/' + component.category + '/' + component.id + '/' +
   (component.flatGeometry ? local.slice(local.indexOf('/') + 1) : local);
 return available.has(candidate) ? candidate : token;
}

/** Recipes exist independently of optional concrete aliases. References come from the generated inventory. */
export function componentRecipeRecords(config:ThemeBuilderConfig,geometry:ComponentToken[],appearance:ResolvedAlias[],compositions:ComponentToken[],typography:TypographyRow[],foundations:readonly {name:string}[],effects:readonly {id:string}[]):ComponentRecipeRecord[]{
 const geometryPaths=geometry.map(token=>token.id),appearancePaths=appearance.map(appearancePath);
 const paths=[...geometryPaths,...appearancePaths,...compositions.map(token=>token.id)];
 const rows=config.themes.revision?legacyTypographyBindings:typographyRows[config.typography.model ?? 'advanced-ds'];
 const groups=new Map<string,keyof RecipeTokenReferences>();
 for(const {name} of foundations)groups.set(name,'foundations');
 for(const {id} of effects)groups.set(id,'effects');
 for(const path of geometryPaths)groups.set(path,'geometry');
 for(const path of appearancePaths)groups.set(path,'appearance');
 for(const {id} of compositions)groups.set(id,'composition');
 for(const {id} of typography)groups.set('typography/'+id,'typography');
 const configMaterials=config.themes.surfaceMaterials;
 const revision=config.themes.revision;
 const definitions=revision?intentDefinitions(config,'controlSurface'):[];
 const active=definitions.filter(d=>d.active);
 const button=revision?buttonIntents(config):undefined;
 const field=revision?inputIntents(config):undefined;
 const neutral=active.some(d=>d.name==='neutral');
 const recipes=RECIPES.map(recipe=>configuredRecipe(config,recipe));
 const card=surfaceContracts(config)?.cardSurface
 if(card)for(const [id,{states}] of Object.entries(card.recipes)){
  if(!card.intents.includes('neutral'))throw Error('Choose a replacement for the neutral CardSurface default')
  recipes.push({id,geometry:['card'],appearance:['cardSurface'],slots:['root'],anatomy:['root'],
    behavior:[],stateModel:states,styles:cardStyles(card.intents,card.treatments,states,card.materials)})
 }
 if(configMaterials)for(const owner of materialOwners) {
  if(!recipes.some(r=>r.id===owner))recipes.push(materialRecipe(owner));
 }
 return recipes.map(recipe=>{
  const component=CONCRETE_COMPONENTS.find(definition=>definition.recipe===recipe.id);
  const appearanceBindings=component?concreteAppearanceSlots(component.id,field?.names).map(binding=>{
   const path=controlPath(appearanceReference(binding.source),revision);
   const source=revision?archetypePath(path):path;
   if(revision && semanticAxes(source).intent==='neutral' && (!neutral || component.id==='input'&&!binding.slot.includes('intent/'))){
    const slot=canonicalSemanticPath('theme/default/'+component.category+'/'+component.id+'/'+binding.slot);
    const target=groups.has(slot);
    if(!target)throw Error('Activate neutral or explicitly bind '+slot);
    return {...binding,source:slot};
   }
   return {...binding,source};
  }):[];
  // Button materializes the whole Surface model. Expose its channel bindings even
  // in presets without aliases, without changing the generated Core inventory.
  if(component?.id==='button')for(const source of appearancePaths){
   const root=revision?CONTROL_SURFACE_ROOT:SURFACE_MODEL_ROOT;
   if(button && !button.names.includes(semanticAxes(source).intent))continue;
   if(source.startsWith(root+'/'))appearanceBindings.push({slot:source.slice(root.length+1),source});
  }
  const bindingSources=new Set(appearanceBindings.map(binding=>binding.source));
  const compositionRoots=Object.values(recipe.composition??{}).map(path=>path.startsWith('view/')?`component/default/archetypes/${path}`:canonicalSemanticPath(path));
  const materialized=component?paths.filter(path=>{
   const [kind,,category,owner]=path.split('/');
   return (kind==='theme'||kind==='component')&&category===component.category&&owner===component.id;
  }):[];
  const tokenRefs:RecipeTokenReferences={
   foundations:[],effects:[],
   geometry:geometryPaths.filter(path=>recipe.geometry.some(owner=>within(path,`component/default/archetypes/${owner}`))),
   appearance:appearancePaths.filter(path=>bindingSources.has(path)||recipe.appearance.some(owner=>within(path,`theme/default/archetypes/${owner}`)||within(path,`theme/default/models/${owner}`))),
   composition:paths.filter(path=>compositionRoots.some(root=>within(path,root))),
   typography:typography.filter(row=>row.role===recipe.typography).map(row=>`typography/${row.id}`),
   materialized,
  };
  const concrete=new Set(materialized);
  const localColor=recipeColorReference(component?.id??'',appearanceBindings,concrete,revision);
  const states=resolveStates(config.settings?.interaction,recipe.id,recipe.stateModel).shared;
  const usable=(path:string)=>{
    const state=semanticAxes(path).state;
    return !state||states.includes(state)&&channelAllowed(config.settings?.interaction,path.split('/').at(-1)!);
  };
  if(config.settings?.interaction){
    tokenRefs.appearance=tokenRefs.appearance.filter(usable);
    tokenRefs.materialized=tokenRefs.materialized.filter(usable);
  }
  const styles=projectStyles(recipe.styles,(ref,slot)=>{
   if(config.settings?.interaction&&ref.token.startsWith('theme/')&&!usable(ref.token))return;
   if(rows && ref.field){
    const row=rows[ref.token.slice('typography/'.length)];
    if(row)ref={...ref,token:'typography/'+row};
   }
   if(revision&&!neutral && ref.token.startsWith(SURFACE_MODEL_ROOT+'/intent/neutral/')){
     ref={...ref,token:internalReference(ref.token,component?.id??'')};
   }
   if(revision)ref={...ref,token:archetypePath(controlPath(ref.token,revision))};
   const group=groups.get(ref.token);
   // Optional typography roles may be disabled by the author.
   if(!group && ref.field&&!revision)return;
   if(!group)throw new Error(`Unknown ${recipe.id} style token ${ref.token}`);
   tokenRefs[group].push(ref.token);
   if(!component)return ref;
   const candidate = group === 'geometry' ? recipeGeometryReference(component, ref.token, concrete)
    : group === 'appearance' ? localColor(ref.token,slot) : ref.token;
   if(candidate!==ref.token && !concrete.has(candidate)){
     if(!groups.has(candidate))throw Error('Unavailable recipe binding '+candidate)
     tokenRefs[group].push(candidate)
   }
   return candidate !== ref.token ? {token:candidate} : ref;
  },(axis,value)=>axis!=='state'||states.includes(value));
  for(const key of Object.keys(tokenRefs) as (keyof RecipeTokenReferences)[])tokenRefs[key]=unique(tokenRefs[key]);
  const owner=(card&&Object.hasOwn(card.recipes,recipe.id)?'Surface':recipe.id) as MaterialOwner;
  const owners=revision?{
    geometry:recipe.geometry.map(archetypeName),
    appearance:unique(recipe.appearance.map(owner=>owner==='icon'?'text':owner==='surface'?'controlSurface':archetypeName(owner)))
  }:{};
  const record={...recipe,...owners,stateModel:styles.statePriority,styles,tokenRefs,...(configMaterials && materialOwners.includes(owner)?{material:materialFacet(configMaterials,owner)}:{})};
  if(!component)return record;
  const enabled=config.components.enabled.includes(component.id);
  return {...record,contract:{
   ...(revision && (component.id==='button'||component.id==='input')?{border:borderContracts(revision)[component.id]}:{}),
   id:component.id,category:component.category,enabled,
   materialization:enabled?config.components.materialization?.[component.id]??component.materialization:'none',
   appearanceContractVersion:COMPONENT_APPEARANCE_CONTRACT_VERSIONS[component.id as keyof typeof COMPONENT_APPEARANCE_CONTRACT_VERSIONS],
   geometryContractVersion:COMPONENT_GEOMETRY_CONTRACT_VERSIONS[component.id as keyof typeof COMPONENT_GEOMETRY_CONTRACT_VERSIONS],
   appearanceBindings:config.settings?.interaction?appearanceBindings.filter(b=>usable(b.source)):appearanceBindings,
  }};
 });
}

/** Use the same active variant domain in the editor, compiler and recipe export. */
export function configuredRecipe(config:ThemeBuilderConfig,recipe:RecipeDefinition):RecipeDefinition {
   const revision=config.themes.revision;
   if(!revision)return recipe;

   const owner=CONCRETE_COMPONENTS.find(c=>c.recipe===recipe.id);
   const logical=(definition:RecipeDefinition)=>({...definition,styles:projectStyles(definition.styles,ref=>ref,undefined,logicalPadding)})
   if(!owner?.appearanceOwners.includes('surface'))return logical(recipe);
   const levels=activeLevels(revision);
   const allowed=recipe.id==='Button'?buttonIntents(config):recipe.id==='Input'?inputIntents(config):undefined;
   const names=allowed?.names??intentDefinitions(config,'controlSurface').filter(d=>d.active).map(d=>d.name);
   return logical({...recipe,styles:componentStyles(recipe.id,{intents:names,levels,
     defaultProminence:revision.prominence?.enabled?revision.prominence.defaultValue:undefined,
     defaultIntent:allowed?allowed.defaultName:recipe.styles.defaults.intent})})
 }
