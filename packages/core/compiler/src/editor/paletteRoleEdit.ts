import {resolveColorSteps} from './colorScales';
import {colorAtStep} from './engines.ts';
import type {DocumentVariables} from '../documentVariables';
import {NO_COLOR_ROLE,isUnassignedColorRole} from './colorRole';
import {colorPrimitiveName,generateColors,generateColorRoles,sourceColorRoles,type ThemeBuilderConfig} from './domain';
import {recoverProjectConfig} from './configRecovery';

/** Transfer a semantic binding, retaining role identities and both primitive families. */
export function transferPaletteRole(config:ThemeBuilderConfig,sourceId:string,role:string):void {
 const colors=JSON.parse(JSON.stringify(config.colors)) as ThemeBuilderConfig['colors'];
 const source=colors.sources.find(s=>s.id===sourceId);
 if(!source||isUnassignedColorRole(role))throw new Error('Select a palette and a semantic role.');
 const prefix=colorPrimitiveName(role),family=colorPrimitiveName(source.name);
 if (config.colors.roles && Object.hasOwn(config.colors.roles, prefix)) {
  config.colors.roles[prefix] = family;
  return;
 }
 const aliases=new Map(sourceColorRoles(colors).map(({name,sourceRef})=>[name,{name,sourceRef}]));

 // Actual imported aliases may contain stops outside the configured scale.
 const document=config.documentVariables;
 if(document){
  const relevant=new Set(document.collections.filter(c=>['Colors','Color Roles'].includes(c.canonicalName??c.name)).map(c=>c.id));
  const recovered=recoverProjectConfig({collections:document.collections,variables:document.variables.filter(v=>relevant.has(v.collectionId))}).colors.recovery;
  for(const entry of recovered?.roles??[])if(!aliases.has(entry.name))aliases.set(entry.name,entry);
 }
 const required=[...aliases.values()].filter(entry=>entry.name.startsWith(prefix+'/'));
 if(!required.length){
  const assigned=sourceColorRoles({...colors,recovery:undefined,sources:[{...source,role}]});
  required.push(...assigned.map(({name,sourceRef})=>({name,sourceRef})));
 }
 const tokens=generateColors(colors).filter(token=>token.name.startsWith(family+'/'));
 const recovery=colors.recovery??={version:1,initialProfile:colors.profile,roles:[],palettes:[],unresolved:[]};
 let palette=recovery.palettes.find(p=>p.name===family);
 if(!palette){palette={name:family,seed:source.hex,profile:colors.profile,stops:tokens.map(t=>t.step),values:Object.fromEntries(tokens.map(t=>[String(t.step),t.hex])),meanError:0,confidence:'exact',role,roleConfidence:'alias'};recovery.palettes.push(palette);}
 for(const entry of required){
  const stop=Number(entry.name.slice(prefix.length+1));
  if(!Number.isInteger(stop)||stop<0||stop>1000)throw new Error(`Unsupported role tone: ${entry.name}`);
  if(!palette.stops.includes(stop)){palette.stops.push(stop);palette.values[String(stop)]=colorAtStep({...source,distribution:source.distribution ?? colors.distribution},source.algorithm ?? colors.profile,stop);}
  aliases.set(entry.name,{name:entry.name,sourceRef:`${family}/${stop}`});
 }
 colors.steps = [...new Set([...resolveColorSteps(colors), ...[...aliases.values()].map(entry => Number(entry.sourceRef.split('/').at(-1))).filter(step => Number.isInteger(step) && step >= 0 && step <= 1000)])].sort((a,b)=>a-b);
 palette.stops.sort((a,b)=>a-b);palette.role=role;palette.roleConfidence='alias';
 for(const other of colors.sources){
  if(other.id!==source.id&&colorPrimitiveName(other.role)===prefix){
   // If this family supplies another real role, retain that binding too.
   const remaining=[...aliases.values()].find(entry=>entry.sourceRef.startsWith(colorPrimitiveName(other.name)+'/')&&!entry.name.startsWith(prefix+'/'));
   other.role=remaining?remaining.name.slice(0,remaining.name.lastIndexOf('/')):NO_COLOR_ROLE;
   for(const sample of recovery.palettes)if(sample.name===colorPrimitiveName(other.name))sample.role=other.role;
  }
 }
 source.role=role;recovery.roles=[...aliases.values()];
 for(const target of config.colors.sources)Object.assign(target,colors.sources.find(s=>s.id===target.id));
 config.colors.steps=colors.steps;
 config.colors.recovery=recovery;
}

export interface ColorRoleDocumentEdit {id:string;sourceRef:string}
export interface ColorRoleDifference extends ColorRoleDocumentEdit {name:string;before:string;after:string}
/** Only real document Color Role aliases are eligible; target IDs are resolved by the adapter. */
export function pendingColorRoleEdits(colors:ThemeBuilderConfig['colors'],document?:DocumentVariables):ColorRoleDifference[]{
 if(!document)return [];
 const collections=new Map(document.collections.map(c=>[c.id,c.canonicalName??c.name]));
 const primitives=new Map(document.variables.filter(v=>collections.get(v.collectionId)==='Colors').map(v=>[v.id,v.name]));
 const desired=new Map(generateColorRoles(colors).map(role=>[role.name,role.sourceRef]));
 return document.variables.filter(v=>collections.get(v.collectionId)==='Color Roles'&&v.resolvedType==='COLOR').flatMap(v=>{
  const sourceRef=desired.get(v.name);if(!sourceRef)return [];
  const values=Object.values(v.valuesByMode),names=values.map(value=>value&&typeof value==='object'&&'type'in value&&value.type==='VARIABLE_ALIAS'&&'id'in value?primitives.get(String(value.id)):undefined);
  if(!names.length||names.some(name=>!name)||names.every(name=>name===sourceRef))return [];
  return [{id:v.id,name:v.name,sourceRef,before:[...new Set(names)].join(', '),after:sourceRef}];
 });
}
