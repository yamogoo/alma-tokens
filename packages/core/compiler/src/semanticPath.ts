import {CONTROL_SIZES,ICON_SIZES,PROMINENCES,SURFACE_INTENTS,COLOR_TREATMENTS} from '@alma-tokens/tokens/recipe-facets';
export {CONTROL_SIZES,ICON_SIZES,PROMINENCES,SURFACE_INTENTS,COLOR_TREATMENTS};
/** Semantic/Core 44: stable owner-specific axes; Surface tone generation starts at Low. */
export type SemanticAxis = "size" | "mode" | "intent" | "density" | "treatment" | "prominence" | "state" | "polarity";
export const SURFACE_MODEL_ROOT='theme/default/models/surface';
export interface SemanticPath { owner: string; relationship?:string; axes: Array<{axis: SemanticAxis; value: string}>; channel: string }
export const SEMANTIC_AXES: readonly SemanticAxis[] = ["size","mode","intent","density","treatment","prominence","state","polarity"];
export const SIZE_OWNERS = ["control","item","card","panel","modal","popover","stack","inline","icon","indicator","thumb","thumbnail","field","track"];

const knownArchetypes = new Set([...SIZE_OWNERS,"controlSurface","cardSurface","dialog","handle","notification","sidebar","view","canvas","page","text","message","inlineLabel","tooltip","separator","scrollbar","caret","highlight","accessibility","elevation","interactive","overlay"]);
const concreteOwners = new Set(["card","button","input","icon","slider","progressbar","segmentedControl","menu","select","tree","colorPicker"]);

function ownedPath(parts:string[]):boolean{return (parts.length>=2&&(knownArchetypes.has(parts[0])||parts[0]==='surface'))||(parts[0]==="opacity"&&parts[1]==="surface")||(["theme","component"].includes(parts[0])&&(parts[1]==="default"||(parts[2]==="composed"&&knownArchetypes.has(parts[3])))&&(parts[2]==='models'?parts[3]==='surface':parts[2]==="archetypes"?knownArchetypes.has(parts[3]):["primitive","control","composed"].includes(parts[2])&&(concreteOwners.has(parts[3])||(parts[2]==="composed"&&knownArchetypes.has(parts[3])))))}

const sizes = ["sm","md","lg"];
const states = ["default","hover","pressed","focused","selected","disabled"];
const intents:readonly string[] = SURFACE_INTENTS;

const treatments:readonly string[] = COLOR_TREATMENTS;

export function serializeSemanticPath(path: SemanticPath, includeAxis = true, delimiter = "/"): string {
 return [path.owner,...path.relationship?[path.relationship]:[],...path.axes.flatMap(({axis,value})=>includeAxis?[axis,value]:[value]),...path.channel?[path.channel]:[]].join(delimiter);
}

/** Convert declared, unambiguous legacy axes only. Never guess from arbitrary segment text. */
function canonicalLocal(parts: string[], geometry: boolean): string[] {
 const [owner,variant] = parts;
 if(!geometry&&owner==='surface'){
  const result=[...parts];
  if(result.length>1&&result[1]!=='intent')result.splice(1,0,'intent');
  if(result.length>3&&result[3]!=='treatment')result.splice(3,0,'treatment');
  if(result.length>5&&result[4]&&treatments.includes(result[4])){
   if(result[5]!=='prominence'){const prominence=[...PROMINENCES,'strong','soft'].includes(result[5])?result.splice(5,1)[0]:'high';result.splice(5,0,'prominence',prominence);}
  }
  if(result[6]==='strong')result[6]='high';if(result[6]==='soft')result[6]='medium';
  return canonicalSurfaceState(result);
 }
 if(owner==="view"&&["inset","gap"].includes(variant)&&["none","xs","sm","md","lg","xl"].includes(parts[2]))return [owner,variant,"size",...parts.slice(2)];
 if (owner === "sidebar" && variant === "default") return [owner,"mode",...parts.slice(1)];
 if (owner === "item" && ["compact","comfortable"].includes(variant)) return [owner,"density",...parts.slice(1)];
 if (geometry && SIZE_OWNERS.includes(owner) && (owner==='control'?(CONTROL_SIZES as readonly string[]):sizes).includes(variant)) return [owner,"size",...parts.slice(1)];
 if (!geometry && ["interactive","card","message","highlight"].includes(owner)) {
  const result = [...parts];
  if (intents.includes(result[1]) || (owner==="card" && result[1]!=="intent" && treatments.includes(result[2]))) result.splice(1,0,"intent");
  const index = result[1] === "intent" ? 3 : 1;
  if (treatments.includes(result[index])) result.splice(index,0,"treatment");
  return canonicalState(result);
 }
 if (!geometry && owner === "popover" && ["default","inverse"].includes(variant)) return [owner,"polarity",...parts.slice(1)];
 return parts;
}

function canonicalSurfaceState(parts:string[]):string[]{
 const last=parts.at(-1),state=parts.at(-2);
 if(last&&['background','foreground','border','icon'].includes(last)&&state&&states.includes(state)&&parts.at(-3)!=='state')return [...parts.slice(0,-2),'state',state,last];
 return canonicalState(parts);
}

function canonicalState(parts: string[]): string[] {
 const result = [...parts],last = result.at(-1),channel = result.at(-2);
 if (last && states.includes(last) && channel && ["background","foreground","border","icon"].includes(channel)) result.splice(-2,2,"state",last,channel);
 return result;
}

export function canonicalSemanticPath(path: string): string {
 path=path.replace(/^theme\/default\/(?:color\/)?(?:archetypes|models)\/interactive(?=\/|$)/,SURFACE_MODEL_ROOT).replace(/^theme\/default\/color\/models\/surface(?=\/|$)/,SURFACE_MODEL_ROOT).replace(/^opacity\/interactive(?=\/|$)/,'opacity/surface');
 path=path.replace(/^(theme\/default\/(?:primitive|control|composed)\/(?:input|slider|progressbar|segmentedControl|menu|select|tree|colorPicker))\/interactive(?=\/)/,'$1/surface');
 const delimiter = path.includes("/") ? "/" : ".", parts = path.split(delimiter);
 if (["theme","component"].includes(parts[0]) && parts[1] === "default") {
  const prefix = parts.slice(0,3),local = parts.slice(3),geometry = parts[0] === "component";
  if(parts[2]==='models'&&local[0]==='surface')return [...prefix,...canonicalLocal(local,false)].join(delimiter);
  if (parts[2] === "archetypes" && knownArchetypes.has(local[0])) return [...prefix,...canonicalLocal(local,geometry)].join(delimiter);
  if(parts[0]==='theme'&&parts[2]==='composed'&&['control','item'].includes(local[0])&&['intent',...intents].includes(local[1]))return [...prefix,local[0],...canonicalLocal(['surface',...local.slice(1)],false).slice(1)].join(delimiter);
  // Concrete namespaces are contracts, not archetypes. Normalize only known inherited axes.
  if (["primitive","control","composed"].includes(parts[2]) && concreteOwners.has(local[0])) {
   let suffix = local.slice(1);
   if (geometry && (['button','input'].includes(local[0])?(CONTROL_SIZES as readonly string[]):sizes).includes(suffix[0])) suffix = ["size",...suffix];
   else if (geometry && SIZE_OWNERS.includes(suffix[0])) suffix = canonicalLocal(suffix,true);
   else if (!geometry && local[0] === "button" && suffix[0] !== "trigger" && suffix[0] !== "controlSurface") suffix = canonicalLocal(["surface",...suffix],false).slice(1);
   else if (!geometry && local[0] === "input" && treatments.includes(suffix[0])) {
    suffix=["treatment",...suffix];
    if(["action","danger","success","warning"].includes(suffix[2]))suffix.splice(2,0,"intent");
    suffix=canonicalState(suffix);
   }
   else if (!geometry && local[0] === "input" && ["action","danger","success","warning"].includes(suffix[0])) suffix = canonicalState(["intent",...suffix]);
   else if (!geometry) suffix = canonicalState(knownArchetypes.has(suffix[0])||suffix[0]==='surface'?canonicalLocal(suffix,false):suffix);
   return [...prefix,local[0],...suffix].join(delimiter);
  }
  return path;
 }
 if (parts[0] === "opacity" && parts[1] === "surface") {
  let suffix = parts.slice(2);
  if(treatments.includes(suffix[0])) suffix = ["treatment",...suffix];
  return [...parts.slice(0,2),...canonicalSurfaceState(suffix)].join(delimiter);
 }
 if(parts.length>=2&&(knownArchetypes.has(parts[0])||parts[0]==='surface'))return canonicalLocal(parts,SIZE_OWNERS.includes(parts[0])&&(parts[0]==='control'?(CONTROL_SIZES as readonly string[]):sizes).includes(parts[1])).join(delimiter);
 return path;
}

/** Explicit retirement target, separate from identity parsing so existing Figma IDs stay distinct. */
export function retiredSurfaceIntentTarget(path:string):string|undefined {
 const canonical=canonicalSemanticPath(path);
 if(!/^theme\/default\/(?:models\/surface|control\/button)\/intent\/(?:actionSoft[12]|actionLight)(?:\/|$)/.test(canonical))return;
 const prominence=canonical.includes('/intent/actionSoft2/')?'low':'medium';
 return canonical.replace(/\/intent\/(?:actionSoft[12]|actionLight)(?=\/|$)/,'/intent/action').replace(/\/prominence\/(?:high|medium|low)(?=\/|$)/,`/prominence/${prominence}`);
}

/** Internal geometry mapping keys have a typed size field, not an export grammar. */
export function geometryModelPath(path: string): string {
 return path.replace(/(^|\/)control\/size\/xl(?=\/)/g,"$1control/xl").replace(/\/(?:size)\/(sm|md|lg)(?=\/)/g,"/$1");
}

export function surfaceGenerationPath(path:string):string {
 const projected=relationshipModelPath(path);
 return projected.startsWith(SURFACE_MODEL_ROOT+'/')?projected.replace(/\/(solid|subtle|transparent|outline)\/high(?=\/|$)/,'/$1'):projected;
}

export function appearanceReference(path:string):string {
 return canonicalSemanticPath(path.startsWith('surface/')?`${SURFACE_MODEL_ROOT}/${path.slice('surface/'.length)}`:path.startsWith('theme/')||path.startsWith('themes/')?path:`theme/default/archetypes/${path}`);
}

export function serializeTokenPath(path: string, includeAxis = true): string {
 const canonical = path;
 if (includeAxis) return canonical;
 const delimiter = canonical.includes("/") ? "/" : ".", parts = canonical.split(delimiter);
 // Only semantic paths owned by Alma are normalized. Product/custom strings are opaque.
 if (!ownedPath(parts)) return canonical;
 const output:string[]=[];
 for(let index=0;index<parts.length;index++){
  if(index>=(parts[0]==="opacity"?2:["theme","component"].includes(parts[0])?4:1)&&SEMANTIC_AXES.includes(parts[index] as SemanticAxis)&&index<parts.length-1){output.push(parts[++index]);continue}
  output.push(parts[index]);
 }
 return output.join(delimiter);
}

export function semanticAxes(path: string): Record<string,string> {
 const parts = path.split(/[/.]/),result:Record<string,string> = {};
 if(!ownedPath(parts))return result;
 for(let index=0;index<parts.length-1;index++)if(SEMANTIC_AXES.includes(parts[index] as SemanticAxis))result[parts[index]]=parts[++index];
 return result;
}

export interface PathCollision { path: string; canonicalPaths: string[] }

export function semanticPathCollisions(paths: string[], includeAxis = true): PathCollision[] {
 const groups = new Map<string,Set<string>>();
 for(const path of paths){const canonical=canonicalSemanticPath(path),serialized=serializeTokenPath(canonical,includeAxis);const group=groups.get(serialized)??new Set<string>();group.add(canonical);groups.set(serialized,group)}
 return [...groups].filter(([,group])=>group.size>1).map(([path,group])=>({path,canonicalPaths:[...group]}));
}

export function assertSemanticPaths(paths: string[], includeAxis = true): void {
 const collisions=semanticPathCollisions(paths,includeAxis);
 if(collisions.length)throw new Error(collisions.map(item=>`Cannot omit semantic axes because these paths would collide: ${item.canonicalPaths.join(" and ")} → ${item.path}`).join("\n"));
}

/** Serialize identities and references atomically, after validation of the complete graph. */
export function serializeTokenGraph<T>(graph: T, includeAxis = true, annotateIdentities = true): T {
 const transform = (value:unknown):unknown => {
  if(typeof value==="string")return serializeTokenPath(value,includeAxis);
  if(Array.isArray(value))return value.map(transform);
  if(!value||typeof value!=="object")return value;
  const record=value as Record<string,unknown>,identity=typeof record.exportId==="string"?record.exportId:typeof record.id==="string"?record.id:undefined;
  const result:Record<string,unknown>={},sources=new Map<string,string>();
  for(const [key,nested]of Object.entries(record)){
   const serializedKey=serializeTokenPath(key,includeAxis),previous=sources.get(serializedKey);
   if(previous!==undefined)throw new Error(`Cannot serialize semantic paths because these keys would collide: ${previous} and ${key} → ${serializedKey}`);
   sources.set(serializedKey,key);result[serializedKey]=key==="semantic"||key==="canonicalIdentity"||key==="semanticAxes"?nested:transform(nested);
  }
  if(annotateIdentities&&identity&&/^(theme|component|opacity)\//.test(identity)){result.canonicalIdentity=record.canonicalIdentity??canonicalSemanticPath(identity);result.semanticAxes=record.semanticAxes??semanticAxes(String(result.canonicalIdentity))}
  return result;
 };
 return transform(graph) as T;
}

/** Legacy relationship mapping keys are private implementation details, never exported identities. */
export function relationshipModelPath(path:string):string {
 const parts=path.split("/");
 if(parts[0]==="theme"&&parts[2]==="composed"&&knownArchetypes.has(parts[3]))return path;
 if((knownArchetypes.has(parts[0])||parts[0]==='surface')&&!path.includes("sidebar")){const prefix=parts[0]==='surface'?"theme/default/models/":"theme/default/archetypes/";return relationshipModelPath(prefix+path).slice(prefix.length)}
 if(!((["theme","component"].includes(parts[0])&&parts[1]==="default")||(parts[0]==="opacity"&&parts[1]==="surface")))return path;
 if(!ownedPath(parts)||parts.includes("sidebar"))return path;
 const state=parts.indexOf("state");
 if(state>=0&&state===parts.length-3){const value=parts[state+1],channel=parts[state+2];parts.splice(state,3,channel,value)}
 return parts.filter((part,index)=>!(index>= (parts[0]==="opacity"?2:["theme","component"].includes(parts[0])?4:1)&&SEMANTIC_AXES.includes(part as SemanticAxis)&&index<parts.length-1)).join("/");
}

export interface SemanticIdentity extends SemanticPath {canonicalPath:string;namespace:string}

/** One typed identity independent of the selected output spelling. */
export function resolveSemanticIdentity(path:string):SemanticIdentity {
 assertCanonicalTokenPaths([path]);
 const canonicalPath=path,parts=canonicalPath.split(/[/.]/),prefixed=["theme","component"].includes(parts[0]),ownerIndex=prefixed?3:parts[0]==="opacity"?1:0;
 return {canonicalPath,namespace:parts.slice(0,ownerIndex).join("/"),owner:parts[ownerIndex]??"",...parts[ownerIndex]==="view"&&["inset","gap"].includes(parts[ownerIndex+1])?{relationship:parts[ownerIndex+1]}:{},axes:Object.entries(semanticAxes(canonicalPath)).map(([axis,value])=>({axis:axis as SemanticAxis,value})),channel:SEMANTIC_AXES.includes(parts.at(-2) as SemanticAxis)?"":parts.at(-1)??""};
}

/** Validate canonical identities before applying presentation serialization. */
export function assertCanonicalTokenPaths(paths:readonly string[]):void {
 for(const path of paths){
  const canonical=canonicalSemanticPath(path);
  if(canonical!==path)throw new Error(`Implicit semantic axis in canonical path: ${path}; use ${canonical}`);
  const parts=path.split(/[/.]/),ownerIndex=["theme","component"].includes(parts[0])?3:0;
  if(parts[2]!=="composed"&&ownedPath(parts)&&parts[ownerIndex]==="sidebar"&&parts.length>ownerIndex+1&&(parts[ownerIndex+1]!=="mode"||parts[ownerIndex+2]!=="default"))throw new Error(`Sidebar canonical identity requires mode.default; review ${path}`);
 }
}

export function assertCanonicalTokenGraph(graph:unknown):void {
 const visit=(value:unknown):void=>{
  if(typeof value==="string"){assertCanonicalTokenPaths([value]);return}
  if(Array.isArray(value)){value.forEach(visit);return}
  if(value&&typeof value==="object")for(const [key,nested]of Object.entries(value)){assertCanonicalTokenPaths([key]);if(!["semantic","canonicalIdentity","semanticAxes","compatibility"].includes(key))visit(nested)}
 };
 visit(graph);
}

/** Import/model adapter only: migrate declared legacy axes before using the canonical model. */
export function migrateSemanticGraph<T>(graph:T):T {
 const visit=(value:unknown):unknown=>{
  if(typeof value==="string")return canonicalSemanticPath(value);
  if(Array.isArray(value))return value.map(visit);
  if(!value||typeof value!=="object")return value;
  const output:Record<string,unknown>={},sources=new Map<string,string>();
  for(const [key,nested]of Object.entries(value)){const canonical=canonicalSemanticPath(key),previous=sources.get(canonical);if(previous)throw new Error(`Semantic migration collision: ${previous} and ${key} → ${canonical}`);sources.set(canonical,key);output[canonical]=["semantic","canonicalIdentity","semanticAxes"].includes(key)?nested:visit(nested)}
  return output;
 };
 return visit(graph) as T;
}

export const CONTROL_SURFACE_ROOT='theme/default/archetypes/controlSurface'
/** Translate the relationship engine's legacy storage key into the active contract. */
export function controlPath(path:string,revision?:{prominence?:{enabled:boolean};intentReplacements?:Record<string,string>}){
 if(!revision||!path.startsWith(SURFACE_MODEL_ROOT+'/'))return path
 const local=path.slice(SURFACE_MODEL_ROOT.length).replace('/intent/neutralInverse/','/intent/neutral-inverse/')
   .replace(/^\/intent\/([^/]+)/,(_,id)=>'/intent/'+(revision.intentReplacements?.[id]??id))
 return CONTROL_SURFACE_ROOT+(revision.prominence?.enabled?local:local.replace(/\/prominence\/(low|high)(?=\/|$)/,''))
}
