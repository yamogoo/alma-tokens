import {controlPath,CONTROL_SURFACE_ROOT,canonicalSemanticPath,semanticAxes,SURFACE_MODEL_ROOT} from '../semanticPath';
import {isExplicitValue} from './interactiveInheritance';
import {shiftSurfaceTone,usesOpacityStateGeneration,effectiveSurfaceBorderToneOffset,type SurfaceStateToneOffsets} from './surfaceModel';
import type {ColorToken,ColorTreatment,ResolvedAlias,ThemeBuilderConfig,ThemeMode} from './domain';

/** Derive Surface borders after background overrides and prominence have resolved. */
export function deriveSurfaceBorders(config:ThemeBuilderConfig,theme:ResolvedAlias[],colors:ColorToken[]):ResolvedAlias[] {
 const revision=config.themes.revision;
 const model=config.themes.surfaceModel;if(model?.version!==3)return theme;
 const output=theme.map(token=>({...token})),byId=new Map(output.map(token=>[canonicalSemanticPath(token.exportId??token.id),token]));
 const palette=new Map(colors.map(color=>[color.name,color]));
 const configured=new Map(config.themes.aliases.map(token=>[controlPath(canonicalSemanticPath(token.id),revision),token]));
 const states=new Map(Object.entries(config.themes.stateOverrides??{}).map(([id,value])=>[controlPath(canonicalSemanticPath(id),revision),value]));
 const resolveColor=(reference:string,mode:ThemeMode,seen=new Set<string>()):ColorToken|undefined=>{
  if(palette.has(reference))return palette.get(reference);
  const id=canonicalSemanticPath(reference);if(seen.has(id))return;seen.add(id);
  const token=byId.get(id);return token?resolveColor(token[`${mode}ColorValue`]?.colorRef??token[mode],mode,seen):undefined;
 };
 const opacity=(token:ResolvedAlias,mode:ThemeMode,seen=new Set<string>()):string|undefined=>{
  const direct=token[`${mode}ColorValue`]?.opacityRef??token[`${mode}OpacityRef`]??token[`${mode}AlphaRef`];if(direct)return direct;
  if(seen.has(token.id))return;seen.add(token.id);const source=byId.get(canonicalSemanticPath(token[mode]));return source?opacity(source,mode,seen):undefined;
 };
 const statePattern=config.themes.statePattern;
 const borders=output.filter(token=>{
  const id=canonicalSemanticPath(token.exportId??token.id);
  return id.endsWith('/border')&&token.extension!=='custom'&&id.startsWith((revision?CONTROL_SURFACE_ROOT:SURFACE_MODEL_ROOT)+'/');
 });
 for(const token of borders){
  const id=canonicalSemanticPath(token.exportId??token.id);
  const backgroundId=id.replace(/\/border$/,'/background');
  const background=byId.get(backgroundId);if(!background)continue;
  const seed=configured.get(id.replace(/\/state\/[^/]+/,'')),state=states.get(id);
  const axes=semanticAxes(id),treatment=axes.treatment as ColorTreatment,stateName=axes.state;
  const tones=effectiveSurfaceBorderToneOffset(model,statePattern,treatment);
  const treatmentPattern=statePattern.treatmentPatterns?.[treatment];
  const channelPatterns=treatmentPattern?treatmentPattern.channelToneOffsets:statePattern.channelToneOffsets;
  const borderOffsets=usesOpacityStateGeneration(statePattern,config.themes.transparency,treatment)?undefined:channelPatterns?.border;
  const stateOffset=stateName&&stateName!=='default'?borderOffsets?.[stateName as keyof SurfaceStateToneOffsets]:undefined;
  const defaultBackground=stateOffset!==undefined?byId.get(backgroundId.replace(/\/state\/[^/]+\//,'/state/default/')):undefined;
  for(const mode of ['light','dark']as const){
   if(token[`${mode}Origin`]==='user'||isExplicitValue(seed,mode)||isExplicitValue(state,mode))continue;
   const protection=config.themes.surfaceModel?.protectedSources;
   if(protection?.[id]?.[mode]||protection?.[background.id]?.[mode]||token.prominenceDerivation?.modes[mode]?.status==='unresolved'||background.prominenceDerivation?.modes[mode]?.status==='unresolved')continue;
   const defaultSource=defaultBackground?resolveColor(defaultBackground[`${mode}ColorValue`]?.colorRef??defaultBackground[mode],mode):undefined;
   const source=defaultSource??resolveColor(background[`${mode}ColorValue`]?.colorRef??background[mode],mode);if(!source)continue;
   const family=source.name.slice(0,source.name.lastIndexOf('/')),scale=colors.filter(color=>(!color.supplemental || color.name===source.name) && color.name.startsWith(family+'/'));
   // Preserve the existing border contrast direction, including inverse surfaces.
   const direction=source.step<500?1:source.step>500?-1:mode==='light'?1:-1;
   const offset=defaultSource?stateOffset!:tones;
   const shifted=shiftSurfaceTone(scale,source.name,offset*direction,'light');
   const opacityRef=opacity(token,mode);
   token[mode]=shifted.reference;token[`${mode}Origin`]='inherited';token[`${mode}Hex`]=palette.get(shifted.reference)?.hex;
   token[`${mode}ColorValue`]=opacityRef?{colorRef:shifted.reference,opacityRef}:undefined;
   token[`${mode}OpacityRef`]=opacityRef;token[`${mode}Materialized`]=undefined;
   if(!revision||revision.prominence?.enabled)token.prominenceDerivation={version:3,source:defaultSource?defaultBackground!.id:background.id,channel:'border',modes:{...token.prominenceDerivation?.modes,[mode]:{status:shifted.status,from:source.name,to:shifted.reference,toneOffset:offset,...shifted.status==='boundary'?{reason:'Border offset clamped to the available palette boundary'}:{}}}};
  }
 }
 return output;
}
