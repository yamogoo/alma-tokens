import {keyColorReference} from './keyColorReference';
import {canonicalSemanticPath,semanticAxes} from '../semanticPath';
import type {ThemeBuilderConfig,ThemeMode,SemanticAlias,ResolvedAlias} from './domain';
import {buildAxisTree,branchPaths} from './axisTree';
export const INTERACTIVE_BASE_MODEL_VERSION=1 as const;

/** Configuration relationships, scoped independently of Semantic/Core token identities. */
export interface InteractiveBaseColors {
 /** Default bindings sit below authored branches, including the all-Surface scope. */
 defaults?:Record<string,string>;
 offsets?: Record<string,Partial<Record<ThemeMode,Record<string,number>>>>;
 version:typeof INTERACTIVE_BASE_MODEL_VERSION;branches:Record<string,Partial<Record<ThemeMode,string>>>}

/** The existing Core treatment foreground seed rule, shared with its schema. */
export function interactiveBackgroundSeed(intent:string,mode:ThemeMode):string {
 return intent==='neutralInverse'?`neutral/${mode==='light'?950:50}`:`${intent}/500`;
}

export function interactiveForegroundSeed(family:string,treatment:string,mode:ThemeMode):string {
 const inverse=family==='neutralInverse';if(inverse)family='neutral';
 return treatment==="subtle"||treatment==="transparent"||treatment==="outline"?`${family}/${mode==="light"?800:200}`:`${family}/${inverse?(mode==='light'?50:950):family==="warning"?950:50}`;
}

export function resolveBaseColor(model:InteractiveBaseColors|undefined,path:string,mode:ThemeMode):{reference:string;source:string;inherited?:boolean}|undefined {
 const parts=path.split('/');
 while(parts.length){const source=parts.join('/'),reference=model?.branches[source]?.[mode];if(reference)return {reference,source};parts.pop()}
 const source=path.split('/').slice(0,6).join('/');
 const reference=model?.defaults?.[source];
 if(reference)return {source,reference,inherited:true};
}

export function isExplicitValue(value:Partial<SemanticAlias>|undefined,mode:ThemeMode):boolean {
 return Boolean(value?.[mode]&&(value[`${mode}Origin`]==='user'||value[`${mode}Origin`]===undefined));
}

export function interactiveAppearanceAliases(theme:ResolvedAlias[],root:string):ResolvedAlias[]{
 return theme.filter(alias=>alias.id.startsWith(root+'/')&&semanticAxes(alias.id).state!==undefined&&alias.extension!=='custom');
}

export function interactiveAppearanceTree(theme:ResolvedAlias[],root:string){
 const trees=buildAxisTree(interactiveAppearanceAliases(theme,root),alias=>alias.id,key=>key.charAt(0).toUpperCase()+key.slice(1));
 return trees[0]?.children[0]?.children[0]?.children??[];
}

export function interactiveBaseBranches(theme:ResolvedAlias[],root:string):Set<string>{
 return new Set(branchPaths(interactiveAppearanceAliases(theme,root).map(alias=>({path:alias.id,type:'color',role:alias.id.split('/').at(-1)!,references:{light:alias.light,dark:alias.dark}}))).filter(path=>path===root||path.startsWith(root+'/')));
}

export function profileBaseColor(aliases:SemanticAlias[],path:string,mode:ThemeMode):string|undefined {
 const candidates=aliases.filter(alias=>alias.id.endsWith('/background')).filter(alias=>{const parent=canonicalSemanticPath(alias.id).slice(0,-'/background'.length);return parent===path||parent.startsWith(path+'/')||path.startsWith(parent+'/')});
 const low=candidates.filter(alias=>semanticAxes(canonicalSemanticPath(alias.id)).prominence==='low');
 const references=new Set((!semanticAxes(path).prominence&&low.length?low:candidates).map(alias=>alias[mode]));return references.size===1?[...references][0]:undefined;
}

export function setInteractiveBase(config:ThemeBuilderConfig,path:string,mode:ThemeMode,reference:string):void {
 config.themes.surfaceBases??={version:INTERACTIVE_BASE_MODEL_VERSION,branches:{}};
 config.themes.surfaceBases.branches[path]??={};config.themes.surfaceBases.branches[path][mode]=keyColorReference(reference);
}

export function resetInteractiveBase(config:ThemeBuilderConfig,path:string,mode:ThemeMode):void {
 const offsets=config.themes.surfaceBases?.offsets?.[path];if(offsets)delete offsets[mode];
 const branches=config.themes.surfaceBases?.branches;if(!branches?.[path])return;delete branches[path][mode];if(!Object.keys(branches[path]).length)delete branches[path];
}

/** Only the selected mode is authored. The other mode keeps normal generation. */
export function configuredForegroundOverride(config:ThemeBuilderConfig,path:string,mode:ThemeMode):SemanticAlias|undefined {
 if(semanticAxes(path).state!=="default"||!path.endsWith("/foreground"))return;
 const basePath=path.replace("/state/default","");return config.themes.aliases.find(alias=>alias.id===basePath&&alias[`${mode}Origin`]==="user");
}

export function appearanceMapping(config:ThemeBuilderConfig,path:string,mode?:ThemeMode):SemanticAlias|undefined {
 // The generator applies mappings in order. An automatic mode passes through to the prior mapping.
 return [...config.themes.default?.bindings??[],...config.themes.componentOverrides??[]].reverse().find(alias=>canonicalSemanticPath(alias.id)===path&&(!mode||alias[`${mode}Origin`]!=='auto'));
}

export function resetAppearanceMapping(config:ThemeBuilderConfig,path:string,mode:ThemeMode):void {
 if(!appearanceMapping(config,path))return;
 const otherMode=mode==='light'?'dark':'light';
 const keep=(alias:SemanticAlias)=>{
  if(canonicalSemanticPath(alias.id)!==path)return true;
  alias[`${mode}Origin`]='auto';delete alias[`${mode}OpacityRef`];
  return alias[`${otherMode}Origin`]!=='auto';
 };
 if(config.themes.default?.bindings)config.themes.default.bindings=config.themes.default.bindings.filter(keep);
 if(config.themes.componentOverrides)config.themes.componentOverrides=config.themes.componentOverrides.filter(keep);
}

export function setInteractiveValue(config:ThemeBuilderConfig,path:string,mode:ThemeMode,reference:string,current:SemanticAlias):void {
 config.themes.surfaceBases??={version:INTERACTIVE_BASE_MODEL_VERSION,branches:{}};
 const linked=appearanceMapping(config,path);
 if(linked){linked[mode]=reference;linked[`${mode}Origin`]='user';return}
 const overrides=config.themes.stateOverrides??={};overrides[path]??={light:current.light,dark:current.dark,lightOrigin:'auto',darkOrigin:'auto'};
 overrides[path][mode]=reference;overrides[path][`${mode}Origin`]='user';
}

export function resetInteractiveValue(config:ThemeBuilderConfig,path:string,mode:ThemeMode,resetOpacity=true):void {
 config.themes.surfaceBases??={version:INTERACTIVE_BASE_MODEL_VERSION,branches:{}};
 // A relink/reference override has precedence over a generated state override.
 resetAppearanceMapping(config,path,mode);
 const state=config.themes.stateOverrides?.[path];if(state){state[`${mode}Origin`]='auto';delete state[`${mode}OpacityRef`];const other=mode==='light'?'dark':'light';if(state[`${other}Origin`]==='auto')delete config.themes.stateOverrides![path]}
 const configured=configuredForegroundOverride(config,path,mode);
 if(configured){const axes=semanticAxes(configured.id);configured[mode]=interactiveForegroundSeed(axes.intent!,axes.treatment!,mode);configured[`${mode}Origin`]='auto'}
 const transparency=config.themes.transparency.overrides[path];if(resetOpacity&&transparency){delete transparency[mode];if(!Object.keys(transparency).length)delete config.themes.transparency.overrides[path]}
}
