import {isObject,fail,type Document,type Resolver,type Registry} from './types';
import {lookup,pointerParts,mergeDocuments} from './graph';
import {assertValid,validateResolverStructure} from './validator';

/** Ordered source composition, following official reference objects and JSON Pointers. */
export function resolveSources(resolver:Resolver,files:Record<string,Document>,input:Record<string,string>={}):Document {
 assertValid(validateResolverStructure(resolver));
 for(const [axis,value]of Object.entries(input))if(!resolver.modifiers[axis]||!Object.hasOwn(resolver.modifiers[axis]!.contexts,value))fail('resolver-input',axis,`Unknown context ${value}.`,'Choose a declared modifier context.');
 const active=new Set<string>();
 function source(value:unknown,key:string,modifierContext=false):Document {
  if(!isObject(value))return fail('resolver-source',key,'Source is not an object.','Use a DTCG document or ReferenceObject.');
  if(typeof value.$ref==='string'){
   const ref=value.$ref;if(active.has(ref))return fail('resolver-cycle',key,'Circular resolver reference.','Remove the source reference cycle.');
   active.add(ref);let selected:unknown;
   if(ref.startsWith('#/')){
    const parts=pointerParts(ref);if(modifierContext&&parts[0]==='modifiers')return fail('modifier-reference',key,'A modifier context cannot reference a modifier.','Reference a set or token source.');
    selected=lookup(resolver,parts,ref);
   }else{
    const [file,fragment]=ref.split('#');
    let filename:string;try{filename=decodeURIComponent(file!);}catch{return fail('resolver-uri',ref,'Invalid source URI escaping.','Use valid URI-encoded file paths.');}
    if(!Object.hasOwn(files,filename))return fail('resolver-file',ref,'Referenced token source is missing.','Include the exact package-relative JSON file.');
    selected=fragment?lookup(files[filename],pointerParts('#'+fragment),ref):files[filename];
   }
   const result=source(selected,ref,modifierContext);active.delete(ref);return result;
  }
  if(Array.isArray(value.sources))return value.sources.reduce<Document>((doc,item,index)=>mergeDocuments(doc,source(item,key+'/'+index,modifierContext)),{});
  if(isObject(value.contexts)){
   const modifierName=Object.entries(resolver.modifiers).find(([,m])=>Object.is(m,value))?.[0]??key.split('/').at(-1)!;
   const context=input[modifierName]??value.default;
   if(typeof context!=='string'||!Object.hasOwn(value.contexts,context))return fail('resolver-default',modifierName,'A modifier input or valid default is required.','Choose a declared context.');
   const selected=value.contexts[context];if(!Array.isArray(selected))return fail('resolver-context',modifierName,'Context sources must be an array.','Repair the resolver context.');
   return selected.reduce<Document>((doc,item,index)=>mergeDocuments(doc,source(item,modifierName+'/'+index,true)),{});
  }
  return structuredClone(value);
 }
 return resolver.resolutionOrder.reduce((doc,item)=>mergeDocuments(doc,source(item,'resolutionOrder')),{});
}
export function contextCombinations(axes:Registry['axes']):Record<string,string>[] {
 return Object.entries(axes).reduce<Record<string,string>[]>((rows,[axis,definition])=>rows.flatMap(row=>definition.contexts.map(value=>({...row,[axis]:value}))),[{}]);
}
