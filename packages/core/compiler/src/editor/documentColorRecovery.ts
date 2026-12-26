import type {DocumentVariables} from '../documentVariables';
import {canonicalSemanticPath} from '../semanticPath';
import {createColorMaterializer} from '../colorMaterialization';
import {generateColors,generateColorRoles,generateFoundations,type ThemeBuilderConfig} from './domain';

export interface RecoveredColorBinding {colorRef:string;opacityRef:string}

/** Decode adapter intermediates only when their actual sources agree with the editable graph.
 * Names alone are insufficient evidence. The raw variable and its alias IDs remain untouched.
 */
export function createDocumentColorRecovery(config:ThemeBuilderConfig,document:DocumentVariables){
 const variables=new Map(document.variables.map(v=>[v.id,v])),collections=new Map(document.collections.map(c=>[c.id,c]));
 const colors=generateColors(config.colors),palette=new Map([...colors,...generateColorRoles(config.colors,colors)].map(c=>[c.name,c.hex])),foundations=generateFoundations(config.foundations),materializer=createColorMaterializer([],[],foundations,config.opacity);
 const oneValue=(id:string,seen=new Set<string>()):unknown=>{if(seen.has(id))return;seen.add(id);const v=variables.get(id),c=v&&collections.get(v.collectionId);if(!v||!c||c.modes.length!==1)return;const value=v.valuesByMode[c.defaultModeId];return aliasId(value)?oneValue(aliasId(value)!,seen):value;};
 const matches=(actual:unknown,hex:string|undefined)=>{if(!hex||!actual||typeof actual!=='object')return false;const value=actual as Record<string,unknown>;return (value.a===undefined||value.a===1)&&['r','g','b'].every((key,index)=>{const expected=parseInt(hex.slice(1+index*2,3+index*2),16)/255;return value[key]===expected||value[key]===Math.fround(expected);});};
 const opacity=(id:string)=>{const v=variables.get(id);if(!v)return;const ref=canonicalSemanticPath(v.name);try{const percent=oneValue(id),expected=materializer.resolveOpacityRatio(ref)*100;if(typeof percent==='number'&&(percent===expected||percent===Math.fround(expected)))return ref;}catch{/* Unsupported opacity remains protected raw. */}};
 const result=new Map<string,RecoveredColorBinding>();
 for(const v of document.variables){
  const collection=collections.get(v.collectionId);if((collection?.canonicalName??collection?.name)!=='Generated Alpha'||!v.name.startsWith('generated/alpha/'))continue;
  const value=oneValue(v.id);if(!value||typeof value!=='object')continue;
  const composition=value as Record<string,unknown>,colorId=aliasId(composition.color),opacityId=aliasId(composition.opacity),source=colorId?variables.get(colorId):undefined;
  if(source&&opacityId){const opacityRef=opacity(opacityId);if(opacityRef&&matches(oneValue(source.id),palette.get(source.name)))result.set(v.id,{colorRef:source.name,opacityRef});continue;}
  // Older APIs exported RGBA instead of the native composition. Verify every channel
  // against the actual base variable; never replace a mismatched color from its name.
  const encoded=v.name.match(/^generated\/alpha\/(.+)\/(\d+)$/);if(!encoded)continue;
  const base=document.variables.filter(item=>item.name===encoded[1]&&['Colors','Color Roles'].includes(collections.get(item.collectionId)?.canonicalName??collections.get(item.collectionId)?.name??''));
  const opacityRef=`opacity/${Number(encoded[2])}`;let ratio:number;try{ratio=materializer.resolveOpacityRatio(opacityRef);}catch{continue;}
  if(base.length===1&&matches(oneValue(base[0].id),palette.get(encoded[1]))&&['r','g','b'].every(key=>composition[key]===(oneValue(base[0].id)as Record<string,unknown>)[key])&&(composition.a===ratio||composition.a===Math.fround(ratio)))result.set(v.id,{colorRef:encoded[1],opacityRef});
 }
 return {alphaBindings:result,isOpaqueReference:(reference:string)=>{try{return materializer.resolveOpacityRatio(reference)===1;}catch{return false;}},isOpaqueOpacity:(id:string)=>{const ref=opacity(id);return !!ref&&materializer.resolveOpacityRatio(ref)===1;}};
}
export function recoverDocumentAlphaBindings(config:ThemeBuilderConfig,document:DocumentVariables):Map<string,RecoveredColorBinding>{return createDocumentColorRecovery(config,document).alphaBindings;}
function aliasId(value:unknown):string|undefined{return value&&typeof value==='object'&&'type'in value&&value.type==='VARIABLE_ALIAS'&&'id'in value&&typeof value.id==='string'?value.id:undefined;}
/** Repair already persisted broken recovery refs without replaying live values over new edits. */
export function repairRecoveredAlphaReferences(config:ThemeBuilderConfig,document:DocumentVariables):number{
 const records=[...config.themes.aliases,...Object.values(config.themes.stateOverrides??{}),...config.themes.componentOverrides??[]];
 if(!records.some(record=>['light','dark'].some(mode=>(record[mode as 'light'|'dark']??'').startsWith('generated/alpha/'))))return 0;
 const recovery=createDocumentColorRecovery(config,document),bindings=recovery.alphaBindings,byName=new Map<string,RecoveredColorBinding[]>();
 for(const variable of document.variables){const binding=bindings.get(variable.id);if(binding)byName.set(variable.name,[...byName.get(variable.name)??[],binding]);}
 let count=0;
 for(const record of records)for(const mode of ['light','dark']as const){
  const ref=record[mode];if(!ref?.startsWith('generated/alpha/'))continue;const choices=byName.get(ref);if(choices?.length!==1)continue;
  // An explicit independent opacity may represent an additional authored layer.
  // Do not flatten that composition or silently multiply it a second time.
  if(record[`${mode}OpacityRef`]&&!recovery.isOpaqueReference(record[`${mode}OpacityRef`]!))continue;
  record[mode]=choices[0].colorRef;record[`${mode}OpacityRef`]=choices[0].opacityRef;count++;
 }
 return count;
}
