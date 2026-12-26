import { compatibleReference } from '@alma-tokens/core-tokens';
import { ownedType } from './typeOwnership';
import type { TokenMetadata } from './types';
import {EXTENSION,ExportError,fail,isObject,isAlias,type Document,type Token,type TokenType,type SourceToken} from './types';
export function stableJson(value:unknown):string {
 const sort=(v:unknown):unknown=>Array.isArray(v)?v.map(sort):isObject(v)?Object.fromEntries(Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>[k,sort(v[k])])):v;
 return JSON.stringify(sort(value),null,2)+'\n';
}
export function put(document:Document,path:string,token:Token):void {
 const parts=path.split('.');let node=document;
 for(const part of parts.slice(0,-1)){const old=Object.hasOwn(node,part)?node[part]:undefined;if(old!==undefined&&(!isObject(old)||'$value'in old))fail('group-leaf',path,'Token/group collision.','Represent a root token with $root.');if(old===undefined)Object.defineProperty(node,part,{value:{},enumerable:true,writable:true,configurable:true});node=node[part] as Document;}
 const key=parts.at(-1)!;if(Object.hasOwn(node,key))fail('duplicate-path',path,'Duplicate token path.','Resolve the naming collision before serialization.');Object.defineProperty(node,key,{value:token,enumerable:true,writable:true,configurable:true});
}
export function serializeValue(value:unknown,names:Map<string,string>):unknown {
 if(isAlias(value)){
  const name=names.get(value.alias);if(!name)fail('missing-alias',value.alias,'Alias target is outside the selected package.','Include its dependency layer or resolve aliases explicitly.');
  return value.property?{$ref:'#/'+[...name.split('.'),'$value',...value.property].map(s=>encodeURIComponent(s.replace(/~/g,'~0').replace(/\//g,'~1'))).join('/')}:'{'+name+'}';
 }
 if(Array.isArray(value))return value.map(v=>serializeValue(v,names));
 if(isObject(value))return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,serializeValue(v,names)]));
 if(typeof value==='number'&&!Number.isFinite(value))fail('non-finite','value','Non-finite token value.','Repair the source value.');
 if(value===undefined)fail('missing-value','value','Token has no value.','Provide a source value or alias.');
 return value;
}
export function serializeToken(source:SourceToken,value:unknown,names:Map<string,string>):Token {
 const {metadata:m}=source;
 let serialized:unknown;
 try{serialized=serializeValue(value,names);}catch(error){if(error instanceof ExportError)throw new ExportError(error.diagnostics.map(d=>({...d,id:m.id,sourcePath:m.sourcePath,path:names.get(m.id),message:(d.id!==m.id?`[${d.id}] `:'')+d.message})));throw error;}
 return {$type:source.type,$value:serialized,$extensions:{...source.extensions,[EXTENSION]:{id:m.id,sourcePath:m.sourcePath,owner:m.owner,layer:m.layer,category:m.category,family:m.family,property:m.property,...m.semanticRole?.length?{semanticRole:m.semanticRole}:{},...m.product?{product:m.product}:{},...m.archetype?{archetype:m.archetype}:{},...m.component?{component:m.component}:{},...isAlias(value)?{aliasTarget:value.alias}:{},provenance:m.provenance,...Object.fromEntries(['intent','treatment','prominence','state','size','polarity','mode'].filter(k=>m[k as keyof typeof m]!==undefined).map(k=>[k,m[k as keyof typeof m]]))}}};
}
export function pointerParts(ref:string):string[]{
 if(!ref.startsWith('#/'))fail('json-pointer',ref,'Expected a same-document JSON Pointer.','Use #/path with RFC 6901 escapes.');
 try{return decodeURIComponent(ref.slice(1)).slice(1).split('/').map(p=>{if(/~(?![01])/g.test(p))throw new Error('escape');return p.replace(/~1/g,'/').replace(/~0/g,'~')});}catch{return fail('json-pointer',ref,'Invalid JSON Pointer escape.','Use valid URI encoding and ~0 / ~1 escapes.');}
}
export function lookup(document:unknown,parts:string[],id:string):unknown {
 let current=document;for(const key of parts){if((!isObject(current)&&!Array.isArray(current))||!Object.hasOwn(current,key))return fail('missing-pointer',id,`Missing JSON Pointer member ${key}.`,'Repair the exact source reference.');current=(current as Record<string,unknown>)[key];}return current;
}
export function mergeDocuments(base:Document,patch:Document):Document {
 const output={...base};for(const [key,v]of Object.entries(patch)){const old=Object.hasOwn(output,key)?output[key]:undefined;const value=isObject(old)&&isObject(v)&&!('$value'in old)&&!('$value'in v)&&!('$ref'in old)&&!('$ref'in v)?mergeDocuments(old,v):structuredClone(v);Object.defineProperty(output,key,{value,enumerable:true,writable:true,configurable:true});}return output;
}
export function flatten(document:Document):Map<string,Token> {
 const output=new Map<string,Token>();
 function visit(node:unknown,path:string[],inherited?:TokenType){
  if(!isObject(node))return fail('structure',path.join('.'),'Expected a token or group object.','Repair the DTCG document.');
  const wholeAlias=typeof node.$value==='string'&&/^\{[^{}]+\}$/.test(node.$value)||typeof node.$ref==='string'||isObject(node.$value)&&typeof node.$value.$ref==='string'&&pointerParts(node.$value.$ref).at(-1)==='$value';
  // Normative priority: explicit type, whole-token reference type, then group inheritance.
  const type=typeof node.$type==='string'?node.$type as TokenType:wholeAlias?undefined:inherited;
  if('$value'in node||'$ref'in node){
   output.set(path.join('.'),{...node,$type:type,$value:node.$value??(node.$ref?{$ref:node.$ref}:node.$value)} as Token);return;
  }
  for(const [key,v]of Object.entries(node)){if(key==='$root'||!key.startsWith('$'))visit(v,[...path,key],type);}
 }
 visit(document,[]);return output;
}
/** Resolves aliases after source composition. Whole-token types are checked before dereferencing. */
export function resolveGraph(document:Document):Map<string,Token> {
 const graph=flatten(document),cache=new Map<string,Token>(),active=new Set<string>(),activeProperties=new Set<string>(),activePointers=new Set<object>();
 const tokenId=(path:string)=>{const t=graph.get(path),m=t?.$extensions?.[EXTENSION];return isObject(m)&&typeof m.id==='string'?m.id:path;};
 function resolveToken(path:string):Token {
  if(cache.has(path))return cache.get(path)!;
  const token=graph.get(path);if(!token)fail('missing-target',path,'Missing alias target.','Include the referenced token in the package.');
  if(active.has(path))fail('alias-cycle',tokenId(path),'Circular token reference.','Break the source dependency cycle.',path);
  active.add(path);
  const whole=typeof token.$value==='string'&&/^\{[^{}]+\}$/.test(token.$value)?token.$value.slice(1,-1):undefined;
  const rootPointer=isObject(token.$value)&&typeof token.$value.$ref==='string'?pointerParts(token.$value.$ref):undefined;
  const target=whole?resolveToken(whole):rootPointer?.at(-1)==='$value'?resolveToken(rootPointer.slice(0,-1).join('.')):undefined;
  if(target&&token.$type&&token.$type!==target.$type)fail('alias-type',tokenId(path),`${token.$type} alias targets ${target.$type}.`,'Reference a token of the same type.',path);
  const from=token.$extensions?.[EXTENSION],to=target?.$extensions?.[EXTENSION];
  if(target&&isObject(from)&&isObject(to)&&typeof from.sourcePath==='string'&&typeof to.sourcePath==='string'&&
     typeof from.property==='string'&&typeof to.property==='string'&&token.$type==='dimension'&&target.$type==='dimension'){
    const expected=ownedType(from as unknown as TokenMetadata,token.$type);
    const source=ownedType(to as unknown as TokenMetadata,target.$type);
    if(expected!=='dimension' && to.layer!=='primitive' && !compatibleReference({type:expected,owner:String(from.owner)},{type:source,owner:String(to.owner)}))
      fail('alias-semantic-type',tokenId(path),'Incompatible '+source+' reference for '+expected+'.','Use a compatible semantic source.',path);
  }
  const result={...token,$type:token.$type??target?.$type,$value:target?target.$value:walk(token.$value,path)} as Token;
  if(!result.$type)fail('missing-type',tokenId(path),'Token has no explicit, inherited or referenced type.','Declare $type on the token or group.',path);
  active.delete(path);cache.set(path,result);return result;
 }
 function walk(v:unknown,source:string):unknown {
  if(typeof v==='string'&&/^\{[^{}]+\}$/.test(v))return resolveToken(v.slice(1,-1)).$value;
  if(Array.isArray(v))return v.map(item=>walk(item,source));
  if(isObject(v)&&typeof v.$ref==='string'){
   if(Object.keys(v).length!==1)fail('reference-fields',tokenId(source),'Reference object contains extra properties.','Use a single $ref property.',source);
   const parts=pointerParts(v.$ref),index=parts.indexOf('$value');
   if(index<0)fail('pointer-value',tokenId(source),'A property reference must select a token value.','Include /$value and the property path.',source);
   return readProperty(parts.slice(0,index).join('.'),parts.slice(index+1));
  }
  if(isObject(v))return Object.fromEntries(Object.entries(v).map(([k,value])=>[k,walk(value,source)]));
  return v;
 }
 function readProperty(path:string,parts:string[]):unknown {
  if(!parts.length)return resolveToken(path).$value;
  const key=path+'\u0000'+JSON.stringify(parts);
  if(activeProperties.has(key))return fail('alias-cycle',tokenId(path),'Circular property reference.','Break the property dependency cycle.',path);
  const token=graph.get(path);if(!token)return fail('missing-target',path,'Missing property-reference token.','Include the referenced source token.');
  activeProperties.add(key);
  function descend(value:unknown,remaining:string[]):unknown {
   if(typeof value==='string'&&/^\{[^{}]+\}$/.test(value))return readProperty(value.slice(1,-1),remaining);
   if(isObject(value)&&typeof value.$ref==='string'){
    if(activePointers.has(value))return fail('alias-cycle',tokenId(path),'Circular property pointer.','Break the source property cycle.',path);
    activePointers.add(value);const target=pointerParts(value.$ref),index=target.indexOf('$value');
    if(index<0)return fail('pointer-value',tokenId(path),'Property pointer must select a token value.','Include /$value in the reference.',path);
    const result=readProperty(target.slice(0,index).join('.'),[...target.slice(index+1),...remaining]);activePointers.delete(value);return result;
   }
   if(!remaining.length)return walk(value,path);
   const [part,...tail]=remaining;return descend(lookup(value,[part!],path),tail);
  }
  const result=descend(token.$value,parts);activeProperties.delete(key);return result;
 }
 for(const path of graph.keys())resolveToken(path);return cache;
}
export function resolvedDocument(document:Document):Document {const output:Document={};for(const [path,token]of resolveGraph(document))put(output,path,token);return output;}
