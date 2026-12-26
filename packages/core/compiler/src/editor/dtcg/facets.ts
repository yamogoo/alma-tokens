import {resolveStates} from '../projectInteraction';
import type {ComponentRecipeRecord} from '../componentRecipes';
import {COLOR_TREATMENTS,PROMINENCES,SURFACE_INTENTS,CONTROL_SIZES} from '../../semanticPath';
import {TOKEN_INTERACTION_STATES} from '../tokenArchitecture';
import {LAYERS,type ExportOptions,type Registry,type SourceToken} from './types';

export const EXPORT_FACETS = [
 {id:'layer',label:'Layer'}, {id:'family',label:'Family'}, {id:'category',label:'Category'},
 {id:'archetype',label:'Archetype'}, {id:'component',label:'Component'}, {id:'recipe',label:'Recipe'},
 {id:'palette',label:'Seed palette'}, {id:'colorRole',label:'Color role'}, {id:'semanticRole',label:'Semantic role'},
 {id:'intent',label:'Intent'}, {id:'treatment',label:'Treatment'}, {id:'prominence',label:'Prominence'},
 {id:'state',label:'State'}, {id:'channel',label:'Channel'}, {id:'size',label:'Size'},
 {id:'polarity',label:'Polarity'}, {id:'mode',label:'Mode'}, {id:'density',label:'Density'},
 {id:'viewport',label:'Viewport'}, {id:'property',label:'Property'}, {id:'tone',label:'Tone'},
 {id:'product',label:'Product'}, {id:'type',label:'Value type'},
] as const;
export type ExportFacet = typeof EXPORT_FACETS[number]['id'];
export type FacetExclusions = Partial<Record<ExportFacet,string[]>>;
export interface FacetGroup {id:ExportFacet;label:string;values:string[]}

/** Use registry metadata, including the declared semantic role, as the selection vocabulary. */
export function facetValue(token:SourceToken,facet:ExportFacet):string|undefined {
 const m=token.metadata;
 const parts=m.semanticRole??[];
 const role=(m.family==='foundation'&&/^\d+$/.test(parts.at(-1)??'')?parts.slice(0,-1):parts).join('/');
 switch(facet){
  case 'recipe':return;
  case 'palette':return m.family==='palette'?role:undefined;
  case 'colorRole':return m.family==='role'?role:undefined;
  case 'semanticRole':return m.family==='typography'?parts[0]:m.family!=='palette'&&m.family!=='role'?role||undefined:undefined;
  case 'size':return m.family==='typography'?parts.at(-1):m.size;
  case 'tone':return m.family==='palette'||m.family==='role'?m.property:undefined;
  case 'channel':return m.category==='color'&&['background','foreground','border','borderLow','borderMedium','borderHigh','borderSeparator','icon'].includes(m.property)?m.property:undefined;
  case 'property':return m.family!=='palette'&&m.family!=='role'&&!facetValue(token,'channel')?m.property:undefined;
  case 'type':return token.type;
  case 'product':return m.product??'default';
  default:return m[facet];
 }
}

const facetOrder:Partial<Record<ExportFacet,readonly string[]>>={layer:LAYERS,intent:SURFACE_INTENTS,treatment:COLOR_TREATMENTS,prominence:PROMINENCES,state:TOKEN_INTERACTION_STATES,size:CONTROL_SIZES,channel:['background','foreground','border','borderLow','borderMedium','borderHigh','borderSeparator','icon']};

export function exportFacetGroups(registry:Registry):FacetGroup[] {
 return EXPORT_FACETS.flatMap(({id,label})=>{
  const values=new Set(registry.tokens.flatMap(token=>facetValue(token,id)??[]));
  if(id==='state'&&registry.interaction){
    const visible=resolveStates(registry.interaction,'Facets',[...values]).shared;
    for(const state of values)if(!visible.includes(state))values.delete(state);
  }
  if(id==='layer'&&registry.componentRecipes?.length)values.add('component');
  if(id==='recipe')for(const recipe of registry.componentRecipes??[])values.add(recipe.id);
  if(id==='component')for(const recipe of registry.componentRecipes??[])if(recipe.contract)values.add(recipe.contract.id);
  const order=facetOrder[id]??[];
  const rank=(value:string)=>order.includes(value)?order.indexOf(value):order.length;
  return values.size?[{id,label,values:[...values].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,undefined,{numeric:true}))}]:[];
 });
}

export function matchesFacets(token:SourceToken,exclusions:FacetExclusions={},ignoreLayer=false):boolean {
 return (Object.entries(exclusions) as Array<[ExportFacet,string[]]>).every(([facet,excluded])=>{
  if(ignoreLayer&&facet==='layer')return true;
  const value=facetValue(token,facet);
  return value===undefined||!excluded.includes(value);
 });
}

export function requestedToken(token:SourceToken,options:ExportOptions):boolean {
 return (!token.metadata.product||!options.product||options.product==='all'||token.metadata.product===options.product)
  &&(options.layers??LAYERS).includes(token.metadata.layer)&&matchesFacets(token,options.excludedFacets);
}

export function selectedRecipe(recipe:ComponentRecipeRecord,options:ExportOptions):boolean {
 const exclusions=options.excludedFacets;
 return (options.layers??LAYERS).includes('component')&&!exclusions?.layer?.includes('component')
  &&!exclusions?.recipe?.includes(recipe.id)
  &&(!recipe.contract||!exclusions?.component?.includes(recipe.contract.id));
}
