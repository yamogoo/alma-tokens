import {deriveBorderChannels} from './borderChannels';
import {deriveSurfaceBorders} from "./surfaceBorder";
import {ALMA_MODULES_ROOT,almaCodeRoleSchema,rgbToOklch} from "./domain";
import {CONTROL_SURFACE_ROOT,appearanceReference,canonicalSemanticPath,relationshipModelPath,semanticAxes,SURFACE_MODEL_ROOT} from "../semanticPath";
import type {ColorToken,FoundationToken,ResolvedAlias,ThemeBuilderConfig,ThemeMode,ValidationIssue} from "./domain";
import {appearancePath,surfaceOpacityRoleId,canonicalTokenPath,CONCRETE_COMPONENTS,concreteAppearanceSlots} from "./tokenArchitecture";

export const CONTRAST_CONTRACT_VERSION=1;
export const FOREGROUND_PAIRING_VERSION=2;
export type ContrastLevel="AA"|"AAA";
export type StrictContrastMode="off"|ContrastLevel;
export type StrictContrastTarget="auto"|"foreground"|"background"|"solid-white";
export type ContrastKind="text"|"largeText"|"nonText";
export interface ContrastPair {id:string;foreground:string;background:string;backdrop?:string;kind:ContrastKind;inactive?:boolean;required?:boolean}
export interface ContrastConfig {pairs:ContrastPair[];backdrops:Record<string,string>}
export interface ContrastResult extends ContrastPair {mode:ThemeMode;minimum:number;ratio:number|null;status:"pass"|"fail"|"unchecked"|"exempt";reason?:string}
export interface ContrastGraph {theme:ResolvedAlias[];colors:ColorToken[];foundations:FoundationToken[];opacity:ThemeBuilderConfig["opacity"]}
const root="theme/default/archetypes/";
export const contrastPath=(path:string)=>appearanceReference(canonicalTokenPath(path));
/** Legacy drafts enabled AA via a boolean. Explicit modes take precedence. */
export function getStrictContrastMode(themes:Pick<ThemeBuilderConfig["themes"],"strictContrast"|"enforceWcagAA">):StrictContrastMode {
  return themes.strictContrast??(themes.enforceWcagAA?"AA":"off");
}
export function contrastLevelFor(mode:StrictContrastMode):ContrastLevel {return mode==="AAA"?"AAA":"AA";}
const threshold=(kind:ContrastKind,level:ContrastLevel)=>kind==="nonText"?3:kind==="largeText"?(level==="AAA"?4.5:3):(level==="AAA"?7:4.5);
const surfaces=["canvas/background","page/background","sidebar/mode/default/background","view/primary/background","view/secondary/background","panel/background","panel/treatment/solid/background","panel/treatment/subtle/background","dialog/background","modal/background","popover/default/background",...(["neutral","accent","info"] as const).map(tone=>`card/${tone}/subtle/background`)];

/** Relationships declared by Alma. Custom/product ownership requires explicit declarations. */
export function contrastRegistry(theme:ResolvedAlias[],custom?:ContrastConfig){
  const tokens=new Map(theme.map(token=>[appearancePath(token),token])),pairs:ContrastPair[]=[],backdrops:Record<string,string>={};
  const add=(foreground:string,background:string,kind:ContrastKind,inactive=false)=>pairs.push({id:`${foreground}|${background}|${kind}`,foreground,background,kind,inactive});
  for(const path of tokens.keys())if(path.startsWith(root)||path.startsWith(SURFACE_MODEL_ROOT+'/')){
    const local=relationshipModelPath(path).slice(path.startsWith(SURFACE_MODEL_ROOT+'/')?'theme/default/models/'.length:root.length),owner=local.split("/")[0];
    if(semanticAxes(path).treatment==='outline'&&path.endsWith('/border')){
      const bg=path.replace(/border$/,'background')
      if(tokens.has(bg))add(path,bg,'nonText',semanticAxes(path).state==='disabled')
    }
    if(owner==='controlSurface'||owner==='cardSurface'){
      if(path.endsWith('/background'))backdrops[path]=contrastPath('page/background');
      if(path.endsWith('/foreground')){
        const background=path.replace(/foreground$/,'background');
        if(tokens.has(background))add(path,background,'text',semanticAxes(path).state==='disabled');
      }
    }
    if(local.endsWith("/background")||local.includes("/background/")){
      if(["page","sidebar","view","panel","card","modal","dialog","notification","handle","popover","tooltip","message","surface","track","thumb","indicator","highlight"].includes(owner))backdrops[path]=contrastPath(owner==="page"||owner==="sidebar"?"canvas/background":owner==="popover"?"card/neutral/subtle/background":"page/background");
    }
    if ((owner === "text" || owner === "icon") && local.endsWith("/foreground")) {
      const backgrounds = local.includes("/inverse/") ? ["popover/inverse/background", "tooltip/background"] : surfaces;
      for (const surface of backgrounds) {
        const background = contrastPath(surface);
        if (tokens.has(background)) add(path, background, owner === "text" ? "text" : "nonText", local.includes("/disabled/"));
      }
    }
    else if(owner==="code"&&local!=="code/surface/background"&&/\/(foreground|keyword|function|variable|property|string|number|boolean|operator|comment|punctuation|tag|attribute|type)$/.test(local))add(path,contrastPath("code/surface/background"),"text");
    else if(["surface","card","message","notification","dialog","popover","modal","tooltip","highlight","indicator"].includes(owner)&&/\/(foreground|icon)(\/[^/]+)?$/.test(local)){
      const channel=local.includes("/foreground")?"foreground":"icon",background=contrastPath(relationshipModelPath(path).replace(new RegExp(`/${channel}(?=/|$)`),"/background"));
      if(tokens.has(background))add(path,background,channel==="icon"||owner==="indicator"?"nonText":"text",local.endsWith("/disabled"));
    }
    if(local==="accessibility/focusRing/border"||local==="accessibility/focus-ring/border")for(const surface of ["canvas/background","page/background","sidebar/mode/default/background"])if(tokens.has(contrastPath(surface)))add(path,contrastPath(surface),"nonText");
  }
  for(const path of tokens.keys())if(path.startsWith('theme/default/composed/icon/')&&path.endsWith('/foreground')&&!tokens.has(root+'icon/foreground')){
    const backgrounds=path.includes('/inverse/')?['popover/inverse/background','tooltip/background']:surfaces;
    for(const bg of backgrounds)if(tokens.has(contrastPath(bg)))add(path,contrastPath(bg),'nonText',path.includes('/disabled/'));
  }
  for(const token of theme){
    const info=token.borderDerivation
    if(!info?.required)continue
    const bg=info.source.replace(/border$/,'background')
    if(!tokens.has(bg))continue
    backdrops[bg]??=contrastPath('page/background')
    add(appearancePath(token),bg,'nonText',semanticAxes(bg).state==='disabled')
  }
  const inactiveCodePaths=new Set<string>();
  for(const {id,contrastAgainst} of almaCodeRoleSchema){
    const path=ALMA_MODULES_ROOT+'/'+id;
    if(!tokens.has(path)){inactiveCodePaths.add(path);continue;}
    if(id==='code/surface/background')backdrops[path]=contrastPath("page/background");
    if(contrastAgainst&&tokens.has(ALMA_MODULES_ROOT+'/'+contrastAgainst))add(path,ALMA_MODULES_ROOT+'/'+contrastAgainst,"text");
  }
  for(const token of theme)if(token.extension==="material"&&/\/foreground\/[^/]+$/.test(token.id)){
    const background=theme.find(item=>item.id===token.id.replace("/foreground/","/background/"));if(background)add(appearancePath(token),appearancePath(background),"text",token.id.endsWith("/disabled"));
  }
  const base=[...pairs];
  for(const component of CONCRETE_COMPONENTS){
    const prefix=`theme/default/${component.category}/${component.id}/`,bindings=new Map(concreteAppearanceSlots(component.id).map(binding=>[canonicalSemanticPath(prefix+binding.slot),binding]));
    for(const [path,token]of tokens){if(!path.startsWith(prefix))continue;
    const suffix=path.slice(prefix.length),archetype=component.appearanceOwners.length===1?`${component.appearanceOwners[0]}/${suffix}`:suffix,source=tokens.has(contrastPath(archetype))?contrastPath(archetype):token.light===token.dark&&token.light.startsWith(root)?token.light:contrastPath(archetype);
    const binding=bindings.get(path);
    // A direct Color Role has no Surface parent to supply the compositing context.
    // These local recipe slots use the same declared underlay as other controls.
    const internal = suffix.startsWith('controlSurface/') || /^trigger\/treatment\/[^/]+\/state\/[^/]+\//.test(suffix) ||
      component.id==='input' && /^(?:treatment\/[^/]+\/)?(?:container|value)\/state\/[^/]+\//.test(suffix);
    if(internal && !token.light.startsWith('theme/') && !token.dark.startsWith('theme/')){
      if(path.endsWith('/background'))backdrops[path]=contrastPath('page/background');
      if(path.includes('/treatment/outline/')&&path.endsWith('/border')){
        const background=path.replace(/border$/,'background')
        if(tokens.has(background))add(path,background,'nonText',semanticAxes(path).state==='disabled')
      }
      if(path.endsWith('/foreground')&&!binding?.backgroundSlot){
        const background=path.replace('/value/state/','/container/state/').replace(/foreground$/,'background');
        if(tokens.has(background))add(path,background,'text',semanticAxes(path).state==='disabled');
      }
    }
    if(binding?.backgroundSlot){
      const background=canonicalSemanticPath(prefix+binding.backgroundSlot),kind=binding.contrastKind??"text";
      if(tokens.has(background))add(path,background,kind,/\/state\/disabled\//.test(path));
    }
    for(const pair of base.filter(pair=>!binding?.backgroundSlot&&pair.foreground===source)){
      const backgroundSource=pair.background.slice(pair.background.startsWith(SURFACE_MODEL_ROOT+'/')?'theme/default/models/'.length:root.length),owner=backgroundSource.split("/")[0],local=component.appearanceOwners.length===1?backgroundSource.slice(owner.length+1):backgroundSource,candidate=prefix+local,background=tokens.has(candidate)?candidate:pair.background;
      pairs.push({...pair,id:`${path}|${background}|${pair.kind}`,foreground:path,background});
      if(backdrops[pair.background])backdrops[background]=backdrops[pair.background];
    }
    // Transparent relational backgrounds preserve their declared archetype context.
    for(const mode of ["light","dark"] as const)if(backdrops[token[mode]])backdrops[path]=backdrops[token[mode]];
  }
  }
  // Suspend authored checks while their module tokens are absent. Keep unknown paths diagnosable.
  for(const pair of custom?.pairs??[]){
    if(inactiveCodePaths.has(pair.foreground)||inactiveCodePaths.has(pair.background)||(pair.backdrop&&inactiveCodePaths.has(pair.backdrop)))continue;
    pairs.push({...pair,foreground:contrastPath(pair.foreground),background:contrastPath(pair.background),backdrop:pair.backdrop?contrastPath(pair.backdrop):undefined});
  }
  for(const [path,parent]of Object.entries(custom?.backdrops??{})){
    if(!inactiveCodePaths.has(path)&&!inactiveCodePaths.has(parent))backdrops[contrastPath(path)]=contrastPath(parent);
  }
  return{version:CONTRAST_CONTRACT_VERSION,pairs,backdrops};
}

export type RGBA={r:number;g:number;b:number;a:number};
export const parse=(hex:string):RGBA|undefined=>{if(!/^#[\da-f]{6}([\da-f]{2})?$/i.test(hex))return;return{r:parseInt(hex.slice(1,3),16)/255,g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255,a:hex.length===9?parseInt(hex.slice(7),16)/255:1}};
export const over=(front:RGBA,back:RGBA):RGBA=>({r:front.r*front.a+back.r*(1-front.a),g:front.g*front.a+back.g*(1-front.a),b:front.b*front.a+back.b*(1-front.a),a:1});
export const luminance=(color:RGBA)=>{const linear=(c:number)=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;return .2126*linear(color.r)+.7152*linear(color.g)+.0722*linear(color.b)};

/** Choose the higher-contrast neutral endpoint for a raw, opaque color specimen. */
export function seedForeground(hex: string): string {
  const color = parse(hex);
  if (!color) return '#000000';
  const lightness = luminance(color);
  return (lightness + .05) / .05 >= 1.05 / (lightness + .05) ? '#000000' : '#FFFFFF';
}

export function evaluateContrast(graph:ContrastGraph,custom?:ContrastConfig,level:ContrastLevel="AA"):ContrastResult[]{
  return createContrastEvaluator(graph,contrastRegistry(graph.theme,custom),level, true)();
}

export function createContrastEvaluator(graph:ContrastGraph,registry:ReturnType<typeof contrastRegistry>,level:ContrastLevel="AA", includeRoot=false){
  let replacement: {path:string;mode:ThemeMode;value:string}|undefined;
  let dependencies: ReadonlySet<string> | undefined;
  let affected = false;
  const tokens=new Map(graph.theme.map(token=>[appearancePath(token),token])),colors=new Map(graph.colors.map(color=>[color.name,color.hex])),numeric=new Map(graph.foundations.map(token=>[token.name,token.value])),opacity=new Map(graph.opacity.map(token=>[token.id,token.reference]));
  const color=(path:string,mode:ThemeMode,seen=new Set<string>()):RGBA|undefined=>{
    if(seen.has(path))return;const next=new Set(seen);next.add(path);
    if (dependencies?.has(path)) affected = true;
    const literal=parse(path)||parse(colors.get(path)??"");if(literal)return literal;
    const token=tokens.get(path)??tokens.get(contrastPath(path));if(!token)return;
    const composition=token[`${mode}ColorValue`],reference=replacement?.path===path&&replacement.mode===mode?replacement.value:composition?.colorRef??token[mode],value=color(reference,mode,next);if(!value)return;
    const opacityRef=composition?.opacityRef??token[`${mode}OpacityRef`];
    const alpha=opacityRef?numeric.get(opacity.get(opacityRef)??opacityRef):reference.startsWith("theme/")?1:token[`${mode}Alpha`]??1;
    return alpha!==undefined&&Number.isFinite(alpha)&&alpha>=0&&alpha<=1?{...value,a:value.a*alpha}:undefined;
  };
  const surface=(path:string,mode:ThemeMode,parentOverride?:string,seen=new Set<string>()):RGBA|undefined=>{
    if(seen.has(path))return;const next=new Set(seen);next.add(path);
    const token=tokens.get(path);if(token&&!token[`${mode}ColorValue`]&&!token[`${mode}OpacityRef`]&&token[mode].startsWith("theme/"))return surface(token[mode],mode,parentOverride,next);
    const value=color(path,mode);if(!value)return;if(value.a===1)return value;
    const parent=parentOverride??registry.backdrops[path];if(!parent)return;const background=surface(parent,mode,undefined,next);return background?over(value,background):undefined;
  };
  // Check the rendered group in reports. Tone generation operates on the original colors.
  const compositePair = (pair:ContrastPair, mode:ThemeMode) => {
    const background=surface(pair.background,mode,pair.backdrop), foreground=color(pair.foreground,mode);
    if(!background || !foreground)return {background,ink:undefined};
    const ink=over(foreground,background);
    if(!includeRoot || ![SURFACE_MODEL_ROOT,CONTROL_SURFACE_ROOT].some(root=>pair.background.startsWith(root+'/')))return {background,ink};
    const {treatment,state}=semanticAxes(pair.background);
    const ref=treatment && state && opacity.get(surfaceOpacityRoleId(treatment,state,'root'));
    const alpha=ref ? numeric.get(ref) : 1;
    if(alpha===1)return {background,ink};
    const path=pair.backdrop??registry.backdrops[pair.background];
    const backdrop=path && surface(path,mode);
    if(!backdrop || alpha===undefined || !Number.isFinite(alpha) || alpha<0 || alpha>1)return {background:undefined,ink:undefined};
    return {background:over({...background,a:alpha},backdrop), ink:over({...ink,a:alpha},backdrop)};
  };
  const entries=registry.pairs.flatMap(pair=>(["light","dark"] as const).map(mode=>({pair,mode})));
  const byKey=new Map<string,typeof entries>();
  for(const entry of entries){const key=`${entry.pair.id}|${entry.mode}`,items=byKey.get(key)??[];items.push(entry);byKey.set(key,items);}
  const evaluate=(selection?:Set<string>,override?:typeof replacement,changedColors?:ReadonlySet<string>):ContrastResult[]=>{
    dependencies=changedColors;
    replacement=override;
    const selected=selection?[...selection].flatMap(key=>byKey.get(key)??[]):entries;
    const matched = new Set<number>();
    const results = selected.map(({pair,mode},index)=>{
    affected = false;
    const minimum=threshold(pair.kind,level),base={...pair,mode,minimum,ratio:null};
    if(!["text","largeText","nonText"].includes(pair.kind))return{...base,status:"unchecked" as const,reason:"Unknown contrast requirement"};
    if(pair.inactive||pair.required===false)return{...base,status:"exempt" as const,reason:pair.inactive?"Inactive UI":"No contrast requirement declared"};
    const {background,ink}=compositePair(pair,mode);
    if(affected)matched.add(index);
    if(!background||!ink)return{...base,status:"unchecked" as const,reason:!background?"Background or its underlay is unresolved":"Foreground or opacity is unresolved"};
    const a=luminance(ink),b=luminance(background),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    return{...base,ratio,status:ratio>=minimum?"pass" as const:"fail" as const};
    });
    dependencies=undefined;
    return changedColors ? results.filter((_,i)=>matched.has(i)) : results;
  };
  return Object.assign(evaluate,{color,surface,compositePair});
}

/** Diagnostic export uses the very same foreground and compositing evaluator as WCAG validation. */
export function contrastReport(graph:ContrastGraph,custom?:ContrastConfig,level:ContrastLevel="AA"){
  const registry=contrastRegistry(graph.theme,custom),evaluate=createContrastEvaluator(graph,registry,level,true);
  return evaluate().map(result=>({
    tokenPath:result.foreground,theme:result.mode,surfaceContext:result.backdrop??registry.backdrops[result.background]??result.background,
    foregroundPath:result.foreground,backgroundPath:result.background,kind:result.kind,
    foreground:evaluate.color(result.foreground,result.mode)??null,
    background:evaluate.color(result.background,result.mode)??null,
    compositedBackground:evaluate.compositePair(result,result.mode).background??null,
    contrastRatio:result.ratio,requiredRatio:result.minimum,status:result.status,reason:result.reason,
  }));
}

export function contrastIssues(results:ContrastResult[]):ValidationIssue[]{return results.filter(result=>result.status==="fail"||result.status==="unchecked").map(result=>({id:`wcag-${result.id}-${result.mode}`,severity:"warning",path:`${result.foreground}/${result.mode}`,message:result.status==="unchecked"?`Contrast not checked against ${result.background}: ${result.reason}`:`Contrast ${result.ratio!.toFixed(2)}:1 against ${result.background} is below ${result.minimum}:1 (${result.kind})`}))}

function backgroundTones(colors:ColorToken[],reference:string) {
  const source=colors.find(color=>color.name===reference);
  if(!source)return [];
  const family=(name:string)=>name.slice(0,name.lastIndexOf("/"));
  return colors.filter(color=>family(color.name)===family(reference)&&color.name!==reference)
    .sort((a,b)=>Math.abs(a.step-source.step)-Math.abs(b.step-source.step)||a.step-b.step);
}

type ContrastUpdate = { id: string; mode: ThemeMode; value: string };

function solidSurface(path: string) {
  return (path.startsWith(SURFACE_MODEL_ROOT + "/") || path.startsWith("theme/default/control/button/"))
    && semanticAxes(path).treatment === "solid";
}

function localBackground(path: string) {
  return path.startsWith(SURFACE_MODEL_ROOT + "/")
    || /^theme\/default\/archetypes\/(card|message|tooltip|popover|modal|highlight|indicator)\//.test(path);
}

function whiteSolidForegrounds(graph: ContrastGraph): ContrastUpdate[] {
  const whites = graph.colors.filter(color => color.hex.toLowerCase() === "#ffffff");
  const value = whites.find(color => color.name === "neutral/0")?.name ?? whites[0]?.name ?? "#FFFFFF";
  const updates: ContrastUpdate[] = [];
  for (const token of graph.theme) {
    const id = appearancePath(token);
    if (!solidSurface(id) || !id.endsWith("/foreground")) continue;
    for (const mode of ["light", "dark"] as const) {
      const current = token[`${mode}ColorValue`]?.colorRef ?? token[mode];
      // Derived aliases inherit the source's white or its authored exception.
      if (token[`${mode}Origin`] === "user" || current.startsWith("theme/") || current === value) continue;
      updates.push({id, mode, value});
    }
  }
  return updates;
}

/** Index consumers by background source so authored text can stay fixed.
 * Check inherited slots and underlays before accepting a palette change. */
function backgroundCorrections(
  graph: ContrastGraph,
  registry: ReturnType<typeof contrastRegistry>,
  level: ContrastLevel,
  eligible: (path: string, token: ResolvedAlias, mode: ThemeMode) => boolean,
): ContrastUpdate[] {
  const tokens = new Map(graph.theme.map(token => [appearancePath(token), token]));
  const evaluate = createContrastEvaluator(graph, registry, level);
  const checks = evaluate();
  const updates: ContrastUpdate[] = [];
  for (const mode of ["light", "dark"] as const) {
    const consumers = new Map<string, Set<string>>();
    const candidates = new Set<string>();
    const foregrounds = new Set<string>();
    for (const check of checks) {
      if (check.mode !== mode || check.status === "exempt") continue;
      const track = (start: string, channel: "background" | "foreground" | "backdrop") => {
        const seen = new Set<string>();
        let path = start;
        while (!seen.has(path)) {
          seen.add(path);
          const token = tokens.get(path);
          if (!token) break;
          const keys = consumers.get(path) ?? new Set<string>();
          keys.add(check.id + "|" + mode);
          consumers.set(path, keys);
          if (channel === "foreground") foregrounds.add(path);
          if (channel === "background" && check.status === "fail") candidates.add(path);
          path = token[`${mode}ColorValue`]?.colorRef ?? token[mode];
        }
      };
      track(check.background, "background");
      track(check.foreground, "foreground");
      track(check.backdrop ?? registry.backdrops[check.background] ?? "", "backdrop");
    }
    // Translate the generated states together. Independent nearest-pass searches
    // can otherwise collapse Default, Hover and Pressed onto one contrast threshold.
    const groups = new Map<string, {path: string; reference: string}[]>();
    for (const [path, token] of tokens) {
      if (!path.startsWith(SURFACE_MODEL_ROOT + "/") || !path.endsWith("/background")) continue;
      const boundary = path.lastIndexOf("/state/");
      const origin = token[`${mode}Origin`];
      if (boundary < 0 || !origin || origin === "user" || foregrounds.has(path) || !eligible(path, token, mode)) continue;
      const reference = token[`${mode}ColorValue`]?.colorRef ?? token[mode];
      if (reference.startsWith("theme/")) continue;
      const key = path.slice(0, boundary) + "|" + reference.slice(0, reference.lastIndexOf("/"));
      const group = groups.get(key) ?? [];
      group.push({path, reference});
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      if (!group.some(row => candidates.has(row.path)) || group.every(row => row.reference === group[0].reference)) continue;
      const family = group[0].reference.slice(0, group[0].reference.lastIndexOf("/"));
      const scale = graph.colors.filter(color => color.name.slice(0, color.name.lastIndexOf("/")) === family)
        .sort((a, b) => a.step - b.step);
      const rows = group.map(({path, reference}) => ({
        path, index: scale.findIndex(color => color.name === reference), selection: consumers.get(path),
      }));
      if (rows.some(row => row.index < 0)) continue;
      // Use actual palette positions, including irregular end stops and custom scales.
      const offsets = scale.flatMap((_, i) => i ? [-i, i] : []);
      function translate(states: typeof rows, shifts: number[]) {
        const offset = shifts.find(delta => states.every(({path, index, selection}) => {
          const tone = scale[index + delta];
          return tone && (!selection || evaluate(selection, {path, mode, value: tone.name}).every(check => check.status === "pass"));
        }));
        if (offset === undefined) return false;
        for (const {path, index} of states) {
          updates.push({id: path, mode, value: scale[index + offset].name});
          candidates.delete(path);
        }
        return true;
      }
      if (translate(rows, offsets) || !solidSurface(rows[0].path)) continue;
      // At a palette boundary the full Solid pattern may not fit. Try adjacent
      // stops in the same order before repairing states individually. Disabled
      // is contrast-exempt and must not consume the last available stop.
      const active = rows.filter(row => row.selection);
      const indices = [...new Set(active.map(row => row.index))].sort((a,b) => a-b);
      const base = active.find(row => row.path.endsWith('/state/default/background'));
      if (!base || indices.length < 2 || indices.at(-1)! - indices[0] + 1 === indices.length) continue;
      const start = base.index - indices.indexOf(base.index);
      translate(active.map(row => ({ ...row, index: start + indices.indexOf(row.index) })), [0, ...offsets]);
    }
    for (const path of candidates) {
      const token = tokens.get(path)!;
      if (foregrounds.has(path) || !path.endsWith("/background") || !eligible(path, token, mode)) continue;
      const selection = consumers.get(path)!;
      const current = token[`${mode}ColorValue`]?.colorRef ?? token[mode];
      const tone = backgroundTones(graph.colors, current).find(candidate =>
        evaluate(selection, {path, mode, value: candidate.name}).every(check => check.status === "pass"));
      if (tone) updates.push({id: path, mode, value: tone.name});
    }
  }
  return updates;
}

/** One resolver for generated defaults, recommendations and strict enforcement.
 * Candidates use the same evaluator, alpha and declared underlays as validation.
 * Strict mode may also shift a generated local background within its palette.
 */
export function findContrastCorrections(graph:ContrastGraph,custom:ContrastConfig|undefined,editable:string[],modes:readonly ThemeMode[]=["light","dark"],level:ContrastLevel="AA",strictTarget?:"auto"|"foreground"):ContrastUpdate[]{
  graph={...graph,theme:graph.theme.map(token=>({...token}))};
  const registry=contrastRegistry(graph.theme,custom),updates:ContrastUpdate[]=[],tokens=new Map(graph.theme.map(token=>[appearancePath(token),token]));
  const evaluate=createContrastEvaluator(graph,registry,level);
  const prominenceCache={light:new Map<string,string|undefined>(),dark:new Map<string,string|undefined>()};
  const prominence=(path:string,mode:ThemeMode,seen=new Set<string>()):string|undefined=>{
    if(prominenceCache[mode].has(path))return prominenceCache[mode].get(path);
    if(seen.has(path))return;seen.add(path);
    const token=tokens.get(path),level=semanticAxes(path).prominence??(token?prominence(token[`${mode}ColorValue`]?.colorRef??token[mode],mode,seen):undefined);
    prominenceCache[mode].set(path,level);return level;
  };
  // Most component slots already pass through their source. Only search
  // the foreground chains of failed checks, including inherited sources.
  const failing={light:new Set<string>(),dark:new Set<string>()};
  for(const {status,foreground,mode} of evaluate()){
    if(status!=="fail"||!modes.includes(mode))continue;
    let path=foreground;
    while(!failing[mode].has(path)){
      const token=tokens.get(path);
      if(!token||strictTarget&&token[`${mode}Origin`]==="user")break;
      failing[mode].add(path);
      path=token[`${mode}ColorValue`]?.colorRef??token[mode];
    }
  }
  for(const id of editable){
    const path=contrastPath(id),token=tokens.get(path);if(!token)continue;
    const depends=(source:string,target:string,mode:ThemeMode,seen=new Set<string>()):boolean=>{if(source===target)return true;if(seen.has(source))return false;seen.add(source);const item=tokens.get(source);return Boolean(item&&depends(item[`${mode}ColorValue`]?.colorRef??item[mode],target,mode,seen))};
    const primitive=(reference:string,mode:ThemeMode,seen=new Set<string>()):string=>{if(seen.has(reference))return reference;seen.add(reference);const item=tokens.get(reference);return item?primitive(item[`${mode}ColorValue`]?.colorRef??item[mode],mode,seen):reference};
    for(const mode of modes){
      if(!failing[mode].has(path))continue;
      // Each prominence repairs its own declared context. A consumer without an
      // explicit axis follows its Surface alias, rather than constraining Low
      // with a different prominence's background.
      const level=prominence(path,mode);
      const foregroundSelection=new Set(registry.pairs.filter(pair=>{const other=prominence(pair.foreground,mode);return(!level||!other||level===other)&&depends(pair.foreground,path,mode)}).map(pair=>`${pair.id}|${mode}`));
      if(!foregroundSelection.size)continue;
      const affected=evaluate(foregroundSelection).filter(result=>result.status!=="exempt");
      // Never change a shared background to repair an unrelated foreground.
      if(!affected.length||affected.some(result=>result.status==="unchecked")||registry.pairs.some(pair=>depends(pair.background,path,mode)))continue;
      const current=token[`${mode}ColorValue`]?.colorRef??token[mode];
      if(!affected.some(result=>result.status==="fail"))continue;
      const family=(reference:string)=>reference.slice(0,reference.lastIndexOf("/"));
      const intended=primitive(current,mode),intendedColor=parse(graph.colors.find(color=>color.name===intended)?.hex??intended);
      const preferredFamily=family(intended),selection=new Set(affected.map(pair=>`${pair.id}|${mode}`));
      // Keep candidates at the authored reference layer; never bypass theme or role ownership.
      const sourceColor=graph.colors.find(color=>color.name===current);
      const candidates:ColorToken[]=current.startsWith("theme/")
        ? [...tokens].filter(([name])=>name!==path&&name.startsWith(current.split("/").slice(0,3).join("/")+"/")&&name.endsWith("/"+current.split("/").at(-1))&&!depends(name,path,mode)).flatMap(([name])=>{
            const source=primitive(name,mode),color=graph.colors.find(color=>color.name===source),hex=color?.hex??source;
            return parse(hex)?[{id:name,name,hex,step:color?.step??0}]:[];
          })
        : [...new Map(graph.colors.filter(color=>!color.supplemental&&Boolean("sourceRef" in color)===Boolean(sourceColor&&"sourceRef" in sourceColor)).map(color=>[color.name,color])).values()];
      const perceptual=(color:RGBA)=>{const value=rgbToOklch({r:color.r*255,g:color.g*255,b:color.b*255});return [value.l,value.c*Math.cos(value.h),value.c*Math.sin(value.h)]};
      const intendedLab=intendedColor?perceptual(intendedColor):undefined;
      const intendedStep=graph.colors.find(color=>color.name===intended)?.step;
      const tier=(candidate:ColorToken)=>{const candidateFamily=family(primitive(candidate.name,mode));return candidateFamily===preferredFamily?0:candidateFamily==="neutral"?1:2};
      const ranked=candidates.flatMap(candidate=>{
        const value=parse(candidate.hex);if(!value)return [];
        const lab=perceptual(value);
        const distance=intendedLab?Math.hypot(...lab.map((channel,index)=>channel-intendedLab[index])):0;
        return {candidate,familyRank:tier(candidate),distance,stepDistance:intendedStep===undefined?0:Math.abs(candidate.step-intendedStep)};
      }).sort((a,b)=>a.familyRank-b.familyRank||a.distance-b.distance||a.stepDistance-b.stepDistance||a.candidate.name.localeCompare(b.candidate.name));
      const choose=()=>ranked.find(({candidate})=>evaluate(selection,{path,mode,value:candidate.name}).every(check=>check.status==="pass"))?.candidate;
      let chosen=choose();
      // A mid-tone can fail AAA even with pure black or white text. Move only
      // this generated pair's own background, keeping its opacity and underlay.
      if(!chosen&&strictTarget==="auto"&&path.endsWith("/foreground")){
        // Inverse popovers use the shared inverse content roles. Tooltips have their own foreground.
        const inverse = path === root+"text/inverse/foreground" || path === root+"icon/inverse/foreground";
        const background=inverse
          ? root+"popover/polarity/inverse/background" : path.replace(/foreground$/,"background");
        const local=tokens.get(background);
        const translucentOverlay=(path===root+"tooltip/foreground"||inverse)&&local?.[`${mode}ColorValue`]?.opacityRef;
        if(!path.startsWith(SURFACE_MODEL_ROOT+"/")&&!path.startsWith(root+"card/")&&!translucentOverlay)continue;
        const origin=local?.[`${mode}Origin`];
        if(!local||!origin||origin==="user"||!affected.some(pair=>pair.background===background))continue;
        const original=local[`${mode}ColorValue`]?.colorRef??local[mode];
        const tones=backgroundTones(graph.colors,original);
        const related=new Set(registry.pairs.filter(pair=>depends(pair.background,background,mode)||depends(pair.foreground,path,mode)
          ||depends(pair.backdrop??registry.backdrops[pair.background]??"",background,mode))
          .map(pair=>`${pair.id}|${mode}`));
        const passing=new Set(evaluate(related).filter(check=>check.status==="pass").map(check=>`${check.id}|${mode}`));
        const setReference = (row: ResolvedAlias, value: string) => {
          row[mode] = value;
          const composition = row[`${mode}ColorValue`];
          if (composition) row[`${mode}ColorValue`] = {...composition, colorRef: value};
        };
        // A translucent overlay may need to switch polarity for AAA text while
        // its generated icon already passes 3:1. Check both overlays together.
        const iconPath = root+"icon/inverse/foreground";
        const icon = tokens.get(iconPath);
        for (const tone of tones) {
          setReference(local, tone.name);
          const match = choose();
          if (!match) continue;
          const lost = evaluate(passing, {path, mode, value: match.name}).filter(check => check.status !== "pass");
          if (lost.length) {
            if (!translucentOverlay || !icon || icon[`${mode}Origin`] !== "auto" || !editable.includes(iconPath) ||
                lost.some(check => check.foreground !== iconPath)) continue;
            const currentIcon = icon[`${mode}ColorValue`]?.colorRef ?? icon[mode];
            const consumers = new Set([iconPath]);
            const replacement = backgroundTones(graph.colors, currentIcon).find(candidate =>
              evaluate(undefined, {path: iconPath, mode, value: candidate.name}, consumers)
                .every(check => check.mode !== mode || check.status === "pass" || check.status === "exempt"));
            if (!replacement) continue;
            setReference(icon, replacement.name);
            updates.push({id: iconPath, mode, value: replacement.name});
          }
          chosen = match;
          updates.push({id: background, mode, value: tone.name});
          break;
        }
        if (!chosen) setReference(local, original);
      }
      if(!chosen||chosen.name===current)continue;
      updates.push({id,mode,value:chosen.name});
      token[mode]=chosen.name;if(token[`${mode}ColorValue`])token[`${mode}ColorValue`]={...token[`${mode}ColorValue`]!,colorRef:chosen.name};
    }
  }
  return updates;
}

const foregroundCache=new Map<string,ResolvedAlias[]>();
export interface SurfaceContrastRepair {id:string;mode:ThemeMode;value:string;previous:string}

/** Explicit authoring command. May propose local overrides for an authored
 * Surface. Shared Page/custom backgrounds are never candidates. */
export function findSurfaceContrastRepairs(graph:ContrastGraph,custom?:ContrastConfig,level:ContrastLevel="AA",target:StrictContrastTarget="auto"):SurfaceContrastRepair[]{
 if (target === "background" || target === "solid-white") {
   const updates = backgroundCorrections(graph, contrastRegistry(graph.theme, custom), level, path =>
     path.startsWith(SURFACE_MODEL_ROOT + "/") && (target === "background" || solidSurface(path)));
   const tokens = new Map(graph.theme.map(token => [appearancePath(token), token]));
   return updates.map(update => {
     const token = tokens.get(update.id)!;
     return {...update, previous: token[`${update.mode}ColorValue`]?.colorRef ?? token[update.mode]};
   });
 }
 const before=evaluateContrast(graph,custom,level),changes:SurfaceContrastRepair[]=[];
 let theme=copyTheme(graph.theme);
 const apply=(updates:ContrastUpdate[])=>applyContrastUpdates(theme,updates,graph.colors);
 for(const failure of before.filter(pair=>pair.status==='fail'&&pair.foreground.startsWith(SURFACE_MODEL_ROOT+'/'))){
  const current=evaluateContrast({...graph,theme},custom,level).find(pair=>pair.id===failure.id&&pair.mode===failure.mode);if(current?.status!=='fail')continue;
  const background=theme.find(token=>appearancePath(token)===failure.background);
  if(!background||!failure.background.startsWith(SURFACE_MODEL_ROOT+'/'))continue;
  const mode=failure.mode,reference=background[`${mode}ColorValue`]?.colorRef??background[mode];
  const color=graph.colors.find(item=>item.name===reference);
  // An alias-owned/native composition needs its own declared editor; never flatten it.
  if(!color)continue;
  const candidates=target==="foreground"?[color]:[color,...backgroundTones(graph.colors,reference)];
  for(const candidate of candidates){
   const backgroundUpdate={id:failure.background,mode,value:candidate.name};
   const proposed=apply([backgroundUpdate]);
   const foregroundUpdates=findContrastCorrections({...graph,theme:proposed},custom,[failure.foreground],[mode],level);
   const finalTheme=applyContrastUpdates(proposed,foregroundUpdates,graph.colors),checked=evaluateContrast({...graph,theme:finalTheme},custom,level);
   if(checked.find(pair=>pair.id===failure.id&&pair.mode===mode)?.status!=='pass')continue;
   // Refuse a repair that breaks any previously passing pair, including aliases and Products.
   if(checked.some(pair=>before.some(old=>old.id===pair.id&&old.mode===pair.mode&&old.status==='pass')&&pair.status!=='pass'))continue;
   for(const update of [backgroundUpdate,...foregroundUpdates]){
    const original=graph.theme.find(token=>appearancePath(token)===update.id);if(!original)continue;
    const previous=original[`${mode}ColorValue`]?.colorRef??original[mode];
    const existing=changes.findIndex(item=>item.id===update.id&&item.mode===mode);if(existing>=0)changes.splice(existing,1);if(update.value!==previous)changes.push({...update,previous});
   }
   theme=finalTheme;break;
  }
 }
 return changes;
}

const copyTheme=(theme:ResolvedAlias[]):ResolvedAlias[]=>theme.map(token=>({...token,lightColorValue:token.lightColorValue?{...token.lightColorValue}:undefined,darkColorValue:token.darkColorValue?{...token.darkColorValue}:undefined}));
export interface ForegroundResolutionOptions {strict?:boolean|ContrastLevel;strictContrastTarget?:StrictContrastTarget;contrast?:ContrastConfig;automatic?:boolean}

// Appearance opacity can force another background adjustment after concrete
// borders were derived. Reapply the same border rules for preview and export.
export function resolveAppearanceContrast(graph: ContrastGraph, options: ForegroundResolutionOptions, config: ThemeBuilderConfig) {
  const theme = resolveSemanticForegrounds(graph, {...options, automatic: false});
  const effective = options.strict && (options.strictContrastTarget === "background" || options.strictContrastTarget === "solid-white")
    ? deriveSurfaceBorders(config, theme, graph.colors)
    : theme;
  return deriveBorderChannels(config,{...graph,theme:effective});
}

// Independent contrast repairs can land several roles on the same passing
// stop. Keep the weakest passing tone and move stronger roles outward.
function separateContentTones(graph: ContrastGraph, registry: ReturnType<typeof contrastRegistry>, level: ContrastLevel) {
  const tokens = new Map(graph.theme.map(token => [appearancePath(token), token]));
  const tones = graph.colors.filter(color => color.name === `neutral/${color.step}`).sort((a, b) => a.step - b.step);
  const updates: ContrastUpdate[] = [];
  let evaluate: ReturnType<typeof createContrastEvaluator> | undefined;
  for (const mode of ["light", "dark"] as const) {
    const scale = mode === "light" ? tones : [...tones].reverse();
    for (const owner of ["text", "icon"]) {
      let previous = -1;
      for (const role of ["tertiary", "secondary", "primary", "contrast"]) {
        const path = `${root}${owner}/${role}/foreground`;
        const token = tokens.get(path);
        const current = token?.[`${mode}Origin`] === "auto" ? scale.findIndex(tone => tone.name === token[mode]) : -1;
        if (previous >= 0 && current >= 0 && (current <= previous || scale[current].hex === scale[previous].hex)) {
          const checkTone = evaluate ??= createContrastEvaluator(graph, registry, level);
          const affected = new Set([path]);
          const next = scale.findIndex((tone, index) => index > previous && tone.hex !== scale[previous].hex &&
            checkTone(undefined, {path, mode, value: tone.name}, affected)
              .every(check => check.mode !== mode || check.status === "pass" || check.status === "exempt"));
          if (next >= 0) {
            updates.push({id: path, mode, value: scale[next].name});
            previous = next;
            continue;
          }
        }
        previous = current;
      }
    }
  }
  return updates;
}

/** Pure generation: authored config is never mutated to implement a recommendation. */
export function resolveSemanticForegrounds(graph:ContrastGraph,options:ForegroundResolutionOptions={}):ResolvedAlias[]{
  if(options.automatic===false&&!options.strict)return copyTheme(graph.theme);
  const key=JSON.stringify({graph,options}),cached=foregroundCache.get(key);if(cached)return copyTheme(cached);
  let theme=copyTheme(graph.theme);
  const registry=contrastRegistry(theme,options.contrast);
  const target = options.strict ? options.strictContrastTarget ?? "auto" : "auto";
  const level = options.strict === "AAA" ? "AAA" : "AA";
  const solidOnly = target === "solid-white";
  if (solidOnly) {
    theme = applyContrastUpdates(theme, whiteSolidForegrounds({...graph, theme}), graph.colors, true);
  }
  // Run before the normal AA pass so it cannot replace a fixed foreground.
  if (target === "background" || solidOnly) {
    const updates = backgroundCorrections({...graph, theme}, registry, level, (path, token, mode) => {
      const origin = token[`${mode}Origin`];
      return !!origin && origin !== "user" && (solidOnly ? solidSurface(path) : localBackground(path));
    });
    theme = applyContrastUpdates(theme, updates, graph.colors, true);
  }
  const foregroundPaths = new Set(registry.pairs.map(pair => pair.foreground)
    .filter(path => !solidOnly || !solidSurface(path)));
  if(target!=="background"&&options.automatic!==false)for(const mode of ["light","dark"] as const){
    const editable=theme.filter(token=>foregroundPaths.has(appearancePath(token))&&token[`${mode}Origin`]==="auto"&&!token[mode].startsWith("theme/")).map(token=>appearancePath(token));
    const updates=findContrastCorrections({...graph,theme},options.contrast,editable,[mode]);
    theme=applyContrastUpdates(theme,updates,graph.colors);
  }
  if(options.strict&&target!=="background"){
    const tokensByPath=new Map(theme.map(token=>[appearancePath(token),token]));
    const updates=(["light","dark"] as const).flatMap(mode=>{
      const editable = [...foregroundPaths].filter(path => {
        const origin = tokensByPath.get(path)?.[`${mode}Origin`];
        // Keep the calibrated Light ring visible and report its contrast against each surface.
        if (mode === "light" && origin === "preset" && path === root + "accessibility/focusRing/border") return false;
        return origin !== "user";
      });
      return findContrastCorrections({...graph,theme},options.contrast,editable,[mode],level,target==="foreground"?"foreground":"auto");
    });
    theme=applyContrastUpdates(theme,updates,graph.colors,true);
  }
  if (target !== "background") {
    const updates = separateContentTones({...graph, theme}, registry, level);
    if (updates.length) theme = applyContrastUpdates(theme, updates, graph.colors);
  }
  if(foregroundCache.size>=32)foregroundCache.delete(foregroundCache.keys().next().value!);
  foregroundCache.set(key,copyTheme(theme));
  return theme;
}

function applyContrastUpdates(theme:ResolvedAlias[],updates:ContrastUpdate[],colors:ColorToken[],strict=false):ResolvedAlias[]{
  const byPath=new Map(theme.map(token=>[appearancePath(token),{...token}]));
  for(const update of updates){const token=byPath.get(contrastPath(update.id));if(!token)continue;token[update.mode]=update.value;token[`${update.mode}Hex`]=colors.find(color=>color.name===update.value)?.hex??(parse(update.value)?update.value:undefined);delete token[`${update.mode}Materialized`];if(token[`${update.mode}ColorValue`])token[`${update.mode}ColorValue`]={...token[`${update.mode}ColorValue`]!,colorRef:update.value};if(strict)token[`${update.mode}A11yAdjusted`]=true}
  const hex=(reference:string,mode:ThemeMode,seen=new Set<string>()):string|undefined=>{if(seen.has(reference))return;seen.add(reference);const color=colors.find(color=>color.name===reference)?.hex;if(color)return color;if(parse(reference))return reference;const token=byPath.get(reference);return token?hex(token[`${mode}ColorValue`]?.colorRef??token[mode],mode,seen):undefined};
  for(const token of byPath.values())for(const mode of ["light","dark"]as const)token[`${mode}Hex`]=hex(token[`${mode}ColorValue`]?.colorRef??token[mode],mode);
  return [...byPath.values()];
}
