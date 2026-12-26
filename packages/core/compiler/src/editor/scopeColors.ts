import {dsPrefix} from '@alma-tokens/tokens/prefix'
import {borderPattern} from './borderPattern';
import {themeTypography} from './themeGeometry';
import {almaCodeRoleSchema,moduleThemeAliases,resolveColorSteps,type ThemeBuilderConfig,type ThemeMode} from './domain';
import {metaColors,validateKeyShifts,validateKeyBindings} from './metaColors';
import {emptyScopes,themeRegistry,type ThemeDefinition,type ThemeRegistry,type ThemeScopes} from './themeScopes';
import {luminance,parse} from './contrast';

// Keep child theme overrides in the editable project when their parent token is disconnected.
export function activeSyntaxScopes(config:ThemeBuilderConfig, scopes:ThemeScopes):ThemeScopes {
 const {code}=config.themes.modules;
 if(code.enabled&&!code.removed?.length)return scopes;
 const inactive=new Set(almaCodeRoleSchema.filter(role=>!code.enabled||code.removed?.includes(role.id)).map(role=>role.id));
 return {...scopes,definitions:scopes.definitions.map(theme=>theme.domain!=='syntax'?theme:{
  ...theme,values:Object.fromEntries(Object.entries(theme.values).filter(([key])=>!inactive.has(key))),
 })};
}

export function scopeRegistry(config:ThemeBuilderConfig, colors:readonly {name:string}[],scopes=config.themes.default?.scopes??emptyScopes()) {
 for(const theme of scopes.definitions)if(theme.borderPattern!==undefined){
   if(!config.themes.revision||theme.domain!=='ui')throw Error('Border Pattern requires a UI theme on Core 45')
   borderPattern(theme.borderPattern)
 }
 const aliases=moduleThemeAliases(config.themes.modules,resolveColorSteps(config.colors));
 const builtins:ThemeDefinition[]=[];
 for(const mode of ['light','dark'] as const) {
  builtins.push({id:mode,domain:'ui',name:mode==='light'?'Light':'Dark',values:Object.fromEntries(metaColors(config).map(row=>[row.name,row[mode]]))});
  builtins.push({id:mode==='light'?'day':'night',domain:'syntax',name:mode==='light'?'Day':'Night',
    values:Object.fromEntries(aliases.map(row=>[row.id,row[mode]]))});
 }
 const registry=themeRegistry(builtins,activeSyntaxScopes(config,scopes),new Set(colors.map(row=>row.name)));
 const roles=colors.filter(row=>'sourceRef' in row);
 const available=new Set((roles.length?roles:colors).map(row=>row.name));
 for(const theme of scopes.definitions)if(theme.domain==='ui'){
  const effective=registry.values(theme);
  validateKeyShifts(config,uiMode(registry,theme),Object.fromEntries(Object.entries(effective).map(([name,value])=>[name,value.ref])),available,theme.name);
 }
 return registry;
}

// Check the proposed document before changing history or compiling an export.
export function validateThemeColors(config:ThemeBuilderConfig,roles:readonly {name:string}[],palette:readonly {name:string}[]) {
 validateKeyBindings(config,roles);
 if(config.themes.default?.scopes)scopeRegistry(config,[...palette,...roles]);
}

export function uiMode(registry:ThemeRegistry,theme:ThemeDefinition):ThemeMode {
 while(theme.extends)theme=registry.lookup('ui',theme.extends);
 return theme.id==='dark'?'dark':'light';
}

export function uiThemeConfig(config:ThemeBuilderConfig,registry:ThemeRegistry,theme:ThemeDefinition) {
 const mode=uiMode(registry,theme);
 const {color:values}=registry.authoring(theme.id);
 const draft=JSON.parse(JSON.stringify(config)) as ThemeBuilderConfig;
 for(const [name,color] of Object.entries(draft.themes.default?.meta?.color??{})) {
  color[mode]=values[name].ref;
  if(color.fromSurface && values[name].from!==mode)delete color.fromSurface[mode];
 }
 const lineage=registry.lineage(theme)
 if(draft.themes.revision && lineage.some(t=>t.borderPattern)){
   const inherited=Object.assign({},draft.themes.revision.borderPattern,...lineage.slice(0,-1).map(t=>t.borderPattern))
   draft.themes.revision.borderPattern={...inherited,...theme.borderPattern}
 }
 const layers=[{id:'default',geometry:draft.themes.default?.geometry},...lineage];
 if(layers.some(layer=>layer.geometry)) {
  draft.typography=themeTypography(draft.typography,layers).effective;
  if(draft.themes.default)delete draft.themes.default.geometry;
 }
 if(draft.themes.default)delete draft.themes.default.scopes;
 draft.axes!.selection.appearance=mode;
 return {mode,draft};
}

export function syntaxDeclarations(values:ReturnType<ThemeRegistry['values']>,tone:(ref:string)=>string) {
 return Object.fromEntries(Object.entries(values).map(([role,{ref}])=>[
  '--'+dsPrefix+'-color-extension-'+role.replaceAll('/','-'),tone(ref)
 ]))
}

export function syntaxWarnings(values:ReturnType<ThemeRegistry['values']>,colors:Map<string,string>,minimum:number) {
 if(!values['code/surface/background'])return [];
 const background=luminance(parse(colors.get(values['code/surface/background'].ref)!)!);
 const warnings:string[]=[];
 for(const [role,{ref,from}] of Object.entries(values)) {
  if(!role.startsWith('code/syntax/')&&!['code/surface/foreground','code/surface/line-number','code/surface/line-number-active'].includes(role))continue;
  const fg=luminance(parse(colors.get(ref)!)!);
  const ratio=(Math.max(background,fg)+.05)/(Math.min(background,fg)+.05);
  if(ratio<minimum)warnings.push(role+' · '+from+' · '+ref+' on '+values['code/surface/background'].ref+' · '+ratio.toFixed(2)+':1');
 }
 return warnings;
}

export type ScopeStyles=Record<string,Record<string,string>>;
export type ScopeData={manifest:import('@alma-tokens/colors').ColorManifest;seeds:Record<string,string>;builtins:ThemeDefinition[];scopes:ThemeScopes;styles:ScopeStyles;palette:Record<string,string>};
