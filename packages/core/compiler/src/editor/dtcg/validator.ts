import {validTokenValue} from '@alma-tokens/core-tokens';
import {validateFormat,validateResolver,type SchemaValidator} from './schemaValidators.js';
import {flatten,resolveGraph,put,lookup,pointerParts,mergeDocuments} from './graph';
import {EXTENSION,isObject,ExportError,type Diagnostic,type Document,type Resolver} from './types';

// Standalone validators avoid runtime code generation / unsafe-eval in Figma's UI.
function schemaDiagnostics(validate:SchemaValidator,value:unknown,id:string):Diagnostic[]{
 if(validate(value))return [];
 return (validate.errors??[]).map(error=>{
  const parts=error.instancePath.split('/').slice(1).map(v=>v.replace(/~1/g,'/').replace(/~0/g,'~'));let node=value,sourceId=id;const publicParts:string[]=[];
  for(const part of parts){if(!isObject(node)||!Object.hasOwn(node,part))break;node=node[part];publicParts.push(part);if(isObject(node)&&isObject(node.$extensions)&&isObject(node.$extensions[EXTENSION])&&typeof node.$extensions[EXTENSION].id==='string'){sourceId=node.$extensions[EXTENSION].id;break;}}
  return{severity:'error',code:'official-schema',id:sourceId,path:publicParts.join('.')||error.instancePath,message:error.message??'Invalid DTCG structure.',correction:`Check ${error.schemaPath}.`};
 });
}
export function expandGroups(document:Document):Document {
 const cache=new Map<string,Document>(),active=new Set<string>();
 function group(node:Document,path:string):Document {
  if(cache.has(path))return cache.get(path)!;
  if(active.has(path))throw new ExportError([{severity:'error',code:'group-cycle',id:path,message:'Circular group extension.',correction:'Remove the circular $extends reference.'}]);
  active.add(path);let result:Document={};
  if(node.$extends!==undefined){
   const ref=typeof node.$extends==='string'&&/^\{[^{}]+\}$/.test(node.$extends)?node.$extends.slice(1,-1).split('.'):isObject(node.$extends)&&typeof node.$extends.$ref==='string'?pointerParts(node.$extends.$ref):undefined;
   if(!ref)throw new Error(`Invalid $extends at ${path}`);
   const base=lookup(document,ref,path);if(!isObject(base)||'$value'in base)throw new Error(`$extends at ${path} must reference a group`);
   result=group(base,ref.join('.'));
  }
  const local=Object.fromEntries(Object.entries(node).filter(([k])=>k!=='$extends').map(([k,v])=>[k,isObject(v)&&!('$value'in v)&&!('$ref'in v)&&!k.startsWith('$')?group(v,[path,k].filter(Boolean).join('.')):v]));
  result=mergeDocuments(result,local);active.delete(path);cache.set(path,result);return result;
 }
 return group(document,'');
}
/** Schema validation is supplemented by exact alias evaluation and semantic domains. */
export function validateDocument(document:Document,allowExternalAliases=false):Diagnostic[]{
 const issues=schemaDiagnostics(validateFormat,document,'document');if(issues.length)return issues;
 try{
  const expanded=expandGroups(document),graph=allowExternalAliases?flatten(expanded):resolveGraph(expanded);
  for(const [path,token]of graph){
   const metadata=token.$extensions?.[EXTENSION],id=isObject(metadata)&&typeof metadata.id==='string'?metadata.id:path;
   if(allowExternalAliases)continue;
   const leaf:Document={};put(leaf,path,token);
   for(const error of schemaDiagnostics(validateFormat,leaf,id))issues.push({...error,path});
   if(isObject(metadata)&&metadata.category==='opacity'&&token.$type==='number'&&!validTokenValue('opacity',token.$value))issues.push({severity:'error',code:'opacity-range',id,path,message:'Opacity must be a ratio in [0,1].',correction:'Use the source scale semantics; Figma percentages need explicit conversion.'});
  }
 }catch(error){if(error instanceof ExportError)issues.push(...error.diagnostics);else issues.push({severity:'error',code:'semantic-validation',id:'document',message:error instanceof Error?error.message:String(error),correction:'Repair the source reference or group structure.'});}
 return issues;
}
export function validateResolverStructure(resolver:unknown):Diagnostic[]{
 const issues=schemaDiagnostics(validateResolver,resolver,'theme.resolver.json');
 if(isObject(resolver)&&isObject(resolver.modifiers))for(const [axis,m]of Object.entries(resolver.modifiers))if(isObject(m)&&isObject(m.contexts)&&m.default!==undefined&&(typeof m.default!=='string'||!Object.hasOwn(m.contexts,m.default)))issues.push({severity:'error',code:'modifier-default',id:axis,message:'Modifier default is not a declared context.',correction:'Choose a key from contexts.'});
 return issues;
}
export function assertValid(issues:Diagnostic[]):void {const errors=issues.filter(i=>i.severity==='error');if(errors.length)throw new ExportError(errors);}
export {validateFormat};
export type {Resolver};
