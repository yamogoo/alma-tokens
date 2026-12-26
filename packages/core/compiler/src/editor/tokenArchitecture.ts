import {buttonIntents,inputIntents} from './intentPolicy'
import {archetypePath,revisionGeometry,revisionAppearance} from './archetypeRevision'
import { assertBinding, bindingProblem, tokenKind } from '@alma-tokens/tokens/recipe-token-kinds';
import {isMetaColor} from './metaColors';
import {componentStyles} from './componentStyles';
import type {RecipeStyles} from './recipeStyles';
import {projectCardStates} from './cardSurface'
import {validateSurfacePath} from './surfaceContract'
import {borderIssues} from './borderPattern'
import {deriveSurfaceBorders} from './surfaceBorder';
import {colorChannels,surfaceStateStrategy} from './surfaceModel';
import {interactiveBaseBranches} from "./interactiveInheritance";
import {isUnassignedColorRole} from './colorRole';
import {CARD_GEOMETRY_CONTRACT_VERSION,CARD_DENSITIES,CARD_PROPERTIES,CARD_SIZES,effectiveCardGeometry} from './cardGeometry';
import {retiredGeometry} from "../layoutMigration";
import {compositionAppearance} from "./composition";
import {LEGACY_COLOR_TREATMENTS as COLOR_TREATMENTS} from '@alma-tokens/tokens/recipe-facets'
import {controlPath,CONTROL_SURFACE_ROOT,SURFACE_MODEL_ROOT,appearanceReference,semanticAxes,canonicalSemanticPath,resolveSemanticIdentity,type SemanticIdentity,relationshipModelPath,geometryModelPath,semanticPathCollisions,assertCanonicalTokenPaths} from "../semanticPath";
import {figmaOpacityRatio} from "../colorMaterialization";
import type {
  ColorToken,
  ColorTreatment,
  AlphaColorToken,
  FoundationToken,
  ResolvedAlias,
  SemanticAlias,
  ThemeBuilderConfig,
  ThemeContractToken,
  ValidationIssue,
} from "./domain";
import {resolveLayoutRelationships} from "./archetypeRelationships";

export const SEMANTIC_CORE_VERSION = 44;
/** Additive optional contracts are versioned independently of universal Core. */
export const COMPONENT_APPEARANCE_CONTRACT_VERSIONS = { input: "2.1.1" } as const;
export const COMPONENT_GEOMETRY_CONTRACT_VERSIONS = {card:CARD_GEOMETRY_CONTRACT_VERSION} as const;
export const INPUT_TREATMENTS = COLOR_TREATMENTS.filter(treatment=>treatment!=="transparent");
export const INPUT_INTENTS = ["action", "danger", "success", "warning"] as const;
export const TOKEN_INTERACTION_STATES=["default","hover","pressed","focused","selected","disabled"] as const;
export const COMPONENT_CATEGORIES = [
  "primitive",
  "control",
  "composed",
] as const;
export type ComponentCategory = (typeof COMPONENT_CATEGORIES)[number];
export interface ThemeColorValue {
  colorRef: string;
  opacityRef?: string;
}
export interface SemanticOpacityToken {
  id: string;
  reference: string;
}
export interface ComponentToken {
  origin?: SemanticAlias["lightOrigin"];
  semantic?:SemanticIdentity;
  id: string;
  reference?: string;
  value?: number;
  density?: Partial<Record<"default" | "compact" | "comfortable", string>>;
}
export type ConcreteMaterialization = "none" | "slots" | "contract";
export interface ComponentDefinition {
  geometryContractVersion?:string;
  materialization:ConcreteMaterialization;
  id: string;
  category: ComponentCategory;
  geometryArchetypes: string[];
  /** Composition relationships are distinct from intrinsic geometry aliases. */
  composition:Record<string,string>;
  flatGeometry:boolean;
  appearanceOwners: string[];
  typography?: string;
  recipe: string;
}
export interface ProductNamespace {
  id: string;
  name: string;
  slug: string;
  tokens: Array<{
    id: string;
    path: string;
    type: "color";
    light: { ref: string; opacityRef?:string };
    dark: { ref: string; opacityRef?:string };
  }>;
  components?: ComponentToken[];
}
export interface RecipeDefinition {
  styles: RecipeStyles;
  composition?:Record<string,string>;
  id: string;
  geometry: string[];
  appearance: string[];
  typography?: string;
  anatomy: string[];
  behavior: string[];
  slots:string[];
  stateModel:readonly string[];
  aria?:{role?:string;properties?:string[]};
  responsive?: Record<string, unknown>;
}
export const THEME_ARCHETYPES = [
  "canvas",
  "page",
  "view",
  "sidebar",
  "panel",
  "card",
  "modal",
  "popover",
  "tooltip",
  "message",
  "text",
  "icon",
  "thumbnail",
  "separator",
  "track",
  "thumb",
  "indicator",
  "highlight",
  "caret",
  "overlay",
  "elevation",
  "accessibility",
  "scrollbar",
] as const;
// Gradient surfaces are authored layer stacks, outside the generated color alias matrix.
export const APPEARANCE_OWNERS = [
  'models/surface', 'archetypes/gradientSurface',
  ...THEME_ARCHETYPES.map(owner => `archetypes/${owner}` as const),
] as const;
// Editor classification only. Group IDs never participate in a token path.
export const APPEARANCE_GROUPS = [
  {id:'base', label:'Base', owners:['models/surface', 'archetypes/gradientSurface']},
  {id:'layout', label:'Layout', owners:[
    'archetypes/canvas', 'archetypes/page', 'archetypes/view', 'archetypes/sidebar', 'archetypes/panel',
  ]},
  {id:'containers', label:'Containers', owners:[
    'archetypes/card', 'archetypes/modal', 'archetypes/popover', 'archetypes/tooltip', 'archetypes/message',
  ]},
  {id:'content', label:'Content', owners:[
    'archetypes/text', 'archetypes/icon', 'archetypes/thumbnail', 'archetypes/separator',
  ]},
  {id:'interaction', label:'Interaction', owners:[
    'archetypes/track', 'archetypes/thumb', 'archetypes/indicator', 'archetypes/highlight', 'archetypes/caret',
  ]},
  {id:'system', label:'System', owners:[
    'archetypes/overlay', 'archetypes/elevation', 'archetypes/accessibility', 'archetypes/scrollbar',
  ]},
] as const satisfies readonly {id:string; label:string; owners:readonly (typeof APPEARANCE_OWNERS)[number][]}[];
export type AppearanceGroupId = typeof APPEARANCE_GROUPS[number]['id'];

export const COLOR_MODELS=['surface'] as const;
export const COMPONENT_ARCHETYPES = [
  "view","card","control","item","icon","thumbnail","indicator","track","thumb","scrollbar","separator","accessibility","elevation",
] as const;
const definitions: Array<
  [string, ComponentCategory, string[], string[], string?]
> = [
  ["button", "control", ["control"], ["surface"], "label"],
  ["input", "control", ["control", "field"], ["surface", "text"], "body"],
  ["icon", "primitive", ["icon"], []],
  [
    "slider",
    "control",
    ["control", "track", "thumb"],
    ["surface", "track", "thumb", "text"],
  ],
  [
    "progressbar",
    "composed",
    ["track"],
    ["track", "surface", "text"],
  ],
  [
    "segmentedControl",
    "composed",
    ["control", "item", "separator"],
    ["surface", "separator"],
    "label",
  ],
  [
    "menu",
    "composed",
    ["panel", "item", "separator", "icon"],
    ["panel", "surface", "text", "icon"],
    "body",
  ],
  [
    "select",
    "composed",
    ["control", "popover", "item", "icon"],
    ["surface", "popover", "text", "icon"],
    "body",
  ],
  [
    "tree",
    "composed",
    ["item", "indicator", "icon", "stack"],
    ["surface", "text", "icon"],
    "body",
  ],
  [
    "colorPicker",
    "composed",
    ["control", "track", "thumb", "panel", "popover"],
    ["surface", "panel", "popover"],
  ],
];
export const CONCRETE_COMPONENTS: ComponentDefinition[] = definitions.map(
  ([id, category, geometryArchetypes, appearanceOwners, typography]) => ({
    id,
    materialization:id==="button"?"contract":"slots",
    category,
    geometryArchetypes:geometryArchetypes.filter(owner=>(COMPONENT_ARCHETYPES as readonly string[]).includes(owner)),
    flatGeometry:geometryArchetypes.length===1,
    composition:Object.fromEntries(geometryArchetypes.filter(owner=>!["control","track","thumb","indicator","icon","separator"].includes(owner)).map(owner=>[owner,["field","stack","inline"].includes(owner)?"view/gap/size/sm":`theme/default/composed/${owner}`])),
    appearanceOwners,
    typography,
    recipe: id[0]!.toUpperCase() + id.slice(1),
  }),
);
export const APPEARANCE_COMPONENTS = CONCRETE_COMPONENTS.filter(component => component.appearanceOwners.length);
// Anatomy and interaction state order come from the same declarations as the export.
function visualRecipe(id:string) {
  const styles=componentStyles(id);
  const slots=Object.keys(styles.base);
  return {id,styles,slots,anatomy:slots,stateModel:styles.statePriority};
}
const recipeAria: Record<string,RecipeDefinition["aria"]> = {
  Button:{role:"button",properties:["disabled","aria-pressed when toggle semantics apply"]},
  Input:{properties:["accessible name","aria-describedby","aria-invalid when applicable"]},
  Icon:{properties:["aria-hidden for decorative icons","role=img and aria-label for meaningful icons"]},
  Slider:{role:"slider",properties:["aria-valuemin","aria-valuemax","aria-valuenow"]},
  Progressbar:{role:"progressbar",properties:["accessible name","aria-valuenow for determinate progress"]},
};
export const RECIPES: RecipeDefinition[] = CONCRETE_COMPONENTS.map(component => ({
  ...visualRecipe(component.recipe),
  geometry: component.geometryArchetypes,
  composition: component.composition,
  appearance: component.appearanceOwners,
  typography: component.typography,
  aria: recipeAria[component.recipe],
  ...(component.id==="colorPicker"?{responsive:{wide:{minWidth:"560px"},narrow:{maxWidthExclusive:"560px"}}}:{}),
  behavior: ["Consumer owns markup, ARIA, input handling and state transitions."],
}));
RECIPES.push({
  ...visualRecipe("Group"),
  geometry: ["view"],
  appearance: [],
  behavior: ["Place default slot children directly in the root in source order."],
});
RECIPES.push({
  ...visualRecipe("SplitView"),
  geometry: ["view"],
  appearance: ["view"],
  behavior: ["Consumer owns responsive switching."],
  responsive: {
    desktop: { direction: "horizontal" },
    mobile: { direction: "vertical" },
  },
});
export const SURFACE_OPACITY_CHANNELS = [...colorChannels, "root"] as const;
export type SurfaceOpacityChannel = typeof SURFACE_OPACITY_CHANNELS[number];
export function surfaceOpacityRoleId(treatment: string, state: string, channel: string): string {
  return `opacity/surface/treatment/${treatment}/state/${state}/${channel}`;
}
/** Older presets and projects contain only per-color opacity. Keep all existing bindings. */
export function withSurfaceRootOpacity(roles: SemanticOpacityToken[]): SemanticOpacityToken[] {
  const ids = new Set(roles.map(role => role.id));
  const result = [...roles];
  for (const treatment of COLOR_TREATMENTS) {
    for (const state of TOKEN_INTERACTION_STATES) {
      const id = surfaceOpacityRoleId(treatment, state, "root");
      if (!ids.has(id)) result.push({id, reference: "opacity/100"});
    }
  }
  return result;
}
export function createSemanticOpacity(disabledStep=38): SemanticOpacityToken[] {
  const backgrounds = {
    solid: [100, 100, 100, 100, 100, disabledStep],
    subtle: [12, 16, 24, 24, 24, 8],
    transparent: [8, 16, 24, 24, 24, 0],
  };
  const borders = {
    solid: [100, 100, 100, 100, 100, disabledStep],
    subtle: [24, 32, 40, 40, 40, 12],
    transparent: [100, 100, 100, 100, 100, 100],
  };
  const roles = COLOR_TREATMENTS.flatMap((appearance) =>
    colorChannels.flatMap((channel) =>
      TOKEN_INTERACTION_STATES.map((state, index) => ({
        id: surfaceOpacityRoleId(appearance,state,channel),
        reference: `opacity/${channel === "background" ? backgrounds[appearance][index] : channel === "border" ? borders[appearance][index] : state === "disabled" ? disabledStep : 100}`,
      })),
    ),
  );
  return withSurfaceRootOpacity(roles);
}
export function productAppearancePath(path: string): string {
  const local = path.replace(/^color\//, "");
  if (/^(archetypes|primitive|control|composed)\//.test(local)) return local;
  const mappings = [
    ["gate/block", "primitive/gateBlock"],
    ["gate/item", "control/gateItem"],
    ["gate/control", "control/gateControl"],
    ["gateSphere", "primitive/gateSphere"],
    ["circuit", "composed/quantumCircuit"],
    ["code", "composed/codeEditor"],
    ["mascot", "primitive/mascot"],
    ["assets", "primitive/assets"],
    ["gradients/sidebarImage", "primitive/sidebarImage"],
  ];
  const mapping = mappings.find(
    ([prefix]) => local === prefix || local.startsWith(`${prefix}/`),
  );
  return mapping ? mapping[1] + local.slice(mapping[0]!.length) : local;
}
export function canonicalTokenPath(path: string): string {
  if(path.startsWith("theme/default/color/models/surface/"))return canonicalSemanticPath(path);
  let canonical = path
    .replace(/^component\.theme\./, "component.")
    .replace(/^component\/theme\//, "component/")
    .replace(/^theme\/default\/dimension\//, "component/default/archetypes/")
    .replace(/^theme\/default\/color\/(?:archetypes\/)?/, "theme/default/archetypes/")
    .replace(/\/listItem\//g, "/item/")
    .replace(/\/focus-ring\//g, "/focusRing/");
  if (canonical.startsWith("component."))
    canonical = canonical.replace(/\./g, "/");
  const product = canonical.match(/^theme\/([^/]+)\/color\/(.+)$/);
  if (product && product[1] !== "default")
    canonical = `theme/${product[1]}/${productAppearancePath(product[2]!)}`;
  // Older recovery builds prefixed an already qualified legacy Theme reference twice.
  // Repair only declared Default owners; raw document snapshots and Product paths stay opaque.
  canonical = canonical.replace(/^theme\/default\/archetypes\/(?:archetypes\/)+([^/]+)(?=\/|$)/, (path, owner: string) =>
    THEME_ARCHETYPES.some(known => known === owner) ? `theme/default/archetypes/${owner}` : path);
  canonical=canonical.replace(/^theme\/default\/archetypes\/sheet(?=\/|$)/,"theme/default/composed/sheet");
  canonical=canonical.replace(/^component\/default\/archetypes\/sheet(?=\/|$)/,"component/default/composed/sheet");
  return canonicalSemanticPath(canonical.replace(/^(theme|component)\/([^/]+)\/archetypes\/media(?=\/|$)/, "$1/$2/archetypes/thumbnail").replace(/^media(?=\/|$)/, "thumbnail"));
}
function legacyAppearancePath(alias:SemanticAlias):string {return appearanceReference(canonicalTokenPath(alias.exportId??alias.id))}
// Matrix cells, the catalog and the preview resolve the same graph repeatedly.
// Keep the authored key in the cache entry because editors can rename an alias.
const appearancePaths = new WeakMap<SemanticAlias, { key: string; path: string }>();
export function appearancePath(alias: SemanticAlias): string {
  const key = alias.exportId ?? alias.id;
  const cached = appearancePaths.get(alias);
  if (cached?.key === key) return cached.path;
  const path = canonicalSemanticPath(legacyAppearancePath(alias));
  appearancePaths.set(alias, { key, path });
  return path;
}
export function composeOpacity(
  theme: ResolvedAlias[],
  roles: SemanticOpacityToken[],
  foundations: readonly number[],
  overrides: ThemeBuilderConfig["themes"]["transparency"],
  statePattern?: ThemeBuilderConfig["themes"]["statePattern"],
): ResolvedAlias[] {
  const byId = new Map(roles.map((role) => [role.id, role.reference]));
  return theme.map((token) => {
    const path = appearancePath(token),
      match = relationshipModelPath(path).match(
        /^(?:theme\/default\/models|themes\/extends)\/surface\/.+\/(solid|subtle|transparent|outline)\/(?:high\/|medium\/|low\/)?(background|foreground|border)\/(default|hover|pressed|focused|selected|disabled)$/,
      );
    const result = { ...token, exportId: path,semantic:resolveSemanticIdentity(path) };
    if (!match && token.extension !== "custom") return result;
    for (const mode of ["light", "dark"] as const) {
      const localSelection=overrides.overrides[token.id]?.[mode];
      const authoredValue=localSelection&&localSelection!=="inherit"
        ? token[`${mode}AlphaRef`]??"opacity/100"
        : token[`${mode}ColorValue`]?.opacityRef??token[`${mode}OpacityRef`]??(!match?token[`${mode}AlphaRef`]:undefined);
      const authoredRef=authoredValue?canonicalSemanticPath(authoredValue):undefined;
      if(authoredRef){
        result[`${mode}OpacityRef`]=authoredRef;
        result[`${mode}ColorValue`]={colorRef:token[mode],opacityRef:authoredRef};
        const authoredRaw=byId.get(authoredRef)??authoredRef,authoredStep=Number(authoredRaw.split("/").at(-1));
        result[`${mode}AlphaRef`]=authoredRaw;
        result[`${mode}Alpha`]=foundations.includes(authoredStep)&&authoredStep<100?figmaOpacityRatio(authoredStep):undefined;
        continue;
      }
      if(!match)continue;
      const semanticRef = surfaceOpacityRoleId(match[1],match[3],match[2]),
        raw = byId.get(semanticRef),
        step = raw ? Number(raw.split("/").at(-1)) : NaN;
      // Explicit compatibility overrides keep their visual value. Native Material
      // state layers remain target-owned and do not inherit generic opacity.
      if (
        (overrides.categoryRules.surface?.[mode] &&
          overrides.categoryRules.surface?.[mode] !== "inherit") ||
        (surfaceStateStrategy(statePattern,path.startsWith(SURFACE_MODEL_ROOT+'/')?match[1] as ColorTreatment:undefined) === "alpha-overlay" && token.extension === "material")
      ) {
        const compatibilityRaw=token[`${mode}AlphaRef`]??"opacity/100",compatibilityRef=compatibilityRaw===raw?semanticRef:compatibilityRaw;
        result[`${mode}OpacityRef`]=compatibilityRef;
        result[`${mode}ColorValue`]={colorRef:token[mode],opacityRef:compatibilityRef};
        continue;
      }
      result[`${mode}OpacityRef`] = semanticRef;
      result[`${mode}ColorValue`] = {
        colorRef: token[mode],
        opacityRef: semanticRef,
      };
      result[`${mode}AlphaRef`] = raw;
      result[`${mode}Alpha`] =
        foundations.includes(step) && step < 100 ? figmaOpacityRatio(step) : undefined;
      result[`${mode}Materialized`] =
        step < 100
          ? `generated/alpha/${token[mode]}/${semanticRef.slice("opacity/".length)}`
          : undefined;
    }
    return result;
  });
}
export function generateComponentContracts(
  config: ThemeBuilderConfig,
  archetypes: ThemeContractToken[],
): ComponentToken[] {
  const geometry = archetypes.filter((token) =>
    token.id.startsWith("component/default/archetypes/"),
  );
  const tokens: ComponentToken[] = geometry.map((token) => ({
    id: token.id,
    reference: token.reference,
    density: token.id.startsWith("component/default/archetypes/card/")?Object.fromEntries(CARD_DENSITIES.map(mode=>{const match=token.id.match(/card\/size\/(sm|md|lg)\/(paddingInline|paddingBlock|radius)$/)!;return [mode,effectiveCardGeometry(config).density[mode][match[1] as typeof CARD_SIZES[number]][match[2] as typeof CARD_PROPERTIES[number]]]})):undefined,
    value: token.reference ? undefined : Number(token.value),
  }));
  if(config.axes){
    for(const density of ["default","compact","comfortable"] as const){
      const source=config.relationships?resolveLayoutRelationships(config.axes.density[density],config.relationships,density):config.axes.density[density];
      for(const token of tokens){if(token.id.startsWith("component/default/archetypes/card/"))continue;const suffix=geometryModelPath(token.id.slice("component/default/archetypes/".length)),reference=suffix.split("/").reduce<unknown>((value,key)=>value&&typeof value==="object"?(value as Record<string,unknown>)[key]:undefined,source);if(typeof reference==="string"){token.density??={};token.density[density]=reference}}
    }
  }
  for (const id of config.components.enabled) {
    const definition = CONCRETE_COMPONENTS.find(
      (component) => component.id === id,
    );
    if (!definition || (config.components.materialization?.[id]??definition.materialization)==="none") continue;
    for (const token of geometry) {
      const suffix = token.id.slice("component/default/archetypes/".length),
        owner = suffix.split("/")[0]!;
      if (!definition.geometryArchetypes.includes(owner)) continue;
      const local =
        definition.flatGeometry
          ? suffix.slice(owner.length + 1)
          : suffix;
      tokens.push({
        id: `component/default/${definition.category}/${id}/${local}`,
        reference: token.id,
      });
    }
  }
  if(config.components.enabled.includes("progressbar")&&config.components.materialization?.progressbar!=="none")for(const token of geometry.filter(token=>token.id.startsWith("component/default/archetypes/track/")))tokens.push({id:token.id.replace("archetypes/track/","composed/progressbar/fill/"),reference:token.id});
  for (const override of config.components.overrides) {
    if(retiredGeometry(override.id))throw new Error(`Retired geometry ${override.id} is migration input only; normalize and review the composition mapping first.`);
    const index = tokens.findIndex((token) => token.id === override.id);
    if (index < 0) tokens.push(override);
    else tokens[index] = override;
  }
  for (const product of config.products)
    tokens.push(
      ...(product.components ?? []).map((token) => ({
        ...token,
        id: `component/${product.slug}/${token.id.replace(/^component\/[^/]+\//, "")}`,
      })),
    );
  const result=revisionGeometry(config,tokens.map(token=>({...token,id:canonicalSemanticPath(token.id),semantic:resolveSemanticIdentity(token.id),reference:token.reference?canonicalSemanticPath(token.reference):undefined,density:token.density?Object.fromEntries(Object.entries(token.density).map(([mode,reference])=>[mode,canonicalSemanticPath(reference)])):undefined})));
  for(const [path,binding] of Object.entries(config.platform.context?.geometry??{})){
    const id=path.replaceAll('.','/')
    const token=result.find(t=>t.id===id)
    if(!token||!id.startsWith('component/default/archetypes/')||!tokenKind(id))throw Error('Unsupported platform geometry '+path)
    for(const density of CARD_DENSITIES){
      const value=binding.density?.[density]??binding.reference
      if(!value)continue
      const ref=value.replaceAll('.','/')
      assertBinding(id,ref)
      if(ref.startsWith('component/')&&!ref.startsWith('component/default/archetypes/'))throw Error('Invalid geometry dependency '+value)
      ;(token.density??={})[density]=ref
      if(density==='default')token.reference=ref
    }
  }
  return result
}
export interface ConcreteAppearanceBinding {slot:string;source:string;backgroundSlot?:string;contrastKind?:"text"|"nonText"}
export function concreteAppearanceSlots(id:string,intents:readonly string[]=INPUT_INTENTS):ConcreteAppearanceBinding[]{
 const bindings:ConcreteAppearanceBinding[]=[];
 if(id==="input"){
  for(const channel of ["background","border"])for(const state of TOKEN_INTERACTION_STATES)bindings.push({slot:`container/${channel}/${state}`,source:`surface/neutral/solid/low/${channel}/${state}`});
  bindings.push({slot:"value/foreground",source:"surface/neutral/solid/low/foreground/default"},{slot:"placeholder/foreground",source:"surface/neutral/solid/low/foreground/default"});
  for(const state of TOKEN_INTERACTION_STATES)bindings.push({slot:`icon/state/${state}/foreground`,source:`surface/neutral/solid/low/foreground/${state}`});
  for(const intent of intents)for(const state of TOKEN_INTERACTION_STATES){
   const prefix=`intent/${intent}`,backgroundSlot=`${prefix}/container/state/${state}/background`,source=`surface/${intent}/solid/low`;
   for(const channel of ["background","border"])bindings.push({slot:`${prefix}/container/state/${state}/${channel}`,source:`${source}/${channel}/${state}`});
   for(const slot of ["value","placeholder","icon"])bindings.push({slot:`${prefix}/${slot}/state/${state}/foreground`,source:`${source}/foreground/${state}`,backgroundSlot,contrastKind:slot==="icon"?"nonText":"text"});
  }
 }
 if(id==="input"){
  const legacy=[...bindings];
  for(const treatment of INPUT_TREATMENTS)for(const binding of legacy){
   const source=binding.source.replace("/solid/",`/${treatment}/`);
   const state=binding.slot.match(/(?:state\/|\/)(default|hover|pressed|focused|selected|disabled)(?:\/foreground)?$/)?.[1]??"default";
   bindings.push({...binding,slot:`treatment/${treatment}/${binding.slot}`,source,contrastKind:binding.contrastKind??(binding.slot.startsWith("icon/")?"nonText":"text"),backgroundSlot:binding.backgroundSlot?`treatment/${treatment}/${binding.backgroundSlot}`:binding.slot.startsWith("value/")||binding.slot.startsWith("placeholder/")||binding.slot.startsWith("icon/")?`treatment/${treatment}/container/background/${state}`:undefined});
  }
 }
 if(id==="slider")bindings.push({slot:"track/background",source:"track/background"},{slot:"activeTrack/background",source:"surface/action/solid/background/default"},{slot:"thumb/background",source:"thumb/background"},{slot:"thumb/border",source:"thumb/border"},{slot:"label/foreground",source:"text/primary/foreground"});
 if(id==="progressbar")bindings.push({slot:"track/background",source:"track/background"},{slot:"fill/background",source:"surface/action/solid/background/default"});
 return bindings;
}
export function tokenMaterializationReport(theme:ResolvedAlias[],config:ThemeBuilderConfig){const report:Record<string,{count:number;aliases:number;authoredOverrides:number}>={};for(const category of ["archetypes",...COMPONENT_CATEGORIES])report[category]={count:0,aliases:0,authoredOverrides:0};for(const token of theme){const path=appearancePath(token),kind=path.split("/")[2]??"other",row=report[kind]??={count:0,aliases:0,authoredOverrides:0};row.count++;if(config.themes.componentOverrides?.some(override=>override.id===path))row.authoredOverrides++;else if(token.light.startsWith("theme/")&&token.dark.startsWith("theme/"))row.aliases++}return report}
export function generateConcreteTheme(
  config: ThemeBuilderConfig,
  archetypes: ResolvedAlias[],
  colors: ColorToken[] = [],
  appearance = config.axes?.selection.appearance,
): ResolvedAlias[] {
  archetypes=projectCardStates(config,archetypes,colors)
  const output = [...archetypes,...compositionAppearance(config,archetypes)];
  const allowed=config.themes.revision?buttonIntents(config).names:undefined;
  for (const id of config.components.enabled) {
    const component = CONCRETE_COMPONENTS.find((item) => item.id === id);
    if (!component) continue;
    const policy=config.components.materialization?.[id]??component.materialization;
    if(policy==="none")continue;
    const inputDomain=config.themes.revision && id==='input'?inputIntents(config).names:undefined;
    for(const binding of concreteAppearanceSlots(id,inputDomain).filter(binding=>policy==="slots"||(binding.slot.startsWith("intent/")||binding.slot.startsWith("treatment/")))){const path=controlPath(appearanceReference(binding.source),config.themes.revision),source=archetypes.find(token=>legacyAppearancePath(token)===path);if(!source){
      const slot=canonicalSemanticPath('theme/default/'+component.category+'/'+id+'/'+binding.slot)
      if(config.themes.revision && semanticAxes(path).intent==='neutral' &&
        config.themes.default?.bindings?.some(row=>row.id===slot))continue
      throw new Error(`Unresolved ${id} slot ${binding.source}`)
    }
    const name=`theme/default/${component.category}/${id}/${binding.slot}`;output.push({...source,id:name,exportId:name,light:path,dark:path,lightColorValue:undefined,darkColorValue:undefined,lightOpacityRef:undefined,darkOpacityRef:undefined,lightAlphaRef:undefined,darkAlphaRef:undefined})}
    if(policy==="slots")continue;
    for (const alias of archetypes) {
      const path = legacyAppearancePath(alias),
        suffix = path.replace(/^theme\/default\/(?:archetypes|models)\//, "");
      if (path === suffix) continue;
      const owner = suffix.split("/")[0]!;
      if(owner==='controlSurface' && id==='button'){
        if(!allowed?.includes(semanticAxes(path).intent))continue;
        const name='theme/default/control/button/'+suffix;
        output.push({...alias,id:name,exportId:name,light:path,dark:path,lightColorValue:undefined,darkColorValue:undefined,lightOpacityRef:undefined,darkOpacityRef:undefined,lightAlphaRef:undefined,darkAlphaRef:undefined});
        continue;
      }
      if (!component.appearanceOwners.includes(owner)) continue;
      // A concrete binding is generated only for a registered, enabled contract.
      const local =
          component.appearanceOwners.length === 1
            ? suffix.slice(owner.length + 1)
            : suffix,
        name = `theme/default/${component.category}/${id}/${local}`;
      output.push({
        ...alias,
        id: name,
        exportId: name,
        light: path,
        dark: path,
        lightColorValue: undefined,
        darkColorValue: undefined,
        lightOpacityRef: undefined,
        darkOpacityRef: undefined,
        lightMaterialized: undefined,
        darkMaterialized: undefined,
      });
    }
  }
  const positions = new Map<string,number>();
  for(const [index, token] of output.entries()){
    const key=canonicalSemanticPath(legacyAppearancePath(token));
    const id=config.themes.revision && !key.includes('/archetypes/icon/')?archetypePath(key):key;
    if(!positions.has(id))positions.set(id,index);
  }
  const mode=appearance && config.axes?.appearance[appearance]?.colorMode;
  const patch=appearance && config.themes.revision?.appearanceBindings?.[appearance];
  const converted=new Set(config.themes.revision?.convertedSlots);
  const publicNeutral=archetypes.some(row=>row.id.startsWith(CONTROL_SURFACE_ROOT+'/intent/neutral/'));
  const bindings=(config.themes.default?.bindings??[]).filter(binding=>{
    if(!converted.has(binding.id))return true;
    if(binding.id.startsWith('theme/default/control/input/'))return true;
    if(!binding.id.startsWith('theme/default/control/button/controlSurface/'))return !publicNeutral;
    if(config.themes.revision?.prominence?.enabled)return false;
    const parent=binding.id.replace('theme/default/control/button/controlSurface',CONTROL_SURFACE_ROOT);
    return positions.has(parent) && allowed?.includes(semanticAxes(parent).intent);
  }).map(binding=>{
    const value=patch && patch[binding.id];
    return value && mode ? {...binding,[mode]:value.colorRef,[`${mode}OpacityRef`]:value.opacityRef} : binding;
  });
  for (const override of [...bindings, ...config.themes.componentOverrides ?? []]) {
    const index = positions.get(canonicalSemanticPath(override.id)) ?? -1,
      token: ResolvedAlias = { ...override, exportId: override.id };
    for (const mode of ["light", "dark"] as const) {
      if(override[`${mode}Origin`]==="auto"&&index>=0){
        const prior=output[index]!;token[mode]=prior[mode];
        for(const suffix of ["Hex","Origin","ColorValue","OpacityRef","AlphaRef","Alpha","Materialized"] as const){const key=`${mode}${suffix}` as const;Object.assign(token,{[key]:prior[key]})}
        continue;
      }
      const color = colors.find((color) => color.name === override[mode]),
        inherited = output[positions.get(canonicalSemanticPath(override[mode])) ?? -1];
      if (override[mode]) token[`${mode}Origin`] ??= 'user';
      token[`${mode}Hex`] = color?.hex ?? inherited?.[`${mode}Hex`];
      const prior= index>=0?output[index]:undefined;
      const inheritedOpacity=(source:ResolvedAlias|undefined,seen=new Set<string>()):string|undefined=>{
        if(!source||seen.has(source.id))return;seen.add(source.id);
        const direct=source[`${mode}ColorValue`]?.opacityRef??source[`${mode}OpacityRef`];if(direct)return direct;
        return inheritedOpacity(output.find(item=>appearancePath(item)===canonicalSemanticPath(source[mode])),seen);
      };
      // A palette-only color edit keeps the slot's existing opacity contract.
      // Theme references already inherit their own composition exactly once.
      const opacityRef = override[`${mode}OpacityRef`]??(!override[mode].startsWith("theme/") || isMetaColor(override[mode]) ? inheritedOpacity(prior) : undefined);
      if (opacityRef) {
        const raw =
            config.opacity.find((role) => role.id === opacityRef)?.reference ??
            opacityRef,
          step = Number(raw.split("/").at(-1));
        token[`${mode}OpacityRef`] = opacityRef;
        token[`${mode}ColorValue`] = { colorRef: override[mode], opacityRef };
        token[`${mode}AlphaRef`] = raw;
        token[`${mode}Alpha`] = step < 100 ? figmaOpacityRatio(step) : undefined;
      }
    }
    if (index < 0) {
      positions.set(canonicalSemanticPath(override.id),output.length);
      output.push(token);
    }
    else output[index] = token;
  }
  return revisionAppearance(config,deriveSurfaceBorders(config,output,colors).map(token=>{
    const composed={...token};
    for(const mode of ["light","dark"] as const){
      const reference=token[mode],legacy=reference.match(/^generated\/alpha\/(.+)\/(\d+)$/);
      // Theme aliases inherit their source composition exactly once.
      const opacityRef=token[`${mode}OpacityRef`]??(reference.startsWith("theme/")?undefined:token[`${mode}AlphaRef`])??(legacy?`opacity/${Number(legacy[2])}`:undefined);
      if(!token[`${mode}ColorValue`]&&opacityRef){composed[mode]=legacy?.[1]??reference;composed[`${mode}ColorValue`]={colorRef:composed[mode],opacityRef};composed[`${mode}OpacityRef`]=opacityRef}
      if(reference.startsWith("theme/")&&!token[`${mode}ColorValue`]&&!token[`${mode}OpacityRef`])composed[`${mode}AlphaRef`]=undefined;
      composed[`${mode}Materialized`]=undefined;
    }
    composed.id=canonicalSemanticPath(composed.id);composed.exportId=canonicalSemanticPath(legacyAppearancePath(composed));composed.semantic=resolveSemanticIdentity(composed.exportId);Object.assign(composed,{canonicalIdentity:composed.exportId,semanticAxes:semanticAxes(composed.exportId)});
    for(const mode of ["light","dark"] as const){composed[mode]=canonicalSemanticPath(composed[mode]);const value=composed[`${mode}ColorValue`];if(value)composed[`${mode}ColorValue`]={...value,colorRef:canonicalSemanticPath(value.colorRef)}}
    return composed;
  }));
}
export function validateArchitecture(
  config: ThemeBuilderConfig,
  theme: ResolvedAlias[],
  components: ComponentToken[],
  foundations: FoundationToken[],
  alpha: AlphaColorToken[] = [],
  palette?: ColorToken[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [],
    numeric = new Map(foundations.map((token) => [token.name, token.value])),
    opacity = new Map(
      config.opacity.map((token) => [token.id, token.reference]),
    ),
    geometry = new Map(components.map((token) => [token.id, token])),
    appearance = new Map(theme.map((token) => [appearancePath(token), token]));
  const fail = (path: string, message: string) =>
    issues.push({
      id: `architecture-${issues.length}`,
      severity: "error",
      path,
      message,
    });
  if(config.themes.surfaceBases){
    const model=config.themes.surfaceBases,branches=interactiveBaseBranches(theme,config.themes.revision?CONTROL_SURFACE_ROOT:SURFACE_MODEL_ROOT);
    if(model.version!==1)fail("themes/surfaceBases","Unsupported Interactive base-color relationship version.");
    const colors=palette?new Set(palette.map(color=>color.name)):undefined,families=new Set(config.colors.sources.flatMap(source=>isUnassignedColorRole(source.role)?[source.name]:[source.name,source.role.toLowerCase()]));
    for(const [path,values]of Object.entries(model.branches)){
      if(!branches.has(controlPath(path,config.themes.revision)))fail(path,"Base colors require an existing Interactive semantic branch.");
      for(const reference of Object.values(values)){
        if(reference && isMetaColor(reference) && appearance.has(reference))continue;
        const match=reference?.match(/^(.+)\/(\d+)$/);if(!match||(colors?!colors.has(reference!):!families.has(match[1]!)))fail(path,`Unresolved palette base color ${reference}.`)}
    }
  }
  const ownership = (from: string, to: string) => {
    const source = from.match(
        /^(theme|component)\/([^/]+)\/(archetypes|primitive|control|composed)\//,
      ),
      target = to.match(
        /^(theme|component)\/([^/]+)\/(archetypes|primitive|control|composed)\//,
      );
    if (!source || !target) return;
    if (source[1] !== target[1])
      fail(from, "Appearance and geometry cannot depend on each other.");
    if (source[2] !== target[2] && target[2] !== "default")
      fail(from, "Default and sibling products cannot depend on a product.");
    if (source[3] === "archetypes" && target[3] !== "archetypes")
      fail(from, "Archetypes cannot depend on concrete components.");
  };
  const duplicates = (ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) fail(id, "Duplicate canonical identity.");
      seen.add(id);
    }
  };
  duplicates(components.map((token) => token.id));
  duplicates(theme.map(appearancePath));
  duplicates(config.opacity.map((token) => token.id));
  for (const role of config.opacity) {
    if (
      !/^opacity\/(interactive|content|overlay|effect|surface)\//.test(role.id)
    )
      fail(role.id, "Unknown semantic opacity domain.");
    if (!numeric.has(role.reference) || !role.reference.startsWith("opacity/"))
      fail(role.id, `Unresolved Foundation opacity ${role.reference}.`);
    const value = numeric.get(role.reference);
    if (
      value !== undefined &&
      (!Number.isFinite(value) || value < 0 || value > 1)
    )
      fail(role.id, "Opacity must be finite and within 0..1.");
  }
  const visiting = new Set<string>(),
    visited = new Set<string>();
  const visit = (id: string) => {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      fail(id, "Alias cycle.");
      return;
    }
    visiting.add(id);
    const token = geometry.get(id);
    if (token?.reference) {
      ownership(id, token.reference);
      if (geometry.has(token.reference)) visit(token.reference);
      else if (!numeric.has(token.reference))
        fail(id, `Unresolved geometry ${token.reference}.`);
    } else if (token && !Number.isFinite(token.value))
      fail(id, "Geometry literal must be finite.");
    visiting.delete(id);
    visited.add(id);
  };
  for (const token of components) {
    if (/listItem|component[/.]theme|theme\/default\/dimension/.test(token.id))
      fail(token.id, "Legacy identity in canonical output.");
    for (const source of [token.reference, ...Object.values(token.density ?? {})]) {
      if (!source) continue;
      const problem = bindingProblem(tokenKind(token.id), source);
      if (problem) fail(token.id, problem);
    }
    visit(token.id);
  }
  for (const mode of ["light", "dark"] as const) {
    visiting.clear();
    visited.clear();
    const walk = (id: string) => {
      if (visited.has(id)) return;
      if (visiting.has(id)) {
        fail(id, "Appearance alias cycle.");
        return;
      }
      visiting.add(id);
      const token = appearance.get(id),
        ref = token?.[mode];
      if (ref?.startsWith("component/"))
        fail(id, "Theme cannot reference geometry.");
      if (ref?.startsWith("theme/")) {
        ownership(id, ref);
        if (!appearance.has(ref)) fail(id, `Unresolved appearance ${ref}.`);
        else walk(ref);
      }
      if (
        token?.[`${mode}OpacityRef`] &&
        !opacity.has(token[`${mode}OpacityRef`]!) &&
        !numeric.has(token[`${mode}OpacityRef`]!)
      )
        fail(id, "Unresolved semantic opacity.");
      if (
        !token?.[`${mode}Hex`] ||
        !/^#[0-9a-f]{6}$/i.test(token[`${mode}Hex`]!)
      )
        fail(id, "Unresolved or invalid color.");
      visiting.delete(id);
      visited.add(id);
    };
    for (const id of appearance.keys()) walk(id);
  }
  for (const token of alpha) {
    const semanticRaw = opacity.get(token.opacityRef) ?? token.opacityRef,
      raw = token.rawOpacityRef ?? semanticRaw;
    if (!numeric.has(semanticRaw) || !numeric.has(raw))
      fail(token.id, "Unresolved generated alpha opacity.");
    else if (Math.abs(numeric.get(semanticRaw)! - numeric.get(raw)!) > 1e-9)
      fail(
        token.id,
        "Generated Alpha differs from its semantic opacity composition.",
      );
  }
  for (const [name, value] of Object.entries(config.foundations.values ?? {})) {
    if (!numeric.has(name))
      fail(
        name,
        "An override cannot change a Foundation profile's vocabulary.",
      );
    if (!Number.isFinite(value))
      fail(name, "Foundation override must be finite.");
  }
  const slugs = new Set<string>();
  for (const product of config.products) {
    if (
      product.slug === "default" ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug) ||
      slugs.has(product.slug)
    )
      fail(`product/${product.id}`, "Invalid or duplicate product slug.");
    slugs.add(product.slug);
  }
  for(const collision of semanticPathCollisions([...theme.map(appearancePath),...components.map(token=>token.id),...config.opacity.map(token=>token.id)],config.settings?.includeSemanticAxis!==false))fail(collision.path,`Cannot omit semantic axes because these paths would collide: ${collision.canonicalPaths.join(" and ")} → ${collision.path}`);
  if(config.themes.revision){
    for(const row of theme)for(const path of [appearancePath(row),row.light,row.dark])validateSurfacePath(path,config.themes.revision)
    issues.push(...borderIssues(theme))
  }
  return issues;
}

/** Numeric alias traversal shared by consumer previews and composition tests. */
export function geometryResolver(tokens:ComponentToken[],foundations:FoundationToken[]) {
 const geometry=new Map(tokens.map(token=>[token.id,token]))
 const primitives=new Map(foundations.map(token=>[token.name,token.value]))
 return (identity:string,density:'default'|'compact'|'comfortable'='default')=>{
   assertCanonicalTokenPaths([identity])
   const seen=new Set<string>()
   function resolve(id:string):number {
     if(seen.has(id))throw new Error('Alias cycle at '+id)
     if(primitives.has(id))return primitives.get(id)!
     const token=geometry.get(id)
     if(!token)throw new Error('Unresolved geometry '+id)
     seen.add(id)
     const reference=token.density?.[density]??token.reference
     if(reference)assertBinding(id,reference)
     const value=reference?resolve(reference):token.value
     if(value===undefined||!Number.isFinite(value))throw new Error('Non-finite geometry '+id)
     return value
   }
   return resolve(identity)
 }
}
export function resolveGeometryToken(tokens:ComponentToken[],foundations:FoundationToken[],identity:string,density:"default"|"compact"|"comfortable"="default"):number {
 return geometryResolver(tokens,foundations)(identity,density)
}
