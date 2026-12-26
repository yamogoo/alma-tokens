import {sameValue} from './valueEquality';
import {canonicalSemanticPath,serializeTokenPath} from "./semanticPath";
import {retiredGeometry} from "./layoutMigration";

/** Figma authoring data is opaque. Importing it never assigns Alma semantics to custom tokens. */
export interface DocumentVariableCollection {
  id: string;
  name: string;
  canonicalName?: string;
  defaultModeId: string;
  modes: Array<{modeId: string; name: string}>;
}

export interface DocumentVariable {
  id: string;
  name: string;
  collectionId: string;
  resolvedType: string;
  valuesByMode: Record<string, unknown>;
  description?: string;
  scopes?: string[];
  codeSyntax?: Record<string, string>;
  hiddenFromPublishing?: boolean;
  managed?: boolean;
  canonicalIdentity?: string;
  ownership?: 'tb-managed'|'user-owned'|'user-overridden'|'imported'|'unknown';
}
export interface DocumentVariables {
  collections: DocumentVariableCollection[];
  variables: DocumentVariable[];
}

const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const key=(collection:string,name:string)=>`${collection}\u0000${name}`;

/** Author-approved grouping migration v1. These are custom border roles, not Core owners. */
export function defaultBorderRolePath(name:string):string|undefined {
  const roles='(primary|secondary|tertiary|disabled|inverse|accent)';
  const match=name.match(new RegExp(`^theme/default/(?:color/(?:archetypes/)?|archetypes/)${roles}/border$`))??name.match(new RegExp(`^theme/default/custom/border/${roles}$`))??name.match(new RegExp(`^theme/default/color/archetypes/border/${roles}/border$`));
  return match?`theme/default/color/archetypes/border/${match[1]}/border`:undefined;
}

/** Card geometry 1.0.0 migrates known surface inputs into an optional concrete contract. */
export function legacyCardGeometryPath(name:string):string|undefined {
  const match=name.match(/^(?:theme\/default\/(?:archetype|archetypes|dimension)|component\/default\/archetypes)\/card\/(?:size\/)?(sm|md|lg)\/(padding|paddingInline|paddingBlock|radius)$/);
  if(!match)return;
  return match[2]==='padding'?undefined:`component/default/archetypes/card/size/${match[1]}/${match[2]}`;
}

// Known spelling migrations and the explicitly approved Border grouping. Product names stay opaque.
export function documentIdentity(name:string,collection?:string,resolvedType?:string):string {
  // Historical Components used the same prefix as Theme appearance. Only collection + type
  // disambiguate this geometry; never reinterpret an opaque Theme COLOR as geometry.
  if(['Components','Density'].includes(collection??'')&&resolvedType==='FLOAT')name=name.replace(/^theme\/default\/archetypes\//,'component/default/archetypes/').replace(/\/listItem\//g,'/item/').replace(/\/focus-ring\//g,'/focusRing/').replace(/^(component\/default\/archetypes)\/media(?=\/|$)/,'$1/thumbnail');
  if(name.startsWith('theme/default/color/models/surface/'))return canonicalSemanticPath(name);
  const card=legacyCardGeometryPath(name);if(card)return card;
  const border=defaultBorderRolePath(name);if(border)return border;
  const path=name.replace(/^theme\/default\/color\/(?=(?:archetypes|models|typography|control|primitive|composed)\/)/,'theme/default/')
    .replace(/^theme\/default\/color\//,'theme/default/archetypes/')
    .replace(/^theme\/default\/dimension\//,'component/default/archetypes/')
    .replace(/^theme\/default\/archetype\//,'component/default/archetypes/');
  const migrated=path.replace(/^(theme\/default\/archetypes\/sidebar)\/(background|border)$/, '$1/mode/default/$2');
  const canonical=/^(?:(?:theme|component)\/default\/|opacity\/(?:interactive|surface)\/)/.test(migrated)?canonicalSemanticPath(migrated):migrated;
  return /^theme\/default\/(?:models\/surface|control\/button)\//.test(canonical)?canonical.replace('/intent/actionLight/','/intent/actionSoft1/'):canonical;
}

/** A legacy shorthand may coexist with the already explicit contract. It remains
 * opaque author data: never merge its different values into that contract. */
export function preservedLegacySidebarIds(variables:readonly {id:string;name:string;collectionId:string;resolvedType:string;canonicalIdentity?:string}[]):Set<string>{
 const result=new Set<string>();
 for(const v of variables){
  const legacy=v.resolvedType==='COLOR'&&!v.canonicalIdentity&&v.name.match(/^theme\/default\/(?:color\/)?archetypes\/sidebar\/(background|border)$/);
  if(!legacy)continue;
  const explicit=variables.filter(other=>other.id!==v.id&&other.collectionId===v.collectionId&&other.resolvedType==='COLOR'&&new RegExp(`^theme/default/(?:color/)?archetypes/sidebar/mode/default/${legacy[1]}$`).test(other.name));
  if(explicit.length===1)result.add(v.id);
 }
 return result;
}

export function classifyDocumentVariables(snapshot:DocumentVariables,generated:Record<string,unknown>):DocumentVariables {
  const owned=new Set<string>();
  const add=(collection:string,name:unknown)=>{if(typeof name==='string'){owned.add(key(collection,documentIdentity(name)));owned.add(key(collection,documentIdentity(serializeTokenPath(name,false))))}};
  for(const [field,collection]of Object.entries({foundations:'Foundations',colors:'Colors',colorRoles:'Color Roles',opacity:'Opacity',components:'Components',themeGeometry:'Theme',platform:'Platform',canonicalTheme:'Theme'})) {
    const rows=generated[field]; if(!Array.isArray(rows))continue;
    for(const row of rows)if(object(row))add(collection,['foundations','colors','colorRoles'].includes(field)?row.name:row.canonicalIdentity??row.exportId??row.id??row.name);
  }
  const typography=generated.typography;
  if(Array.isArray(typography))for(const row of typography)if(object(row))for(const property of ['font-family','font-size','line-height','font-weight','letter-spacing','fontFamily','fontSize','lineHeight','fontWeight','letterSpacing'])add('Typography',`${row.id}/${property}`);
  const collections=new Map(snapshot.collections.map(collection=>[collection.id,collection.canonicalName??collection.name]));
 const legacySidebar=preservedLegacySidebarIds(snapshot.variables);
 return {...snapshot,variables:snapshot.variables.map(variable=>({...variable,managed:legacySidebar.has(variable.id)||defaultBorderRolePath(variable.name)||variable.name.startsWith('theme/default/custom/')||variable.ownership==='user-overridden'?false:!!retiredGeometry(variable.name)||/^component\/default\/archetypes\/sheet\//.test(variable.name)||owned.has(key(collections.get(variable.collectionId)==='Density'?'Components':collections.get(variable.collectionId)??'',documentIdentity(variable.canonicalIdentity??variable.name,collections.get(variable.collectionId),variable.resolvedType)))}))};
}

export function variableAliases(value:unknown):string[] {
  if(!object(value)&&!Array.isArray(value))return [];
  if(object(value)&&value.type==='VARIABLE_ALIAS'&&typeof value.id==='string')return [value.id,...Object.entries(value).filter(([key])=>key!=='id'&&key!=='type').flatMap(([,nested])=>variableAliases(nested))];
  return Object.values(value).flatMap(variableAliases);
}

export function rewriteVariableAliases(value:unknown,resolve:(id:string)=>string):unknown {
  if(Array.isArray(value))return value.map(item=>rewriteVariableAliases(item,resolve));
  if(!object(value))return value;
  if(value.type==='VARIABLE_ALIAS'&&typeof value.id==='string')return Object.fromEntries(Object.entries(value).map(([key,nested])=>[key,key==='id'?resolve(String(nested)):rewriteVariableAliases(nested,resolve)]));
  return Object.fromEntries(Object.entries(value).map(([name,item])=>[name,rewriteVariableAliases(item,resolve)]));
}

/** Prefer current document data, applying only edits made against the loaded baseline.
 * IDs from another file remain importable; duplicates are represented as alias-only live records.
 */
export function mergeDocumentVariables(authored:DocumentVariables|undefined,live:DocumentVariables,baseline?:DocumentVariables):DocumentVariables {
 if(!authored)return live;
 const collections=authored.collections.map(c=>live.collections.find(current=>current.id===c.id)??c);
 const sourceNames=new Map(collections.map(c=>[c.id,c.name]));
 const liveNames=new Map(live.collections.map(c=>[c.id,c.name]));
 const retained=authored.variables.filter(variable=>!baseline?.variables.some(v=>v.id===variable.id)||live.variables.some(v=>v.id===variable.id)).map(variable=>{
  const current=live.variables.find(v=>v.id===variable.id&&v.collectionId===variable.collectionId);
  if(!current)return variable;
  const original=baseline?.variables.find(v=>v.id===variable.id);
  const values={...current.valuesByMode};
  if(original)for(const [mode,value]of Object.entries(variable.valuesByMode))if(!sameValue(value,original.valuesByMode[mode])&&sameValue(current.valuesByMode[mode],original.valuesByMode[mode]))values[mode]=value;
  return {...current,valuesByMode:values};
 });
 return {
  collections:[...collections,...live.collections.map(c=>({...c,id:`live:${c.id}`}))],
  variables:[...retained,...live.variables.map(v=>{
   const duplicate=retained.some(a=>a.name===v.name&&sourceNames.get(a.collectionId)===liveNames.get(v.collectionId));
   return {...v,id:`live:${v.id}`,collectionId:`live:${v.collectionId}`,valuesByMode:rewriteVariableAliases(v.valuesByMode,id=>`live:${id}`) as Record<string,unknown>,managed:v.managed||duplicate};
  })]
 };
}
