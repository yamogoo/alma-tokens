import { assertBinding } from '@alma-tokens/tokens/recipe-token-kinds';
import {geometryModelPath} from '../semanticPath';
import type {ThemeBuilderConfig,GeometryReference} from './domain';
import type {ComponentToken} from './tokenArchitecture';
import {VIEW_SIZES,type ViewSize} from './composition';
export type GeometryDensity='default'|'compact'|'comfortable';

export function viewGeometryField(identity:string):{kind:'inset'|'gap';size:ViewSize}|undefined{
 const match=identity.match(/^component\/default\/archetypes\/view\/(inset|gap)\/size\/([^/]+)$/);
 if(!match||!VIEW_SIZES.includes(match[2] as ViewSize))return;
 return {kind:match[1] as 'inset'|'gap',size:match[2] as ViewSize};
}

/** Locate an existing calibration field; unknown paths never create a property or owner. */
export function geometryCalibration(config:ThemeBuilderConfig,identity:string,density:GeometryDensity){
 const prefix='component/default/archetypes/';if(!identity.startsWith(prefix))return;
 const view=viewGeometryField(identity);
 if(view){
  const profile=config.foundations.profile??'web';
  const current=config.composition;
  // Only project initialization creates or migrates a profile's calibration.
  if(!current || (current.profile && current.profile!==profile))return;
  return {reference:current.view[view.kind][view.size],set:(reference:string)=>{
   assertBinding(identity,reference);
   current.view[view.kind][view.size]=reference;
  }};
 }
 const keys=geometryModelPath(identity.slice(prefix.length)).split('/');
 let value:unknown=keys[0]==='card'?config.components.card?.density[density]:config.axes?.density[density];
 const path=keys[0]==='card'?keys.slice(1):keys;
 for(const key of path.slice(0,-1)){if(!value||typeof value!=='object')return;value=(value as Record<string,unknown>)[key]}
 const key=path.at(-1)!;if(!value||typeof value!=='object'||!(key in value))return;
 const parent=value as Record<string,unknown>;
 return {reference:parent[key] as GeometryReference,set:(reference:string)=>{
  assertBinding(identity,reference);
  parent[key]=reference;
 }};
}

export function writeGeometryReference(config:ThemeBuilderConfig,token:ComponentToken,density:GeometryDensity,reference:string){
 assertBinding(token.id,reference);
 const override=config.components.overrides.find(record=>record.id===token.id);
 if(override){if(viewGeometryField(token.id)&&!override.density){override.reference=reference;delete override.value;}else{override.density??={};override.density[density]=reference;}override.origin='user';return}
 const calibration=geometryCalibration(config,token.id,density);if(!calibration)throw new Error('No editable calibration for '+token.id);calibration.set(reference);
}

/** A ComponentToken override is a whole record; its origin is not mode-scoped in the current schema. */
export function resetGeometryReference(config:ThemeBuilderConfig,identity:string,density:GeometryDensity,profileReference:string){
 if(config.components.overrides.some(record=>record.id===identity)){config.components.overrides=config.components.overrides.filter(record=>record.id!==identity);return}
 geometryCalibration(config,identity,density)?.set(profileReference);
}

import {resolveGeometryToken} from './tokenArchitecture'
import type {FoundationToken} from './domain'
import {tokenKind} from '@alma-tokens/tokens/recipe-token-kinds'

export type SourceEdit = {path:string;density:GeometryDensity;value:string|number}

/** Validate on the current graph before changing a single canonical owner. */
export function inspectGeometryEdit(config:ThemeBuilderConfig, tokens:ComponentToken[], foundations:FoundationToken[], edit:SourceEdit) {
 const {path,density,value}=edit
 const foundation=foundations.find(item=>item.name===path)
 const token=tokens.find(item=>item.id===path)
 if(foundation){
   if(!['sizing','radius','spacing','strokeWidth','blur'].includes(foundation.kind) ||
     typeof value!=='number'||!Number.isFinite(value)||value<0)throw Error('Expected a non-negative foundation length')
   return {value,apply:()=>{(config.foundations.values??={})[path]=value}}
 }
 if(!token || !path.startsWith('component/default/archetypes/') || !tokenKind(path))throw Error('Select an editable geometry source')
 if(!geometryCalibration(config,path,density)&&!config.components.overrides.some(row=>row.id===path))throw Error('Read-only geometry source')
 if(typeof value!=='string'||!value || !foundations.some(item=>item.name===value)&&!value.startsWith('component/default/archetypes/'))
   throw Error('Select a compatible shared geometry reference')
 assertBinding(path,value)
 const candidate=tokens.map(row=>row===token?{...row,density:{...row.density,[density]:value}}:row)
 const pixels=resolveGeometryToken(candidate,foundations,path,density)
 if(pixels<0)throw Error('Negative geometry length')
 return {value:pixels,apply:()=>writeGeometryReference(config,token,density,value)}
}
