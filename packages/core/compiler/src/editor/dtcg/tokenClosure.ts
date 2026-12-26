import {resolveStates} from '../projectInteraction';
import {elevationDepthPath} from '../elevation';
import {fail,isAlias,isObject,type SourceToken,type Registry,type ExportOptions} from './types';
import {gradientLayers} from '@alma-tokens/tokens/backgrounds';
import {requestedToken} from './facets';
function references(value:unknown):string[]{if(isAlias(value))return[value.alias];if(Array.isArray(value))return value.flatMap(references);return isObject(value)?Object.values(value).flatMap(references):[];}
/** Native Figma color compositions retain the source color and opacity in metadata. */
function tokenDependencies(token:SourceToken):string[]{
 const targets=references([token.value,token.variants]);
 const sources=token.extensions?.['org.alma.background']
 if(isObject(sources))for(const source of Object.values(sources)){
  if(isObject(source)&&typeof source.opacityRef==='string')targets.push(source.opacityRef)
 }
 const borders=token.extensions?.['org.alma.border'];
 if(isObject(borders))for(const value of Object.values(borders)){
  if(isObject(value)&&typeof value.source==='string')targets.push(value.source)
 }
 const compositions=token.extensions?.['org.alma.colorCompositions'];
 if(isObject(compositions))for(const value of Object.values(compositions)){
  if(!isObject(value))continue;
  for(const ref of [value.colorRef,value.opacityRef])if(typeof ref==='string'&&!ref.startsWith('#'))targets.push(ref);
 }
 return targets;
}
export function tokenClosure(registry:Registry,options:ExportOptions,dependencies:readonly string[] = []):SourceToken[]{
 const available=registry.tokens.filter(token=>!token.metadata.product||!options.product||options.product==='all'||token.metadata.product===options.product);
 const byId=new Map(available.map(token=>[token.metadata.id,token]));
 const selected=new Set(available.filter(token=>requestedToken(token,options)&&(!token.metadata.state||resolveStates(registry.interaction,token.metadata.id,[token.metadata.state]).shared.length)).map(token=>token.metadata.id));
 for(const id of dependencies)selected.add(id);
 if(!selected.size)fail('empty-selection','selection','No tokens match the selected facets.','Select at least one nonempty token facet.');
 for(const effect of Object.values(registry.effects?.library??{})){
  if(effect.level){
   selected.add(elevationDepthPath(effect.level));
   selected.add('theme/default/archetypes/elevation/'+effect.level+'/background');
  }else if(effect.type!=='blur')for(const mode of ['light','dark'] as const)selected.add('colors/roles/'+effect[mode].color);
 }
 for (const gradient of Object.values(registry.backgrounds?.gradients ?? {}))
  for (const layer of gradientLayers(gradient)) for (const stop of layer.stops) selected.add('colors/roles/' + stop.color);
 // Set iteration also visits newly included IDs, so dependencies are closed transitively.
 for(const id of selected){
  const token=byId.get(id);
  if(!token)fail('missing-target',id,'A dependency is absent from the selected source registry.','Select the required product/profile or repair the source alias.');
  for(const target of tokenDependencies(token))selected.add(target);
 }
 return [...selected].sort().map(id=>byId.get(id)!);
}
