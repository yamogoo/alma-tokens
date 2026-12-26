import { formatTokenPath, tokenIdentity } from '@alma-tokens/core-tokens';
import { bindingProblem, tokenKind } from '@alma-tokens/tokens/recipe-token-kinds';
/** Presentation and reference inspection only. Values come from the existing generated inventory. */
export type EditorTokenType='color'|'dimension'|'number'|'typography'|'string'|'boolean'|'branch';
export type EditorValueStatus='direct'|'reference'|'inherited'|'overridden'|'invalid'|'generated';
export interface ReferenceCandidate {path:string;label?:string;type:EditorTokenType;resolved?:unknown;mode?:string;theme?:string;compatible?:boolean;reason?:string;palette?:{family:string;step:number}}

/** Display conversion only; color/opacity resolution stays in the shared materializer. */
export function colorSwatchValue(value:unknown):{hex:string;alpha:number}|undefined {
 if(typeof value!=='string')return;
 const hex=value.match(/^#([\da-f]{6})([\da-f]{2})?$/i);
 if(hex)return {hex:'#'+hex[1].toUpperCase(),alpha:hex[2]?parseInt(hex[2],16)/255:1};
 const rgba=value.match(/^rgba\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.eE+-]+)\s*\)$/);
 if(!rgba)return;const [r,g,b,a]=rgba.slice(1).map(Number);
 if(![r,g,b].every(v=>Number.isFinite(v)&&v>=0&&v<=255)||!Number.isFinite(a)||a<0||a>1)return;
 return {hex:'#'+[r,g,b].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase(),alpha:a};
}
export interface InspectedToken extends ReferenceCandidate {references?:Record<string,string>;opacityReferences?:Record<string,string>;values?:Record<string,unknown>;origin?:string;origins?:Record<string,string|undefined>;parentMapping?:string}
export interface TokenInspection {path:string;mode:string;theme?:string;chain:InspectedToken[];missing?:string;cycle?:boolean;dependents:string[]}
export interface TokenFilterItem {path:string;label?:string;statuses:EditorValueStatus[];modified?:boolean;referenced?:boolean;contrastFailure?:boolean}
export type TokenFilter='all'|'inherited'|'modified'|'overridden'|'invalid'|'referenced'|'unreferenced'|'contrast';
export function formatTokenValue(value:unknown,unit=''):string {
 if(value===undefined||value===null)return 'Unresolved';
 if(typeof value==='number'){if(!Number.isFinite(value))return 'Invalid number';if(value!==0&&Math.abs(value)<.000001)return Number(value.toPrecision(4)).toString()+unit;const text=new Intl.NumberFormat('en',{maximumFractionDigits:6,useGrouping:false}).format(value);return text+unit}
 if(typeof value==='object')return JSON.stringify(value);
 return String(value)+unit;
}
export function filterTokenItems<T extends TokenFilterItem>(items:readonly T[],query:string,filter:TokenFilter):T[]{
 const terms=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 return items.filter(item=>terms.every(term=>`${item.path} ${formatTokenPath(item.path)} ${item.label??''}`.toLowerCase().includes(term))&&(filter==='all'||filter==='inherited'&&item.statuses.includes('inherited')||filter==='modified'&&item.modified||filter==='overridden'&&item.statuses.includes('overridden')||filter==='invalid'&&item.statuses.includes('invalid')||filter==='referenced'&&item.referenced===true||filter==='unreferenced'&&item.referenced===false||filter==='contrast'&&item.contrastFailure));
}
export function browseReferences(candidates:readonly ReferenceCandidate[],query:string,prefix:string,type:string){
 const terms=query.toLowerCase().trim().split(/\s+/).filter(Boolean),base=prefix?prefix+'/':'',folders=new Set<string>();
 const matches=candidates.filter(item=>(type==='all'||item.type===type)&&item.path.startsWith(base)&&terms.every(term=>`${item.path} ${formatTokenPath(item.path)} ${item.label??''}`.toLowerCase().includes(term)));
 if(!terms.length)for(const item of matches){const suffix=item.path.slice(base.length);if(suffix.includes('/'))folders.add(base+suffix.split('/')[0])}
 return {folders:[...folders],items:terms.length?matches:matches.filter(item=>!item.path.slice(base.length).includes('/')),total:matches.length};
}

/** Check the declared alias graph; this never computes a token's value. */
export function referenceProblem(index:ReadonlyMap<string,InspectedToken>,target:string,source:string,mode:string):string|undefined {
 target=tokenIdentity(index,target);source=tokenIdentity(index,source);
 const targetToken=index.get(target),sourceToken=index.get(source);if(targetToken&&sourceToken&&targetToken.type!==sourceToken.type)return 'Incompatible token type.';
 if(/^theme\/[^/]+\/(archetypes|models)\//.test(target)&&/^theme\/[^/]+\/(control|primitive|composed)\//.test(source))return 'Archetypes and color models cannot depend on concrete or composed aliases.';
 const namespace=target.split('/')[1],sourceNamespace=source.split('/')[1];
 if(/^(theme|component)\//.test(target)&&/^(theme|component)\//.test(source)&&sourceNamespace!=='default'&&namespace!==sourceNamespace)return 'Default cannot depend on a Product; sibling Products cannot depend on each other.';
 const seen=new Set<string>();let path=source;
 while(path){path=tokenIdentity(index,path);if(path===target)return 'This reference would create a cycle.';if(seen.has(path))return 'The source already contains a reference cycle.';seen.add(path);
  if(targetToken?.type==='dimension'||targetToken?.type==='number'){
   const problem=bindingProblem(tokenKind(target),path);
   if(problem)return problem;
  }
  const token=index.get(path);if(!token)return `Unresolved target: ${formatTokenPath(path)}`;path=token.references?.[mode]??token.references?.reference??'';}
}
export function inspectToken(index:ReadonlyMap<string,InspectedToken>,path:string,mode:string):TokenInspection {
 path=tokenIdentity(index,path);
 const chain:InspectedToken[]=[],seen=new Set<string>();let current=path,missing:string|undefined,cycle=false;
 while(current){current=tokenIdentity(index,current);if(seen.has(current)){cycle=true;break}seen.add(current);const token=index.get(current);if(!token){missing=current;break}chain.push(token);current=token.references?.[mode]??token.references?.reference??'';}
 return {path,mode,theme:chain[0]?.theme,chain,missing,cycle,
  // Color fields only read the forward chain. Reserve the reverse scan for
  // the dependency inspector instead of repeating it per cell on theme changes.
  get dependents(){return [...index.values()].filter(token=>Object.values(token.references??{}).includes(path)||Object.values(token.opacityReferences??{}).includes(path)).map(token=>token.path);}};
}
