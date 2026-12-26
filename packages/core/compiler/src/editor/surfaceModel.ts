import {canonicalSemanticPath,semanticAxes,resolveSemanticIdentity,SURFACE_MODEL_ROOT,SURFACE_INTENTS,COLOR_TREATMENTS} from '../semanticPath';
import {isMetaColor,offsetStep} from './metaColors';
import {isExplicitValue} from './interactiveInheritance';
import type {ColorToken,ColorTreatment,FoundationToken,ResolvedAlias,SemanticAlias,StateColorStrategy,ThemeBuilderConfig,InteractionState} from './domain';

interface SurfaceModelPreservation {
 protectedSources?:Record<string,Partial<Record<'light'|'dark',string>>>;
 legacyFigmaValues?:{version:1;variableIds:string[];previousAliases?:SemanticAlias[];previousStateOverrides?:NonNullable<ThemeBuilderConfig['themes']['stateOverrides']>};
}

/** Kept as an explicit compatibility input; new configurations use the Low-based model. */
export interface LegacySurfaceModelConfig extends SurfaceModelPreservation {
 version:2;prominences:['high','medium','low'];
 medium:{source:'high';steps:1;direction:'toward-page';metric:'linear-rgb-distance'};
 low:{source:'high';pageOffset:1;stateRule:'source-position-delta';direction:'from-page-toward-source';metric:'linear-rgb-distance'};
}

export type SurfaceStateToneOffsets = Record<Exclude<InteractionState, 'default'>, number>;
export const colorChannels = ['background', 'foreground', 'border'] as const;
export type SurfaceStateChannel = typeof colorChannels[number];
/** Foreground states shift from Default Foreground; authored Border states shift from Default Background. */
export type SurfaceChannelToneOffsets = Partial<Record<Exclude<SurfaceStateChannel, 'background'>, Partial<SurfaceStateToneOffsets>>>;
export interface SurfaceTreatmentStatePattern {
 strategy: StateColorStrategy;
 toneOffsets: SurfaceStateToneOffsets;
 channelToneOffsets?: SurfaceChannelToneOffsets;
 /** Palette steps from the treatment foreground seed for Default only, before contrast adjustment. */
 foregroundToneOffset?: number;
 /** Optional Default Border offset from Background for this treatment. */
 borderToneOffset?: number;
}
export const DEFAULT_SURFACE_BORDER_TONE_OFFSET = 0;
export const DEFAULT_SURFACE_STATE_TONES: Readonly<SurfaceStateToneOffsets> = Object.freeze({
 hover: 1, pressed: 2, focused: 1, selected: 1, disabled: -1,
});

export function usesAlmaSurfacePattern({platform, foundations, systemPresetId}: ThemeBuilderConfig) {
 return platform.adapter === 'alma' && foundations.profile !== 'desktop-modern-ide' &&
  (systemPresetId === 'alma-default' || systemPresetId === 'custom');
}

export function defaultSurfaceTreatmentPattern(treatment: ColorTreatment, config?: ThemeBuilderConfig): SurfaceTreatmentStatePattern {
 const pattern: SurfaceTreatmentStatePattern = {strategy:'auto',toneOffsets:{...DEFAULT_SURFACE_STATE_TONES}};
 if (treatment === 'solid' && (!config || usesAlmaSurfacePattern(config))) {
  pattern.channelToneOffsets = {
   foreground: {hover:-1,pressed:-2,focused:0,selected:0,disabled:-9},
   border: {hover:-3,pressed:-1,focused:-1,selected:-1,disabled:-2},
  };
  pattern.borderToneOffset = -1;
 }
 if (treatment === 'subtle') {
  pattern.borderToneOffset = 5;
  pattern.channelToneOffsets = {
   foreground: {...DEFAULT_SURFACE_STATE_TONES},
   border: {hover:6,pressed:7,focused:6,selected:6,disabled:3},
  };
 }
 return pattern;
}

export function surfaceStateStrategy(pattern?: ThemeBuilderConfig['themes']['statePattern'], treatment?: ColorTreatment): StateColorStrategy {
 return (treatment ? pattern?.treatmentPatterns?.[treatment]?.strategy : undefined) ?? pattern?.strategy ?? 'auto';
}

export function usesOpacityStateGeneration(
 pattern: ThemeBuilderConfig['themes']['statePattern'],
 transparency?: ThemeBuilderConfig['themes']['transparency'],
 treatment?: ColorTreatment,
): boolean {
 const strategy = surfaceStateStrategy(pattern, treatment);
 return strategy === 'alpha-overlay' ||
  (strategy === 'auto' && transparency?.preset !== undefined && transparency.preset !== 'opaque');
}

/** State offsets are measured from the base tone. Older tone patterns are
 * retained, while the historical 1/1/1 defaults gain the distinct Pressed tone.
 * Legacy percentage-based state settings never become palette step counts. */
export function effectiveSurfaceStateTones(
 pattern: ThemeBuilderConfig['themes']['statePattern'],
 transparency?: ThemeBuilderConfig['themes']['transparency'],
 channel: SurfaceStateChannel = 'background',
 treatment?: ColorTreatment,
): SurfaceStateToneOffsets {
 const defaults = DEFAULT_SURFACE_STATE_TONES;
 const legacyDefault = pattern.hover === 1 && pattern.pressed === 1 && pattern.focused === 1;
 const inherited = usesOpacityStateGeneration(pattern, transparency) || legacyDefault
  ? defaults
  : { hover: Math.round(pattern.hover), pressed: Math.round(pattern.pressed), focused: Math.round(pattern.focused), selected: Math.round(pattern.pressed), disabled: defaults.disabled };
 const tones = { ...inherited };
 const treatmentPattern = treatment ? pattern.treatmentPatterns?.[treatment] : undefined;
 const channelPatterns = treatmentPattern ? treatmentPattern.channelToneOffsets : pattern.channelToneOffsets;
 const channelOffsets = channel === 'background' ? undefined : channelPatterns?.[channel];
 for (const state of Object.keys(defaults) as Array<keyof SurfaceStateToneOffsets>) {
  const shared = (treatmentPattern?.toneOffsets ?? pattern.toneOffsets)?.[state], local = channelOffsets?.[state];
  if (shared !== undefined) tones[state] = shared;
  if (local !== undefined) tones[state] = local;
  if (!Number.isSafeInteger(tones[state])) throw new Error('Surface state offsets must be whole numbers of tones.');
 }
 return tones;
}

/** A treatment owns its own pattern once edited. Older documents supply the initial shared values. */
export function effectiveSurfaceTreatmentPattern(pattern: ThemeBuilderConfig['themes']['statePattern'], treatment: ColorTreatment, transparency?: ThemeBuilderConfig['themes']['transparency']): SurfaceTreatmentStatePattern {
 const local = pattern.treatmentPatterns?.[treatment];
 const channels = local ? local.channelToneOffsets : pattern.channelToneOffsets;
 return {
  strategy: surfaceStateStrategy(pattern, treatment),
  toneOffsets: effectiveSurfaceStateTones(pattern, transparency, 'background', treatment),
  ...(local?.foregroundToneOffset !== undefined ? {foregroundToneOffset:local.foregroundToneOffset} : {}),
  ...(local?.borderToneOffset !== undefined ? {borderToneOffset:local.borderToneOffset} : {}),
  ...(channels ? {channelToneOffsets: {
   ...(channels.foreground ? {foreground: {...channels.foreground}} : {}),
   ...(channels.border ? {border: {...channels.border}} : {}),
  }} : {}),
 };
}

export function editableSurfaceTreatmentPattern(themes: ThemeBuilderConfig['themes'], treatment: ColorTreatment) {
 const pattern = themes.statePattern;
 pattern.treatmentPatterns ??= {};
 return pattern.treatmentPatterns[treatment] ??= effectiveSurfaceTreatmentPattern(pattern, treatment, themes.transparency);
}

export function effectiveSurfaceForegroundToneOffset(pattern: ThemeBuilderConfig['themes']['statePattern'], treatment: ColorTreatment): number {
 const offset=pattern.treatmentPatterns?.[treatment]?.foregroundToneOffset;
 if(offset===undefined)return 0;
 if(!Number.isSafeInteger(offset))throw new Error('Surface foreground offset must be a whole number of tones.');
 return offset;
}

export function effectiveSurfaceBorderToneOffset(model: SurfaceModelConfig | undefined, pattern: ThemeBuilderConfig['themes']['statePattern'], treatment: ColorTreatment): number {
 const offset = pattern.treatmentPatterns?.[treatment]?.borderToneOffset ?? (model?.version === 3 ? model.borderToneOffset : undefined) ?? DEFAULT_SURFACE_BORDER_TONE_OFFSET;
 if (!Number.isSafeInteger(offset)) throw new Error('Surface border offset must be a whole number of tones.');
 return offset;
}

export type SurfaceProminence='low'|'medium'|'high';
export type ProminenceTones=Record<SurfaceProminence,number>;
export interface SurfaceToneModelConfig extends SurfaceModelPreservation {
 version:3;prominences:['low','medium','high'];base:'low';
 direction:'light-up-dark-down';metric:'palette-position';
 /** Low adjusts the base input; Medium and High are offsets from the resulting Low. */
 tones:ProminenceTones;
 /** Shared Border offset from each resolved Background; authored Border colors take precedence. */
 borderToneOffset?:number;
 overrides:Record<string,{tones?:Partial<ProminenceTones>;treatments?:Record<string,Partial<ProminenceTones>>}>;
}

export type SurfaceModelConfig=LegacySurfaceModelConfig|SurfaceToneModelConfig;
export const legacySurfaceModel=():LegacySurfaceModelConfig=>({version:2,prominences:['high','medium','low'],medium:{source:'high',steps:1,direction:'toward-page',metric:'linear-rgb-distance'},low:{source:'high',pageOffset:1,stateRule:'source-position-delta',direction:'from-page-toward-source',metric:'linear-rgb-distance'}});
export const defaultSurfaceModel=():SurfaceToneModelConfig=>({version:3,prominences:['low','medium','high'],base:'low',direction:'light-up-dark-down',metric:'palette-position',tones:{low:0,medium:1,high:2},borderToneOffset:DEFAULT_SURFACE_BORDER_TONE_OFFSET,overrides:{}});
export function effectiveProminenceTones(settings:SurfaceModelConfig|undefined,path:string):ProminenceTones {
 const model=settings?.version===3?settings:defaultSurfaceModel(),result={...model.tones};
 const axes=semanticAxes(canonicalSemanticPath(path)),intent=model.overrides[axes.intent];
 Object.assign(result,intent?.tones,intent?.treatments?.[axes.treatment]);
 return result;
}

export function assertSurfaceModel(value:SurfaceModelConfig):void {
 if(value.legacyFigmaValues&&value.legacyFigmaValues.version!==1)throw new Error('Unsupported legacy Figma value migration version.');
 if(value.version===3){
  if(value.borderToneOffset!==undefined&&!Number.isSafeInteger(value.borderToneOffset))throw new Error('Surface border offset must be a whole number of tones.');
  if(value.prominences?.join('|')!=='low|medium|high'||value.base!=='low'||value.direction!=='light-up-dark-down'||value.metric!=='palette-position'||!value.tones||!value.overrides||typeof value.overrides!=='object'||Array.isArray(value.overrides))throw new Error('Unsupported Surface generation contract; expected v3 Low-based tones.');
  const valid=(tones:Partial<ProminenceTones>)=>tones&&typeof tones==='object'&&!Array.isArray(tones)&&Object.entries(tones).every(([key,n])=>['low','medium','high'].includes(key)&&Number.isSafeInteger(n));
  if(!valid(value.tones)||!['low','medium','high'].every(key=>Object.hasOwn(value.tones,key))||Object.entries(value.overrides).some(([intent,branch])=>!(SURFACE_INTENTS as readonly string[]).includes(intent)||!branch||typeof branch!=='object'||Array.isArray(branch)||Object.keys(branch).some(key=>!['tones','treatments'].includes(key))||branch.tones!==undefined&&!valid(branch.tones)||branch.treatments!==undefined&&(!branch.treatments||typeof branch.treatments!=='object'||Array.isArray(branch.treatments)||Object.entries(branch.treatments).some(([treatment,tones])=>!(COLOR_TREATMENTS as readonly string[]).includes(treatment)||!valid(tones)))))throw new Error('Surface prominence tones must be integers; overrides are scoped to an Intent or Treatment.');
  return;
 }
 if(value.version!==2||value.prominences?.join('|')!=='high|medium|low'||value.medium?.source!=='high'||value.medium.steps!==1||value.medium.direction!=='toward-page'||value.medium.metric!=='linear-rgb-distance'||value.low?.source!=='high'||value.low.pageOffset!==1||value.low.stateRule!=='source-position-delta'||value.low.direction!=='from-page-toward-source'||value.low.metric!=='linear-rgb-distance')throw new Error('Unsupported Surface generation contract; expected v2 high/medium/low.');
}

export interface SurfaceDerivation {version:2|3;source:string;channel:string;modes:Partial<Record<'light'|'dark',{status:'derived'|'inherited'|'authored'|'boundary'|'unresolved';reason?:string;from?:string;to?:string;toneOffset?:number}>>}
type RGBA={r:number;g:number;b:number;a:number};
const hexColor=(hex:string):RGBA|undefined=>{
 if(!/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(hex))return;
 return {r:parseInt(hex.slice(1,3),16)/255,g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255,a:hex.length===9?parseInt(hex.slice(7,9),16)/255:1};
};
const linear=(x:number)=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
const distance=(a:RGBA,b:RGBA)=>['r','g','b'].reduce((n,key)=>n+(linear(a[key as 'r'])-linear(b[key as 'r']))**2,0);
const over=(color:RGBA,alpha:number,page:RGBA):RGBA=>({r:color.r*alpha+page.r*(1-alpha),g:color.g*alpha+page.g*(1-alpha),b:color.b*alpha+page.b*(1-alpha),a:1});
/** Select only an immediate available neighbour. No palette generation, mode sign or opacity changes. */
export function adjacentTowardPage(palette:Array<{name:string;step:number;hex:string}>,source:string,page:RGBA,opacity=1):{reference:string;status:'derived'|'boundary'} {
 const scale=[...new Map(palette.map(c=>[c.step,c])).values()].sort((a,b)=>a.step-b.step),index=scale.findIndex(c=>c.name===source),initial=index>=0?hexColor(scale[index].hex):undefined;
 if(!initial)return {reference:source,status:'boundary'};
 const current=distance(over(initial,initial.a*opacity,page),page);
 const candidates=[index-1,index+1].filter(i=>i>=0&&i<scale.length).map(i=>{const color=hexColor(scale[i].hex);return {token:scale[i],distance:color?distance(over(color,color.a*opacity,page),page):Infinity}}).filter(c=>c.distance<current).sort((a,b)=>a.distance-b.distance||a.token.step-b.token.step);
 return candidates.length?{reference:candidates[0].token.name,status:'derived'}:{reference:source,status:'boundary'};
}

/** Choose a real palette position next to the closest Page position, toward High.
 * Clamp to Medium when the palette has no room for a distinct underlay. */
export function nearPage(palette:Array<{name:string;step:number;hex:string}>,source:string,page:RGBA,opacity=1,defaultSource=source):{reference:string;status:'derived'|'boundary'} {
 if(opacity===0)return {reference:source,status:'boundary'};
 const scale=[...new Map(palette.map(c=>[c.step,c])).values()].sort((a,b)=>a.step-b.step);
 const sourceIndex=scale.findIndex(c=>c.name===source);if(sourceIndex<0)return {reference:source,status:'boundary'};
 const metric=(i:number)=>{const color=hexColor(scale[i].hex);return color?distance(over(color,color.a*opacity,page),page):Infinity};
 const anchor=scale.map((_,i)=>i).sort((a,b)=>metric(a)-metric(b)||a-b)[0];
 const configuredDefault=scale.findIndex(c=>c.name===defaultSource),defaultIndex=configuredDefault<0?sourceIndex:configuredDefault,base=anchor+Math.sign(defaultIndex-anchor);
 const offset=Math.max(0,Math.min(scale.length-1,base+sourceIndex-defaultIndex)),medium=adjacentTowardPage(palette,source,page,opacity),mediumIndex=scale.findIndex(c=>c.name===medium.reference);
 const candidate=scale[offset]&&metric(offset)<=metric(mediumIndex)?offset:mediumIndex;
 return {reference:scale[candidate].name,status:candidate===sourceIndex?'boundary':'derived'};
}
/** High uses the existing engine; other prominences preserve authored values and opacity. */
function deriveLegacyProminences(theme:ResolvedAlias[],aliases:SemanticAlias[],colors:ColorToken[],overrides:NonNullable<ThemeBuilderConfig['themes']['stateOverrides']>,opacity:ThemeBuilderConfig['opacity'],foundations:FoundationToken[],bases?:ThemeBuilderConfig['themes']['surfaceBases'],settings?:SurfaceModelConfig):ResolvedAlias[]{
 const colorByName=new Map(colors.map(c=>[c.name,c])),byId=new Map(theme.flatMap(t=>[[t.id,t],[t.exportId??t.id,t]] as Array<[string,ResolvedAlias]>)),configured=new Map(aliases.map(a=>[canonicalSemanticPath(a.id),a]));
 const authored=new Map(Object.entries(overrides).map(([id,value])=>[canonicalSemanticPath(id),value]));
 const primitive=new Map(foundations.map(f=>[f.name,Number(f.value)])),roles=new Map(opacity.map(o=>[o.id,o.reference]));
 const opacityValue=(reference:string|undefined):number|undefined=>{if(!reference)return 1;const seen=new Set<string>();let ref=reference;while(!seen.has(ref)){seen.add(ref);if(primitive.has(ref))return primitive.get(ref);const next=roles.get(ref);if(!next)return;ref=next;}return;};
 const resolve=(reference:string,mode:'light'|'dark',seen=new Set<string>()):{color:RGBA;palette?:ColorToken}|undefined=>{
  if(seen.has(reference))return;seen.add(reference);
  const literal=hexColor(reference);if(literal)return {color:literal};
  const palette=colorByName.get(reference);if(palette){const color=hexColor(palette.hex);return color?{color,palette}:undefined;}
  const token=byId.get(canonicalSemanticPath(reference));if(!token)return;
  const composition=token[`${mode}ColorValue`],source=resolve(composition?.colorRef??token[mode],mode,seen),alpha=opacityValue(composition?.opacityRef??token[`${mode}OpacityRef`]??token[`${mode}AlphaRef`]);
  return source&&alpha!==undefined?{...source,color:{...source.color,a:source.color.a*alpha}}:undefined;
 };

 const output=[...theme];
 for(const source of theme){
  const axes=semanticAxes(source.id);
  if(!source.id.startsWith(SURFACE_MODEL_ROOT+'/')||axes.prominence!=='high')continue;
  for(const prominence of ['medium','low'] as const){
  const id=source.id.replace('/prominence/high/',`/prominence/${prominence}/`),channel=id.split('/').at(-1)!,target={...source,id,exportId:id,canonicalIdentity:id,semanticAxes:semanticAxes(id),semantic:resolveSemanticIdentity(id),prominenceDerivation:{version:2,source:source.id,channel,modes:{}} as SurfaceDerivation};
  const inherit=(mode:'light'|'dark')=>{target[mode]=source.id;target[`${mode}ColorValue`]=undefined;target[`${mode}OpacityRef`]=undefined;target[`${mode}AlphaRef`]=undefined;target[`${mode}Alpha`]=undefined;target[`${mode}Materialized`]=undefined;target[`${mode}Origin`]='inherited';};
  for(const mode of ['light','dark'] as const){
   const explicit=authored.get(id),template=configured.get(id.replace(/\/state\/[^/]+/,''));
   const base=Object.entries(bases?.branches??{}).filter(([path,value])=>(id===path||id.startsWith(path+'/'))&&semanticAxes(path).prominence===prominence&&value[mode]).sort((a,b)=>b[0].length-a[0].length)[0]?.[1][mode];
   const override=isExplicitValue(explicit,mode)?explicit:isExplicitValue(template,mode)?template:undefined;
   if(override||base){
    const reference=override?.[mode]??base!;
    target[mode]=canonicalSemanticPath(reference);target[`${mode}Origin`]='user';
    const ref=override?.[`${mode}OpacityRef`]??(reference.startsWith('theme/')?undefined:source[`${mode}ColorValue`]?.opacityRef??source[`${mode}OpacityRef`]??source[`${mode}AlphaRef`]);
    target[`${mode}ColorValue`]=ref?{colorRef:target[mode],opacityRef:ref}:undefined;target[`${mode}OpacityRef`]=ref;target[`${mode}AlphaRef`]=undefined;target[`${mode}Alpha`]=ref?opacityValue(ref):undefined;target[`${mode}Materialized`]=undefined;
    const resolved=resolve(reference,mode);target[`${mode}Hex`]=resolved?'#'+[resolved.color.r,resolved.color.g,resolved.color.b].map(value=>Math.round(value*255).toString(16).padStart(2,'0')).join(''):undefined;
    target.prominenceDerivation.modes[mode]={status:'authored'};continue;
   }
   const protectedReason=settings?.protectedSources?.[source.id]?.[mode];if(protectedReason){inherit(mode);target.prominenceDerivation.modes[mode]={status:'unresolved',reason:protectedReason};continue;}
   if(channel==='foreground'){
    inherit(mode);
    if(prominence==='low'){
     // Near-Page surfaces reuse the existing intent-bearing Subtle foreground,
     // including its state opacity exactly once through the alias.
     const text=source.id.replace(/\/treatment\/(solid|transparent)\//,'/treatment/subtle/');
     if(byId.has(text))target[mode]=text;
    }
    target.prominenceDerivation.modes[mode]={status:'inherited'};continue;
   }
   const composition=source[`${mode}ColorValue`],reference=composition?.colorRef??source[mode],resolved=resolve(reference,mode);let page=resolve('theme/default/archetypes/page/background',mode);if(page&&page.color.a<1){const canvas=resolve('theme/default/archetypes/canvas/background',mode);if(canvas?.color.a===1)page={color:over(page.color,page.color.a,canvas.color)};}const alpha=opacityValue(composition?.opacityRef??source[`${mode}OpacityRef`]??source[`${mode}AlphaRef`]);
   if(!resolved?.palette||!page||page.color.a!==1||alpha===undefined){inherit(mode);target.prominenceDerivation.modes[mode]={status:'unresolved',reason:!resolved?.palette?'Non-palette source: inherit High without approximation':!page||page.color.a!==1?'Page background/underlay is unresolved':'Opacity reference is unresolved'};continue;}
   const paletteAlpha=hexColor(resolved.palette.hex)!.a;
   // A shifted primitive cannot retain alpha owned by an upstream Theme alias.
   // Keep that declared composition intact rather than flattening or dropping a layer.
   if(resolved.color.a!==paletteAlpha){inherit(mode);target.prominenceDerivation.modes[mode]={status:'unresolved',reason:'Upstream opacity requires the preserved High composition; no independent shifted color alias is declared'};continue;}
   const family=resolved.palette.name.slice(0,resolved.palette.name.lastIndexOf('/'));
   const palette=colors.filter(c=>c.name.slice(0,c.name.lastIndexOf('/'))===family);
   const defaultToken=byId.get(source.id.replace(/\/state\/[^/]+/,'/state/default')),defaultResolved=defaultToken?resolve(defaultToken[`${mode}ColorValue`]?.colorRef??defaultToken[mode],mode):undefined;
   const defaultSource=defaultResolved?.palette?.name.startsWith(family+'/')?defaultResolved.palette.name:resolved.palette.name;
   const step=prominence==='medium'?adjacentTowardPage(palette,resolved.palette.name,page.color,alpha):nearPage(palette,resolved.palette.name,page.color,alpha,defaultSource);
   if(step.status==='boundary'){inherit(mode);target.prominenceDerivation.modes[mode]={status:'boundary',from:resolved.palette.name,to:resolved.palette.name,reason:'No adjacent available palette position is closer to page'};continue;}
   target[mode]=step.reference;target[`${mode}Hex`]=colorByName.get(step.reference)!.hex;target[`${mode}Origin`]='inherited';target[`${mode}Materialized`]=undefined;
   if(composition)target[`${mode}ColorValue`]={...composition,colorRef:step.reference};
   target.prominenceDerivation.modes[mode]={status:'derived',from:resolved.palette.name,to:step.reference};
  }
  output.push(target);byId.set(id,target);
  }
 }
 return output;
}

/** A tone is one real, available palette position, independent of numeric step spacing. */
export function shiftSurfaceTone(palette:readonly Pick<ColorToken,'name'|'step'|'hex'>[],source:string,tones:number,mode:'light'|'dark'):{reference:string;status:'derived'|'inherited'|'boundary'} {
 const scale=[...new Map(palette.filter(c=>Number.isFinite(c.step)).map(c=>[c.step,c])).values()].sort((a,b)=>a.step-b.step),index=scale.findIndex(c=>c.name===source);
 if(index<0)return {reference:source,status:'boundary'};
 const requested=index+(mode==='light'?1:-1)*tones,target=Math.max(0,Math.min(scale.length-1,requested));
 return {reference:scale[target].name,status:target!==requested?'boundary':target===index?'inherited':'derived'};
}

/** Low owns the base. Medium/High use its resolved state and the inherited tone model. */
export function deriveSurfaceProminences(theme:ResolvedAlias[],aliases:SemanticAlias[],colors:ColorToken[],overrides:NonNullable<ThemeBuilderConfig['themes']['stateOverrides']>,opacity:ThemeBuilderConfig['opacity'],foundations:FoundationToken[],bases?:ThemeBuilderConfig['themes']['surfaceBases'],settings:SurfaceModelConfig=defaultSurfaceModel(),opacityOverrides:Record<string,Partial<Record<'light'|'dark',string>>>={},
 statePattern?: ThemeBuilderConfig['themes']['statePattern'], transparency?: ThemeBuilderConfig['themes']['transparency'], revision?:ThemeBuilderConfig['themes']['revision']):ResolvedAlias[]{
 if(settings.version===2)return deriveLegacyProminences(theme,aliases,colors,overrides,opacity,foundations,bases,settings);
 assertSurfaceModel(settings);
 const output:ResolvedAlias[]=theme.map(t=>({...t,lightColorValue:t.lightColorValue?{...t.lightColorValue}:undefined,darkColorValue:t.darkColorValue?{...t.darkColorValue}:undefined}));
 const byId=new Map(output.map(t=>[canonicalSemanticPath(t.id),t])),colorByName=new Map(colors.map(c=>[c.name,c]));
 const configured=new Map(aliases.map(a=>[canonicalSemanticPath(a.id),a])),authored=new Map(Object.entries(overrides).map(([id,value])=>[canonicalSemanticPath(id),value]));
 const primitive=new Map(foundations.map(f=>[f.name,Number(f.value)])),roles=new Map(opacity.map(o=>[o.id,o.reference]));
 const palettes=new Map<string,ColorToken[]>();for(const color of colors){const family=color.name.slice(0,color.name.lastIndexOf('/'));const list=palettes.get(family)??[];list.push(color);palettes.set(family,list);}
 const opacityValue=(reference:string|undefined):number|undefined=>{if(!reference)return 1;const seen=new Set<string>();let ref=reference;while(!seen.has(ref)){seen.add(ref);if(primitive.has(ref))return primitive.get(ref);const next=roles.get(ref);if(!next)return;ref=next;}return;};
 const resolve=(reference:string,mode:'light'|'dark',seen=new Set<string>()):{color:RGBA;palette?:ColorToken}|undefined=>{
  if(seen.has(reference))return;seen.add(reference);const literal=hexColor(reference);if(literal)return {color:literal};
  const palette=colorByName.get(reference);if(palette){const color=hexColor(palette.hex);return color?{color,palette}:undefined;}
  const token=byId.get(canonicalSemanticPath(reference));if(!token)return;
  const composition=token[`${mode}ColorValue`],source=resolve(composition?.colorRef??token[mode],mode,seen),alpha=opacityValue(composition?.opacityRef??token[`${mode}OpacityRef`]??token[`${mode}AlphaRef`]);
  return source&&alpha!==undefined?{...source,color:{...source.color,a:source.color.a*alpha}}:undefined;
 };
 const explicit=(id:string,mode:'light'|'dark')=>{const state=authored.get(id),seed=configured.get(id.replace(/\/state\/[^/]+/,''));return isExplicitValue(state,mode)?state:isExplicitValue(seed,mode)?seed:undefined;};
 const assign=(target:ResolvedAlias,source:ResolvedAlias,mode:'light'|'dark',reference:string,origin:'user'|'inherited',opacityRef?:string)=>{
  target[mode]=canonicalSemanticPath(reference);target[`${mode}Origin`]=origin;
  const ref=reference.startsWith('theme/')?opacityRef:opacityRef??source[`${mode}ColorValue`]?.opacityRef??source[`${mode}OpacityRef`]??source[`${mode}AlphaRef`];
  const alpha=ref?opacityValue(ref):undefined;
  target[`${mode}ColorValue`]=ref?{colorRef:target[mode],opacityRef:ref}:undefined;target[`${mode}OpacityRef`]=ref;target[`${mode}AlphaRef`]=ref?roles.get(ref)??ref:undefined;target[`${mode}Alpha`]=alpha===1?undefined:alpha;target[`${mode}Materialized`]=undefined;
  const resolved=resolve(reference,mode);target[`${mode}Hex`]=resolved?'#'+[resolved.color.r,resolved.color.g,resolved.color.b].map(n=>Math.round(n*255).toString(16).padStart(2,'0')).join(''):undefined;
 };
 const shift=(source:ResolvedAlias,mode:'light'|'dark',amount:number)=>{
  const composition=source[`${mode}ColorValue`],reference=composition?.colorRef??source[mode],resolved=resolve(reference,mode);
  if(!resolved?.palette)return {reason:'Low has no resolvable palette source; its alias is preserved'};
  if(resolved.color.a!==hexColor(resolved.palette.hex)!.a)return {reason:'Upstream opacity belongs to the Low composition; its alias is preserved'};
  const family=resolved.palette.name.slice(0,resolved.palette.name.lastIndexOf('/'));
  return {from:resolved.palette.name,...shiftSurfaceTone(palettes.get(family)??[],resolved.palette.name,amount,mode)};
 };
 const sources=output.filter(t=>t.id.startsWith(SURFACE_MODEL_ROOT+'/')&&semanticAxes(t.id).prominence==='low');
 for(const source of sources){
  const channel=source.id.split('/').at(-1)!,tones=effectiveProminenceTones(settings,source.id);
  if(channel!=='foreground')for(const mode of ['light','dark']as const){
   if(!tones.low||explicit(source.id,mode)||settings.protectedSources?.[source.id]?.[mode])continue;
   const next=shift(source,mode,tones.low);if('reference' in next&&next.reference!==next.from)assign(source,source,mode,next.reference,'inherited');
  }
  for(const prominence of revision?['high'] as const:['medium','high'] as const){
   const id=source.id.replace('/prominence/low/',`/prominence/${prominence}/`),target:ResolvedAlias={...source,id,exportId:id,canonicalIdentity:id,semanticAxes:semanticAxes(id),semantic:resolveSemanticIdentity(id),prominenceDerivation:{version:3,source:source.id,channel,modes:{}}};
   const inherit=(mode:'light'|'dark')=>assign(target,source,mode,source.id,'inherited');
   for(const mode of ['light','dark']as const){
    const value=explicit(id,mode),branch=Object.entries(bases?.branches??{}).filter(([path,v])=>(id===path||id.startsWith(path+'/'))&&semanticAxes(path).prominence===prominence&&v[mode]).sort((a,b)=>b[0].length-a[0].length)[0];
    const base=branch?.[1][mode];
    // A variant's shared base drives its background pattern. Its text and
    // border still come from their own channels and contrast relationships.
    if (!value && base && isMetaColor(base) && channel === 'background') {
     const {state,treatment} = semanticAxes(id) as {state:InteractionState; treatment:ColorTreatment};
     const offset = statePattern && state !== 'default' && !usesOpacityStateGeneration(statePattern,transparency,treatment)
       ? effectiveSurfaceStateTones(statePattern,transparency,'background',treatment)[state] : 0;
     const palette = resolve(base,mode)?.palette;
     const steps = palette ? palettes.get(palette.name.slice(0,palette.name.lastIndexOf('/'))) ?? [] : [];
     const amount = bases?.offsets?.[branch[0]]?.[mode]?.[state];
     const shifted = amount !== undefined && palette
       ? offsetStep(base,palette.name,[...new Set(steps.map(c=>c.step))].sort((a,b)=>a-b),amount,id)
       : offset && palette ? shiftSurfaceTone(steps,palette.name,offset,mode).reference : undefined;
     const reference = shifted && shifted !== palette?.name ? shifted : base;
     assign(target,source,mode,reference,'user',source[`${mode}ColorValue`]?.opacityRef ?? source[`${mode}OpacityRef`]);
     target.prominenceDerivation!.modes[mode]={status:'authored'};
     continue;
    }
    if(value||(base&&!isMetaColor(base))){assign(target,source,mode,value?.[mode]??base!,'user',value?.[`${mode}OpacityRef`]);target.prominenceDerivation!.modes[mode]={status:'authored'};continue;}
    const protectedReason=settings.protectedSources?.[source.id]?.[mode];if(protectedReason){inherit(mode);target.prominenceDerivation!.modes[mode]={status:'unresolved',reason:protectedReason};continue;}
    if(channel==='foreground'){
     // Automatic text is paired independently against each derived background.
     // Authored Low text remains an alias and carries its opacity exactly once.
     const composition=source[`${mode}ColorValue`];
     if(source[`${mode}Origin`]==='auto')target[`${mode}ColorValue`]=composition?{...composition}:undefined;else inherit(mode);
     target.prominenceDerivation!.modes[mode]={status:'inherited'};continue;
    }
    const amount=tones[prominence];if(!amount){inherit(mode);target.prominenceDerivation!.modes[mode]={status:'inherited',toneOffset:amount};continue;}
    const next=shift(source,mode,amount);
    if(!('reference' in next)){inherit(mode);target.prominenceDerivation!.modes[mode]={status:'unresolved',reason:next.reason,toneOffset:amount};continue;}
    if(next.reference===next.from)inherit(mode);else assign(target,source,mode,next.reference,'inherited');
    target.prominenceDerivation!.modes[mode]={status:next.status,from:next.from,to:next.reference,toneOffset:amount,...next.status==='boundary'?{reason:'Tone offset clamped to the available palette boundary'}:{}};
   }
   for(const mode of ['light','dark']as const){
    const seed=configured.get(id.replace(/\/state\/[^/]+/,''));
    const selectedOpacity=opacityOverrides[id]?.[mode];
    const ownOpacity=selectedOpacity??authored.get(id)?.[`${mode}OpacityRef`]??seed?.[`${mode}OpacityRef`];
    if(!ownOpacity)continue;
    // An explicit opacity replaces this leaf's semantic layer. Unwrap the Low
    // alias once so its own opacity is not multiplied a second time.
    const origin=target[`${mode}Origin`],reference=target[mode]===source.id?source[`${mode}ColorValue`]?.colorRef??source[mode]:target[mode];
    assign(target,source,mode,reference,origin==='user'?'user':'inherited',ownOpacity);target[`${mode}Origin`]=origin;
   }
   output.push(target);byId.set(id,target);
  }
 }
 return output;
}
