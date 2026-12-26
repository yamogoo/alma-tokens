import {migrateTypography} from './typographyMigration'
import type {CarrierId,HmiDeviceType,PlatformId,ViewingDistance} from '@alma-tokens/core-tokens/product'
export type {CarrierId,HmiDeviceType,PlatformId,ViewingDistance} from '@alma-tokens/core-tokens/product'
import {cleanRolePath} from './colorRole'
import { LEGACY_COLOR_TREATMENTS } from '@alma-tokens/tokens/recipe-facets'
import { controlPath, CONTROL_SURFACE_ROOT } from '../semanticPath';
import { patternStep, stateShift } from './intentPolicy';
import { resolveAppearanceValues, validateRoleBindings } from '@alma-tokens/tokens/appearance';
import { distanceFactor, hmiSize, minimum, activeTargets, type Interaction } from './projectInteraction';
import type { AppearanceChannel, colorChannels } from './appearanceChannels';
import type { EffectBindings, MetaEffect } from './metaEffects';
import {isMetaColor, offsetStep, metaColorAliases, type MetaColor} from './metaColors';
import { controlCalibration } from '@alma-tokens/core-tokens/product';
import {generateFoundations} from './foundationGeneration';
import {migrateSizingReferences} from './sizingMigration';
import {ELEVATION_DEPTH_REFERENCES,elevationDepthPath,elevationOpacityStep} from './elevation';
import {contractCssName,cssName} from './dtcg/css';
import {publicName} from './dtcg/naming';
import {dsPrefix} from '@alma-tokens/tokens/prefix';
import {deriveSurfaceProminences,defaultSurfaceModel,defaultSurfaceTreatmentPattern,DEFAULT_SURFACE_STATE_TONES,effectiveSurfaceForegroundToneOffset,effectiveSurfaceStateTones,usesOpacityStateGeneration,surfaceStateStrategy,type SurfaceStateChannel,type SurfaceChannelToneOffsets,type SurfaceStateToneOffsets,type SurfaceTreatmentStatePattern,type SurfaceModelConfig,type SurfaceDerivation} from './surfaceModel';
import {isUnassignedColorRole} from './colorRole';
import almaDefaultSettings from './fixtures/almaDefaultSettings.json';
import {defaultBackgrounds} from './backgroundEffects';
import {initializeCardGeometry,effectiveCardGeometry,CARD_SIZES,CARD_PROPERTIES} from './cardGeometry';
import {resolveBaseColor,isExplicitValue,interactiveForegroundSeed,interactiveBackgroundSeed,type InteractiveBaseColors} from "./interactiveInheritance";
import {
  defaultCompositionConfig,
  viewTokens,
  effectiveComposition,
} from "./composition";
import {
  COLOR_TREATMENTS,
  SURFACE_INTENTS,CONTROL_SIZES,ICON_SIZES,
  canonicalSemanticPath,
  semanticAxes,
  relationshipModelPath,
  surfaceGenerationPath,
  serializeTokenGraph,
  assertSemanticPaths,
  resolveSemanticIdentity,
  type SemanticIdentity,
} from "../semanticPath";
import { figmaOpacityRatio } from "../colorMaterialization";
import {
  resolveSemanticForegrounds,
  evaluateContrast,
  contrastIssues,
  type ContrastConfig,
  type ForegroundResolutionOptions,
  type StrictContrastTarget,
  type StrictContrastMode,
  getStrictContrastMode,
} from "./contrast";
import {
  TOKEN_INTERACTION_STATES,
  composeOpacity,
  appearancePath,
  createSemanticOpacity,
  withSurfaceRootOpacity,
  productAppearancePath,
  type ComponentToken,
  type ProductNamespace,
  type SemanticOpacityToken,
  type ThemeColorValue,
} from "./tokenArchitecture";
import {
  DEFAULT_COLOR_PROFILE,
  hexToRgb as rgb,
  colorAtStep as generatedColorAtStep,
  type SourceColor as GeneratorSourceColor,
  colorPrimitiveName,
  compositeColor,
  generateColorRoles as engineGenerateColorRoles,
  generateColors as engineGenerateColors,
  generateTypography,
  getModernIdeTypographyPreset,
  getTypographyPresets,
  rgbToOklch,
  rgbaCss,
} from "./engines.ts";
export {
  colorPrimitiveName,
  compositeColor,
  generateFoundations,
  generateTypography,
  rgbToOklch,
  rgbaCss,
};
import { createThemeAxes, normalizeThemeAppearances, type ThemeAxes } from "./themeAxes";
import {
  createArchetypeRelationships,
  relationshipWarnings,
  type ArchetypeRelationships,
} from "./archetypeRelationships";
import {
  EXTENDED_COLOR_STEPS,
  STANDARD_COLOR_STEPS,
  colorScaleSteps,
  resolveColorSteps,
  moveScaleStep,
} from "./colorScales";
export {
  EXTENDED_COLOR_STEPS,
  STANDARD_COLOR_STEPS,
  colorScaleSteps,
  resolveColorSteps,
  moveScaleStep,
  type ColorScaleProfile,
} from "./colorScales";

export type StepId =
  | "platform"
  | "foundations"
  | "typography"
  | "colors"
  | "themes"
  | "validation"
  | "icons"
  | "assets"
  | "geometry"
  | "preview"
  | "settings"
  | "export";
export type ThemeMode = "light" | "dark";
export type Density = "compact" | "comfortable" | "spacious";
export type ScaleProfile = "linear" | "perceptual" | "oklch" | "material" | "hct";
export type FrameworkId = "alma" | "shadcn" | "material3" | "apple-hig";
export type FoundationProfileId =
  | "web"
  | "desktop"
  | "android-material3"
  | "ios"
  | "hmi"
  | "desktop-modern-ide";
export type TypographyModelId = "advanced-ds" | "material3" | "apple-hig";
export type TypographyPresetId = "alma" | "modern-ide";
export type SystemPresetId = "alma-default" | "modern-ide" | "ios";
export type TransparencyPreset =
  | "opaque"
  | "subtle"
  | "layered"
  | "glass"
  | "custom";
export type StateColorStrategy = "auto" | "tone-shift" | "alpha-overlay";
export type StateApplicationMode = "pattern" | "custom";
export type ColorTreatment = (typeof COLOR_TREATMENTS)[number];
export type AlphaSelection = "inherit" | "opaque" | `alpha/${number}`;

export interface SourceColor {
  distribution?: GeneratorSourceColor["distribution"];
  algorithm?: ScaleProfile;
  id: string;
  name: string;
  hex: string;
  /** Semantic alias family, or "none" to generate a primitive color scale only. */
  role: string;
  /** @deprecated v46 input only. Tone stops are owned by colors.steps. */
  scale?: GeneratorSourceColor["scale"];
}
/** Versioned recovery metadata; exact sampled colors are residuals, not invented generator parameters. */
export interface RecoveredColors {
  version: 1;
  initialProfile: ScaleProfile;
  roles: Array<{name:string;sourceRef:string}>;
  palettes: Array<{name:string;seed:string;profile:ScaleProfile;stops:number[];values:Record<string,string>;meanError:number;confidence:'exact'|'fitted';role:string;roleConfidence:'alias'|'unknown'}>;
  unresolved: string[];
}
// Worker requests deserialize a fresh config on every edit. Reuse only
// identical engine inputs and never expose the cached tokens for mutation.
let lastPalette: {key:string; colors:ColorToken[]} | undefined;
export function generateColors(config:ThemeBuilderConfig['colors']):ColorToken[] {
  const { roles, light, dark, ...inputs } = config;
  const key = JSON.stringify(config.supplementalTones?.length ? config : inputs);
  if (lastPalette?.key !== key) lastPalette = {key, colors:generatePalette(config)};
  return lastPalette.colors.map(token=>({...token}));
}

function generatePalette(config:ThemeBuilderConfig['colors']):ColorToken[] {
  const generated: ColorToken[] = engineGenerateColors(config);
  const steps = resolveColorSteps(config);
  for (const reference of config.supplementalTones ?? []) {
    const split = reference.lastIndexOf('/');
    const role = reference.slice(0, split);
    const step = Number(reference.slice(split + 1));
    if (steps.includes(step)) continue;
    const names = [config.roles?.[role], config.light?.roles?.[role], config.dark?.roles?.[role]];
    const sources = config.sources.filter(item => cleanRolePath(item.role) === role || names.includes(colorPrimitiveName(item.name)));
    for (const extra of engineGenerateColors({...config, sources, steps: [step]})) {
      if (extra.step === step && !generated.some(color => color.name === extra.name)) generated.push({...extra, supplemental: true});
    }
  }
  if (!config.recovery) return generated;
  const samples = new Map(config.recovery.palettes.map(palette => [colorPrimitiveName(palette.name), palette]));
  const result = generated.filter(token => !samples.has(token.name.slice(0, token.name.lastIndexOf('/'))));
  for (const palette of samples.values()) {
    const source = config.sources.find(item => colorPrimitiveName(item.name) === colorPrimitiveName(palette.name));
    if (!source) continue;
    const changed = source.distribution !== undefined || config.distribution !== undefined || source.hex.toLowerCase() !== palette.seed.toLowerCase() || (source.algorithm ?? config.profile) !== config.recovery.initialProfile;
    const extraSteps = generated.filter(color => color.supplemental && color.name.startsWith(colorPrimitiveName(source.name) + '/')).map(color => color.step);
    for (const step of [...steps, ...extraSteps]) {
      const sample = palette.values[String(step)];
      const extreme = step === 0 || step === 1000;
      const hex = !extreme && !changed && sample && /^#[\da-f]{6}$/i.test(sample) ? sample : generatedColorAtStep({...source,distribution:source.distribution ?? config.distribution}, source.algorithm ?? config.profile, step);
      result.push({id:`${palette.name}/${step}`,name:`${palette.name}/${step}`,step,hex,...(extraSteps.includes(step) && {supplemental:true})});
    }
  }
  return result;
}

type ColorSettings = ThemeBuilderConfig['colors'];

/** Keep source and recovered bindings intact when an explicit family assignment is reset. */
export function generateColorRoles(config: ColorSettings, colors = generateColors(config), mode?: ThemeMode): ColorRoleToken[] {
  const original = sourceColorRoles(config, colors);
  if (config.roles === undefined && config.light === undefined && config.dark === undefined) return original;
  const palettes = new Set(config.sources.map(source => colorPrimitiveName(source.name)));
  const families = new Set(original.map(role => role.name.slice(0, role.name.lastIndexOf('/'))));
  const exists = (name: string) => palettes.has(name);
  validateRoleBindings(config.roles, 'colors.roles', exists, name => families.has(name) || /^[a-z0-9][\w-]*(?:\/[a-z0-9][\w-]*)*$/i.test(name));
  for (const role of Object.keys(config.roles ?? {})) families.add(role);
  for (const key of ['light', 'dark'] as const) {
    const appearance = config[key];
    if (appearance === undefined) continue;
    if (!appearance || typeof appearance !== 'object' || Array.isArray(appearance))
      throw Error('colors.' + key + ': expected object');
    validateRoleBindings(appearance.roles, 'colors.' + key + '.roles', exists, name => families.has(name));
  }
  const bindings = resolveAppearanceValues(undefined, config.roles, mode && config[mode]?.roles);
  const byName = new Map(colors.map(color => [color.name, color]));
  const result = new Map(original.map(role => [role.name, role]));
  const steps = resolveColorSteps(config);
  for (const [role, palette] of Object.entries(bindings)) {
    // A recovered family can be sparse. Rebinding must not add identities in just one mode.
    const existing = original.filter(token => token.name === role + '/' + token.step);
    const tones = existing.length ? existing.map(token => token.step) : steps;
    for (const step of tones) {
      const name = role + '/' + step;
      const source = byName.get(palette + '/' + step);
      if (!source) throw Error('Missing palette tone for ' + name + ': ' + palette);
      const token = result.get(name) ?? { id: name, name, step };
      result.set(name, { ...token, sourceRef: source.name, hex: source.hex });
    }
  }
  return [...result.values()];
}

export function sourceColorRoles(config: ColorSettings, colors = generateColors(config)): ColorRoleToken[] {
  const sources = config.sources.filter(source => !isUnassignedColorRole(source.role));
  function withSupplementalTones(roles:ColorRoleToken[]) {
    const extra = colors.filter(color => color.supplemental);
    if (!extra.length) return roles;
    const direct = engineGenerateColorRoles({...config, sources, steps: extra.map(color => color.step)}, extra);
    return [...roles, ...direct.filter(role => config.supplementalTones?.includes(role.name) && !roles.some(row => row.name === role.name)).map(role => ({...role, supplemental: true}))];
  }
  if (!config.recovery) return withSupplementalTones(engineGenerateColorRoles({...config,sources},colors));
  // Explicit imported role bindings retain their identity and source tone.
  const namedFamilies = new Set(sources.flatMap(source => [source.name,colorPrimitiveName(source.name)]));
  const unassignedFamilies = new Set(config.sources.filter(source => isUnassignedColorRole(source.role)).flatMap(source => [source.name,colorPrimitiveName(source.name)]).filter(name => !namedFamilies.has(name)));
  const byName = new Map(colors.map(color => [color.name,color]));
  const result = new Map<string,ColorRoleToken>();
  const steps = resolveColorSteps(config);
  const families = new Map<string,Set<string>>();
  for (const role of config.recovery.roles) {
    const family = role.sourceRef.slice(0,role.sourceRef.lastIndexOf('/'));
    if (unassignedFamilies.has(family)) continue;
    const prefix = role.name.slice(0,role.name.lastIndexOf('/'));
    const bindings = families.get(prefix) ?? new Set<string>();
    bindings.add(family);
    families.set(prefix,bindings);
    const step = Number(role.name.slice(role.name.lastIndexOf('/')+1));
    const source = byName.get(role.sourceRef);
    if (source && (steps.includes(step) || config.supplementalTones?.includes(role.name))) result.set(role.name,{...source,id:role.name,name:role.name,step,sourceRef:source.name});
  }
  for (const source of sources) {
    const role = cleanRolePath(source.role);
    if (!role || [...families.keys()].some(name => cleanRolePath(name) === role)) continue;
    const family = config.recovery.palettes.find(palette => colorPrimitiveName(palette.name) === colorPrimitiveName(source.name))?.name ?? colorPrimitiveName(source.name);
    families.set(role,new Set([family]));
  }
  // Extend unambiguous palette bindings over the common scale, preserving explicitly
  // authored cross-family or cross-tone aliases.
  for (const [role, bindings] of families) {
    if (bindings.size !== 1) continue;
    const family = [...bindings][0]!;
    for (const step of steps) {
      const name = `${role}/${step}`;
      const source = byName.get(`${family}/${step}`);
      if (source && !result.has(name)) result.set(name,{...source,id:name,name,sourceRef:source.name});
    }
  }
  return withSupplementalTones([...result.values()]);
}
export interface ColorToken {
  supplemental?: boolean;
  id: string;
  name: string;
  step: number;
  hex: string;
}
export interface ColorRoleToken extends ColorToken {
  sourceRef: string;
}
export interface FoundationToken {
  name: string;
  value: number;
  kind: string;
}
export interface TypographyRow {
  id: string;
  role: string;
  size: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight: number;
  weightAlias: string;
  letterSpacing: number;
  textTransform: "none";
  textDecoration: "none";
}
export interface TypographyCalibration {
  fontFamily?: string;
  fontSize?: number;
  lineHeight?: number;
  letterSpacing?: number;
  fontWeight?: number;
}
export interface TypographyPreset {
  id: TypographyPresetId;
  name: string;
  defaults: Pick<
    ThemeBuilderConfig["typography"],
    | "model"
    | "sansFont"
    | "displayFont"
    | "headingFont"
    | "monoFont"
    | "baseSize"
    | "scale"
    | "lineHeightMode"
    | "enabledRoles"
    | "weights"
  >;
  calibration?: Record<string, TypographyCalibration>;
}
export interface SystemPreset {
  id: SystemPresetId;
  name: string;
  description?: string;
  platform?: Partial<ThemeBuilderConfig["platform"]>;
  foundations?: Partial<ThemeBuilderConfig["foundations"]>;
  typography?: Partial<ThemeBuilderConfig["typography"]>;
  colors?: ThemeBuilderConfig["colors"];
  themes?: Partial<ThemeBuilderConfig["themes"]>;
  components?: ThemeBuilderConfig["components"];
  opacity?: SemanticOpacityToken[];
  axes?: ThemeAxes;
  relationships?: ArchetypeRelationships;
  composition?: ThemeBuilderConfig["composition"];
}
export type ValueOrigin = "auto" | "user" | "preset" | "inherited";
export interface SemanticAlias {
  lightOrigin?: ValueOrigin;
  darkOrigin?: ValueOrigin;
  semantic?: SemanticIdentity;
  lightOpacityRef?: string;
  darkOpacityRef?: string;
  id: string;
  label: string;
  light: string;
  dark: string;
  required?: boolean;
  exportId?: string;
  extension?: "code" | "custom" | "material";
}
export interface ResolvedAlias extends SemanticAlias {
  canonicalIdentity?: string;
  semanticAxes?: ReturnType<typeof semanticAxes>;
  backgroundSource?:import('@alma-tokens/tokens/backgrounds').BackgroundSource;
  borderDerivation?:import('./borderPattern').BorderDerivation;
  prominenceDerivation?:SurfaceDerivation;
  lightA11yAdjusted?: boolean;
  darkA11yAdjusted?: boolean;
  lightColorValue?: ThemeColorValue;
  darkColorValue?: ThemeColorValue;
  lightOpacityRef?: string;
  darkOpacityRef?: string;
  lightHex?: string;
  darkHex?: string;
  lightAlphaRef?: string;
  darkAlphaRef?: string;
  lightAlpha?: number;
  darkAlpha?: number;
  lightMaterialized?: string;
  darkMaterialized?: string;
}
/** Temporary legacy alpha materialization for compatibility validation. Never a canonical token owner. */
export interface AlphaColorToken {
  id: string;
  name: string;
  colorRef: string;
  opacityRef: string;
  rawOpacityRef?: string;
  /** @deprecated compatibility alias */ alphaRef?: string;
}
export interface ValidationIssue {
  id: string;
  severity: "error" | "warning";
  path: string;
  message: string;
}
export interface ThemeContractToken {
  semantic?: SemanticIdentity;
  id: string;
  type: "number" | "string";
  value: number | string;
  reference?: string;
}
export interface PlatformConstraintToken {
  id: "platform/interaction/minTargetSize";
  type: "number";
  value: number;
}
export interface BrandThemeToken {
  id: string;
  path: string;
  type: "color";
  light: { ref: string; opacityRef?: string };
  dark: { ref: string; opacityRef?: string };
}
export interface BrandThemeNamespace {
  id: string;
  name: string;
  slug: string;
  tokens: BrandThemeToken[];
}

export interface AlmaCodeRoleDefinition {
  id: string;
  label: string;
  light: string;
  dark: string;
  contrastAgainst?: "code/surface/background";
}
export type ThemeApplicabilityChannel = typeof colorChannels[number];
export interface ExtendedSemanticRole {
  id: string;
  label: string;
  path: string;
  channels: import('./namedChannels').ChannelKey[];
  channelIds?:Record<string,string>;
  channelEffects?:Record<string,EffectBindings>;
  effect?: EffectBindings;
  interactive: boolean;
  statePattern: "alma-default";
  values: Partial<
    Record<import('./namedChannels').ChannelKey, { light: string; dark: string; lightOpacityRef?: string; darkOpacityRef?: string }>
  >;
}
export interface ExtensionGroup {
  id: string;
  label: string;
  tokens: string[];
}
export interface ExtensionSection {
  id: string;
  label: string;
  groups: ExtensionGroup[];
}
export interface ThemeExtensions {
  archetypes?:import('./archetypeExtensions').ArchetypeExtensions;
  /** Editor organization only. Membership never changes a token's exported identity. */
  organization?: { version: 1; sections: ExtensionSection[] };
  roles: ExtendedSemanticRole[];
}
export interface ThemeModules {
  version: 1;
  code: {
    enabled: boolean;
    removed?: string[];
    overrides?: Record<string, Partial<Record<ThemeMode, string>>>;
  };
}
export type GeometrySize = "sm" | "md" | "lg";
export type ControlSize = (typeof CONTROL_SIZES)[number];
/** Semantic gap magnitude for Layout Composition; not an archetype/component size. */
export type CompositionGapSize = "sm" | "md" | "lg";
export type GeometryReference =
  `${"spacing" | "sizing" | "radius" | "strokeWidth"}/${string}`;
export type SurfaceGeometryRecipe = Record<
  GeometrySize,
  { padding: GeometryReference; radius: GeometryReference }
>;
export interface ThemeDimensionConfig {
  view: {
    shell: { padding: GeometryReference; radius: GeometryReference };
    primary: { radius: GeometryReference };
    secondary: { padding: GeometryReference; radius: GeometryReference };
  };
  sidebar: {
    mode: {
      default: { paddingInline: GeometryReference; radius: GeometryReference };
    };
  };
  stack: Record<CompositionGapSize, { gap: GeometryReference }>;
  inline: Record<CompositionGapSize, { gap: GeometryReference }>;
  separator: Record<"thin" | "default", { borderWidth: GeometryReference }>;
  accessibility: {
    focusRing: { borderWidth: GeometryReference; offset: GeometryReference };
  };
  panel: Record<
    GeometrySize,
    {
      paddingInlineStart: GeometryReference;
      paddingInlineEnd: GeometryReference;
      paddingBlock: GeometryReference;
      radius: GeometryReference;
    }
  >;
  card: SurfaceGeometryRecipe;
  modal: SurfaceGeometryRecipe;
  message: {
    paddingInline: GeometryReference;
    paddingBlock: GeometryReference;
    gap: GeometryReference;
    radius: GeometryReference;
  };
  inlineLabel: {
    paddingInline: GeometryReference;
    paddingBlock: GeometryReference;
    gap: GeometryReference;
    radius: GeometryReference;
  };
  popover: Record<
    GeometrySize,
    {
      paddingInline: GeometryReference;
      paddingBlock: GeometryReference;
      radius: GeometryReference;
    }
  >;
  tooltip: {
    paddingInline: GeometryReference;
    paddingBlock: GeometryReference;
    radius: GeometryReference;
  };
  sheet?: { padding: GeometryReference; radius: GeometryReference };
  item: Record<
    GeometrySize,
    {
      height: GeometryReference;
      /** Private profile calibration retained in generator snapshots; not an Item Core token. */
      minHeight?: GeometryReference;
      /** Private profile calibration retained in generator snapshots; not an Item Core token. */
      paddingBlock?: GeometryReference;
      paddingInline: GeometryReference;
      gap: GeometryReference;
      radius: GeometryReference;
    }
  >;
  field: Record<GeometrySize, { gap: GeometryReference }>;
  track: Record<GeometrySize, { thickness: GeometryReference }>;
  icon: Record<GeometrySize, { size: GeometryReference }>;
  indicator: Record<
    GeometrySize,
    {
      size: GeometryReference;
      innerSize: GeometryReference;
      radius: GeometryReference;
    }
  >;
  thumb: Record<
    GeometrySize,
    {
      crossAxisSize: GeometryReference;
      minMainAxisSize: GeometryReference;
      radius: GeometryReference;
    }
  >;
  thumbnail: Record<
    GeometrySize,
    { size: GeometryReference; radius: GeometryReference }
  >;
  scrollbar: { thickness: GeometryReference; gutterPadding: GeometryReference };
  control: Record<
    ControlSize,
    {
      height: GeometryReference;
      minHeight: GeometryReference;
      minWidth: GeometryReference;
      borderWidth?: GeometryReference;
      paddingInline: GeometryReference;
      paddingBlock: GeometryReference;
      gap: GeometryReference;
      radius: GeometryReference;
    }
  >;
}

export const ALMA_DEFAULT_ROOT = "theme/default";
export const ALMA_DEFAULT_COLOR_ROOT = `${ALMA_DEFAULT_ROOT}/archetypes`;
export const ALMA_SURFACE_MODEL_ROOT = `${ALMA_DEFAULT_ROOT}/models/surface`;
export const ALMA_MODULES_ROOT = "theme/modules";
export const ALMA_EXTENDED_ROOT = "themes/extends";
export const ALMA_EXTENDED_SURFACE_ROOT = `${ALMA_EXTENDED_ROOT}/surface`;
const interactiveRoots = [
  ALMA_SURFACE_MODEL_ROOT,
  ALMA_EXTENDED_SURFACE_ROOT,
] as const;
export const ALMA_COLOR_TREATMENTS = COLOR_TREATMENTS;
export const ALMA_TREATMENT_ROLES = SURFACE_INTENTS;
export const ALMA_INTERACTION_STATES = TOKEN_INTERACTION_STATES;
export type InteractionState = (typeof ALMA_INTERACTION_STATES)[number];
const isInteractiveAliasId = (id: string) =>
  interactiveRoots.some((root) => id.startsWith(`${root}/`));
const interactiveParts = (id: string) => {
  id = relationshipModelPath(id);
  const root = interactiveRoots.find((candidate) =>
    id.startsWith(`${candidate}/`),
  );
  return root
    ? { root, parts: id.slice(root.length + 1).replace(/\/(solid|subtle|transparent|outline)\/(high|medium|low)(?=\/|$)/,"/$1").split("/") }
    : undefined;
};

export interface ThemeBuilderConfig {
  assets?: Record<string, import("@alma-tokens/tokens/backgrounds").ImageAsset>;
  /** Opaque document variables, including custom namespaces and original alias identities. */
  documentVariables?: import("../documentVariables").DocumentVariables;
  schemaVersion:
    | 4
    | 5
    | 6
    | 7
    | 8
    | 9
    | 10
    | 11
    | 12
    | 13
    | 14
    | 15
    | 16
    | 17
    | 18
    | 19
    | 20
    | 21
    | 22
    | 23
    | 24
    | 25
    | 26
    | 27
    | 28
    | 29
    | 30
    | 31
    | 32
    | 33
    | 34
    | 35
    | 36
    | 37
    | 38
    | 39
    | 40
    | 41
    | 42
    | 43
    | 44
    | 45
    | 46
    | 47
    | 48
    | 49
    | 50;
  composition?: import("./composition").CompositionConfig;
  /** The retired Material preset ID is accepted for legacy documents. */
  systemPresetId?: SystemPresetId | "custom" | "material";
  settings?: {
    interaction?: Interaction;
    persistLocalConfig: boolean;
    syncStyles: boolean;
    includeSemanticAxis?: boolean;
  };
  platform: {
    context?: import('@alma-tokens/core-tokens/product').PlatformContext;
    target: PlatformId;
    adapter: FrameworkId;
    starter: string;
    previewMode: ThemeMode;
    interaction: { minTargetSize: number };
    carrier?: CarrierId;
    deviceType?: HmiDeviceType;
    viewingDistance?: ViewingDistance;
    customViewingDistanceCm?: number;
    widthClass?: "compact" | "medium" | "expanded" | "large" | "extra-large";
    heightClass?: "compact" | "medium" | "expanded";
    contrast?: "standard" | "increased";
    dynamicType?: string;
    controlsBorderContrast?: number;
    cardContrast?: number;
    cardBorderContrast?: number;
    layoutBorderContrast?: number;
    /** @deprecated migrated to the three contrast relationships */ useBorderStyles?: boolean;
  };
  foundations: {
    profile?: FoundationProfileId;
    density: Density;
    spacingBase: number;
    sizingBase: number;
    radiusBase: number;
    strokeBase: number;
    elevation: "soft" | "medium" | "strong";
    alphaSteps: number[];
    values?: Record<string, number>;
    alphaPreset?: "minimal" | "state" | "surface" | "full" | "custom";
  };
  typography: {
    semanticScale?: 1;
    readingProfile?: 'touch'|'hmi'|'desktop';
    presetId?: TypographyPresetId;
    model?: TypographyModelId;
    sansFont: string;
    displayFont: string;
    monoFont: string;
    font?: string;
    headingFont?: string;
    baseSize: number;
    scale: number;
    lineHeightMode: "normal" | "grid-4" | "grid-8" | "optical";
    enabledRoles: string[];
    weights: Record<string, number>;
    calibration?: Record<string, TypographyCalibration>;
  };
  colors: {
    distribution?: GeneratorSourceColor["distribution"];
    profile: ScaleProfile;
    steps: number[];
    /** Extra role tones for direct bindings, outside the interactive state scale. */
    supplementalTones?: string[];
    recovery?: RecoveredColors;
    /** @deprecated v30 migration input */ step?: 50 | 100;
    sources: SourceColor[];
    /** Optional family bindings over the original source roles and recovered aliases. */
    roles?: Record<string, string>;
    light?: { roles?: Record<string, string> };
    dark?: { roles?: Record<string, string> };
  };
  products: ProductNamespace[];
  components: {
    recipeOverrides?: import('./recipeStyles').RecipeOverrides;
    /** Versioned optional concrete Card contract; separate from Core surface archetypes. */
    card?: import('./cardGeometry').CardGeometryConfig;
    dimensions: ThemeDimensionConfig;
    enabled: string[];
    overrides: ComponentToken[];
    materialization?: Record<
      string,
      import("./tokenArchitecture").ConcreteMaterialization
    >;
  };
  opacity: SemanticOpacityToken[];
  axes?: ThemeAxes;
  migrationIssues?: ValidationIssue[];
  compatibility?: {
    layoutGeometry?: ThemeDimensionConfig;
    retiredGeometry?: ComponentToken[];
    sidebarGeometry?: Record<string, unknown>;
    sidebarAppearance?: Record<string, SemanticAlias[]>;
    controlSurfaceTransitions?: Array<{baseline:'low'|'high';records:Record<string,unknown>}>;
    surfaceProminenceV2?: {version:1;entries:Record<string,unknown>};
    surfaceToneModelV3?: {version:1;previousModel?:unknown;previousBaseAliases:SemanticAlias[]};
  };
  relationships?: ArchetypeRelationships;
  themes: {
    revision?: import('./intentPolicy').ThemeRevision;
    surfaceMaterials?: import("@alma-tokens/tokens/materials").MaterialConfig;
    gradients?: Record<string, import("@alma-tokens/tokens/backgrounds").GradientSurface>;
    contrast?: ContrastConfig;
    aliases: SemanticAlias[];
    componentOverrides?: SemanticAlias[];
    default?: {
      geometry?: import('./themeGeometry').ThemeGeometry;
      surfaceEffects?: Record<string, EffectBindings>;
      elevationEffects?: Record<string, EffectBindings>;
      meta?: { gradient?: Record<string,import('@alma-tokens/tokens/backgrounds').ThemeGradient>; effects?: Record<string, MetaEffect>; color?: Record<string, Omit<MetaColor,'name'>> };
      bindings?: SemanticAlias[];
      scopes?: import('./themeScopes').ThemeScopes;
    };
    /** Input from projects saved before Key Colors. */
    metaColors?: MetaColor[];
    surfaceBases?: InteractiveBaseColors;
    surfaceModel?: SurfaceModelConfig;
    modules: ThemeModules;
    extended: ThemeExtensions;
    states: InteractionState[];
    statePattern: {
      strategy?: StateColorStrategy;
      hover: number;
      focused: number;
      pressed: number;
      disabledOpacity: number;
      /** Independent palette offsets from Default, shared by all Surface variants. */
      toneOffsets?: Partial<SurfaceStateToneOffsets>;
      /** Overrides of the shared state pattern for individual color channels. */
      channelToneOffsets?: SurfaceChannelToneOffsets;
      /** Independent Surface state generation for each treatment. Unset entries inherit the previous shared pattern. */
      treatmentPatterns?: Partial<Record<ColorTreatment, SurfaceTreatmentStatePattern>>;
    };
    stateOverrides?: Record<string, { light: string; dark: string; lightOrigin?: ValueOrigin; darkOrigin?: ValueOrigin; lightOpacityRef?: string; darkOpacityRef?: string }>;
    stateApplications?: Record<string, StateApplicationMode>;
    strictContrast?: StrictContrastMode;
    strictContrastTarget?: StrictContrastTarget;
    /** Legacy configuration input; migrated to strictContrast. */
    enforceWcagAA?: boolean;
    transparency: {
      preset: TransparencyPreset;
      categoryRules: Record<
        string,
        { light?: AlphaSelection; dark?: AlphaSelection }
      >;
      overrides: Record<
        string,
        { light?: AlphaSelection; dark?: AlphaSelection }
      >;
    };
  };
  assetFiles?: import('./assetPacks').AssetFiles;
  modules?: import('./moduleRegistry').ModuleSettings;
}

export function canonicalScaleReference(reference: string, availableSteps?: readonly number[]): string {
  const match = reference.match(/^([^/]+)\/(\d+)$/);
  if (!match) return reference;
  const steps = availableSteps ?? (match[1] === "neutral" ? EXTENDED_COLOR_STEPS : STANDARD_COLOR_STEPS);
  return `${match[1]}/${moveScaleStep(Number(match[2]), 0, steps)}`;
}

/** Minimum semantic surface inventory required by the Web theme contract. */
export function cardAppearanceSeeds(tone:string,intent=tone,revision?:ThemeBuilderConfig['themes']['revision']):SemanticAlias[]{
  const treatments=revision?['subtle','solid','outline','transparent']:['subtle','solid']
  return treatments.flatMap((treatment) => {
      const solid = treatment === "solid",
        foreground = tone === "neutral" ? "neutral" : tone;
      return [
        {
          id: `card/intent/${intent}/treatment/${treatment}/background`,
          label: `Card / ${tone} / ${treatment} / Background`,
          ...((treatment==='outline'||treatment==='transparent')&&{lightOpacityRef:'opacity/0',darkOpacityRef:'opacity/0'}),
          light: solid ? `${tone}/550` : `${tone}/100`,
          dark: solid ? `${tone}/550` : `${tone}/900`,
          required: true,
        },
        {
          id: `card/intent/${intent}/treatment/${treatment}/foreground`,
          label: `Card / ${tone} / ${treatment} / Foreground`,
          light: solid ? `${foreground}/50` : `${foreground}/900`,
          dark: solid ? `${foreground}/50` : `${foreground}/100`,
          required: true,
        },
        {
          id: `card/intent/${intent}/treatment/${treatment}/border`,
          label: `Card / ${tone} / ${treatment} / Border`,
          light: treatment==='outline'?interactiveForegroundSeed(tone,treatment,"light"):solid ? `${tone}/550` : `${tone}/150`,
          dark: treatment==='outline'?interactiveForegroundSeed(tone,treatment,"dark"):solid ? `${tone}/550` : `${tone}/850`,
          required: true,
        },
      ];
    });
}
export const minimumWebThemeAliases: SemanticAlias[] = [
  {
    id: "view/primary/background",
    label: "View / Primary / Background",
    light: "neutral/25",
    dark: "theme/default/archetypes/canvas/background",
    required: true,
  },
  {
    id: "view/secondary/background",
    label: "View / Secondary / Background",
    light: "neutral/25",
    dark: "theme/default/archetypes/sidebar/mode/default/background",
    required: true,
  },
  {
    id: "track/background",
    label: "Track / Background",
    light: "neutral/200",
    dark: "neutral/800",
    required: true,
  },
  {
    id: "thumb/background",
    label: "Thumb / Background",
    light: "action/500",
    dark: "action/400",
    required: true,
  },
  {
    id: "thumb/border",
    label: "Thumb / Border",
    light: "neutral/100",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "indicator/background",
    label: "Indicator / Background",
    light: "action/500",
    dark: "action/400",
    required: true,
  },
  {
    id: "indicator/foreground",
    label: "Indicator / Foreground",
    light: "neutral/50",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "icon/foreground",
    label: "Icon / Foreground",
    light: "neutral/700",
    dark: "neutral/300",
    required: true,
  },
  {
    id: "thumbnail/background",
    label: "Thumbnail / Background",
    light: "neutral/100",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "canvas/background",
    label: "Canvas / Background",
    light: "neutral/0",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "page/background",
    label: "Page / Background",
    light: "neutral/0",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "sidebar/mode/default/background",
    label: "Sidebar / Background",
    light: "neutral/100",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "sidebar/mode/default/border",
    label: "Sidebar / Border",
    light: "neutral/150",
    dark: "neutral/850",
    required: true,
  },
  {
    id: "panel/background",
    label: "Panel / Background",
    light: "neutral/100",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "panel/border",
    label: "Panel / Border",
    light: "neutral/150",
    dark: "neutral/850",
    required: true,
  },
  ...(["neutral", "accent", "info"] as const).flatMap(tone=>cardAppearanceSeeds(tone)),
  {
    id: "message/intent/neutral/background",
    label: "Message / Neutral / Background",
    light: "neutral/100",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "message/intent/neutral/foreground",
    label: "Message / Neutral / Foreground",
    light: "neutral/900",
    dark: "neutral/100",
    required: true,
  },
  {
    id: "message/intent/neutral/border",
    label: "Message / Neutral / Border",
    light: "neutral/200",
    dark: "neutral/800",
    required: true,
  },
  {
    id: "message/intent/info/background",
    label: "Message / Info / Background",
    light: "info/100",
    dark: "info/900",
    required: true,
  },
  {
    id: "message/intent/info/foreground",
    label: "Message / Info / Foreground",
    light: "info/800",
    dark: "info/200",
    required: true,
  },
  {
    id: "message/intent/info/border",
    label: "Message / Info / Border",
    light: "info/200",
    dark: "info/800",
    required: true,
  },
  {
    id: "message/intent/success/background",
    label: "Message / Success / Background",
    light: "success/100",
    dark: "success/900",
    required: true,
  },
  {
    id: "message/intent/success/foreground",
    label: "Message / Success / Foreground",
    light: "success/800",
    dark: "success/200",
    required: true,
  },
  {
    id: "message/intent/success/border",
    label: "Message / Success / Border",
    light: "success/200",
    dark: "success/800",
    required: true,
  },
  {
    id: "message/intent/warning/background",
    label: "Message / Warning / Background",
    light: "warning/100",
    dark: "warning/900",
    required: true,
  },
  {
    id: "message/intent/warning/foreground",
    label: "Message / Warning / Foreground",
    light: "warning/900",
    dark: "warning/100",
    required: true,
  },
  {
    id: "message/intent/warning/border",
    label: "Message / Warning / Border",
    light: "warning/200",
    dark: "warning/800",
    required: true,
  },
  {
    id: "message/intent/danger/background",
    label: "Message / Danger / Background",
    light: "danger/100",
    dark: "danger/900",
    required: true,
  },
  {
    id: "message/intent/danger/foreground",
    label: "Message / Danger / Foreground",
    light: "danger/800",
    dark: "danger/200",
    required: true,
  },
  {
    id: "message/intent/danger/border",
    label: "Message / Danger / Border",
    light: "danger/200",
    dark: "danger/800",
    required: true,
  },
  {
    id: "popover/polarity/default/background",
    label: "Popover / Default / Background",
    light: "neutral/100",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "popover/polarity/default/border",
    label: "Popover / Default / Border",
    light: "neutral/150",
    dark: "neutral/850",
    required: true,
  },
  {
    id: "popover/polarity/inverse/background",
    label: "Popover / Inverse / Background",
    light: "neutral/900",
    dark: "neutral/100",
    required: true,
  },
  {
    id: "popover/polarity/inverse/border",
    label: "Popover / Inverse / Border",
    light: "neutral/850",
    dark: "neutral/150",
    required: true,
  },
  {
    id: "modal/background",
    label: "Modal / Background",
    light: "neutral/100",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "modal/border",
    label: "Modal / Border",
    light: "neutral/150",
    dark: "neutral/850",
    required: true,
  },
  {
    id: "tooltip/background",
    label: "Tooltip / Background",
    light: "neutral/950",
    dark: "neutral/50",
    required: true,
  },
  {
    id: "tooltip/foreground",
    label: "Tooltip / Foreground",
    light: "neutral/50",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "tooltip/border",
    label: "Tooltip / Border",
    light: "neutral/900",
    dark: "neutral/100",
    required: true,
  },
  {
    id: "overlay/background",
    label: "Overlay / Background",
    light: "neutral/900",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "elevation/low/background",
    label: "Elevation / Low / Background",
    light: "neutral/800",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "elevation/medium/background",
    label: "Elevation / Medium / Background",
    light: "neutral/900",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "elevation/high/background",
    label: "Elevation / High / Background",
    light: "neutral/950",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "highlight/background",
    label: "Highlight / Background",
    light: "accent/150",
    dark: "accent/800",
    required: true,
  },
  {
    id: "highlight/foreground",
    label: "Highlight / Foreground",
    light: "accent/950",
    dark: "accent/100",
    required: true,
  },
  {
    id: "scrollbar/track/background",
    label: "Scrollbar / Track / Background",
    light: "neutral/100",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "scrollbar/thumb/background",
    label: "Scrollbar / Thumb / Background",
    light: "neutral/400",
    dark: "neutral/600",
    required: true,
  },
  {
    id: "scrollbar/thumb/border",
    label: "Scrollbar / Thumb / Border",
    light: "neutral/300",
    dark: "neutral/700",
    required: true,
  },
  {
    id: "caret/foreground",
    label: "Caret / Foreground",
    light: "neutral/950",
    dark: "neutral/50",
    required: true,
  },
  {
    id: "separator/subtle",
    label: "Separator / Subtle",
    light: "neutral/100",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "separator/default",
    label: "Separator / Default",
    light: "neutral/150",
    dark: "neutral/850",
    required: true,
  },
  {
    id: "separator/strong",
    label: "Separator / Strong",
    light: "neutral/200",
    dark: "neutral/800",
    required: true,
  },
];

/** Canonical Alma code semantics. Values always reference generated primitives. */
export const almaCodeRoleSchema: AlmaCodeRoleDefinition[] = [
  [
    "code/surface/background",
    "Code / Surface / Background",
    "neutral/50",
    "neutral/950",
  ],
  [
    "code/surface/foreground",
    "Code / Surface / Foreground",
    "neutral/900",
    "neutral/100",
    "code/surface/background",
  ],
  [
    "code/surface/border",
    "Code / Surface / Border",
    "neutral/250",
    "neutral/750",
  ],
  [
    "code/surface/selection",
    "Code / Surface / Selection",
    "accent/150",
    "accent/800",
  ],
  [
    "code/surface/line-number",
    "Code / Surface / Line Number",
    "neutral/700",
    "neutral/300",
    "code/surface/background",
  ],
  [
    "code/surface/line-number-active",
    "Code / Surface / Line Number Active",
    "accent/700",
    "accent/300",
    "code/surface/background",
  ],
  [
    "code/syntax/keyword",
    "Code / Syntax / Keyword",
    "accent/700",
    "accent/300",
    "code/surface/background",
  ],
  [
    "code/syntax/function",
    "Code / Syntax / Function",
    "accent/700",
    "accent/300",
    "code/surface/background",
  ],
  [
    "code/syntax/property",
    "Code / Syntax / Property",
    "danger/700",
    "danger/300",
    "code/surface/background",
  ],
  [
    "code/syntax/string",
    "Code / Syntax / String",
    "success/700",
    "success/300",
    "code/surface/background",
  ],
  [
    "code/syntax/number",
    "Code / Syntax / Number",
    "warning/800",
    "warning/250",
    "code/surface/background",
  ],
  [
    "code/syntax/boolean",
    "Code / Syntax / Boolean",
    "warning/800",
    "warning/250",
    "code/surface/background",
  ],
  [
    "code/syntax/constant",
    "Code / Syntax / Constant",
    "accent/750",
    "accent/250",
    "code/surface/background",
  ],
  [
    "code/syntax/variable",
    "Code / Syntax / Variable",
    "warning/800",
    "warning/250",
    "code/surface/background",
  ],
  [
    "code/syntax/parameter",
    "Code / Syntax / Parameter",
    "warning/750",
    "warning/250",
    "code/surface/background",
  ],
  [
    "code/syntax/type",
    "Code / Syntax / Type",
    "accent/700",
    "accent/300",
    "code/surface/background",
  ],
  [
    "code/syntax/class",
    "Code / Syntax / Class",
    "warning/800",
    "warning/250",
    "code/surface/background",
  ],
  [
    "code/syntax/namespace",
    "Code / Syntax / Namespace",
    "accent/750",
    "accent/250",
    "code/surface/background",
  ],
  [
    "code/syntax/operator",
    "Code / Syntax / Operator",
    "neutral/700",
    "neutral/300",
    "code/surface/background",
  ],
  [
    "code/syntax/punctuation",
    "Code / Syntax / Punctuation",
    "neutral/700",
    "neutral/300",
    "code/surface/background",
  ],
  [
    "code/syntax/comment",
    "Code / Syntax / Comment",
    "neutral/700",
    "neutral/300",
    "code/surface/background",
  ],
  [
    "code/syntax/tag",
    "Code / Syntax / Tag",
    "danger/700",
    "danger/300",
    "code/surface/background",
  ],
  [
    "code/syntax/attribute",
    "Code / Syntax / Attribute",
    "warning/800",
    "warning/250",
    "code/surface/background",
  ],
  [
    "code/syntax/regex",
    "Code / Syntax / Regex",
    "success/700",
    "success/300",
    "code/surface/background",
  ],
  [
    "code/syntax/decorator",
    "Code / Syntax / Decorator",
    "accent/750",
    "accent/250",
    "code/surface/background",
  ],
  [
    "code/syntax/invalid",
    "Code / Syntax / Invalid",
    "danger/700",
    "danger/300",
    "code/surface/background",
  ],
  [
    "code/syntax/selector",
    "Code / Syntax / Selector",
    "action/700",
    "action/300",
    "code/surface/background",
  ],
  [
    "code/syntax/inserted",
    "Code / Syntax / Inserted",
    "success/700",
    "success/300",
    "code/surface/background",
  ],
  [
    "code/syntax/deleted",
    "Code / Syntax / Deleted",
    "danger/700",
    "danger/300",
    "code/surface/background",
  ],
].map(([id, label, light, dark, contrastAgainst]) => ({
  id,
  label,
  light: canonicalScaleReference(light),
  dark: canonicalScaleReference(dark),
  contrastAgainst: contrastAgainst as "code/surface/background" | undefined,
}));
export function activeCodeRoles(code: ThemeModules["code"]) {
  return code.enabled ? almaCodeRoleSchema.filter(role => !code.removed?.includes(role.id)) : [];
}

export function moduleThemeAliases({code}: ThemeModules, steps?: readonly number[]): SemanticAlias[] {
  return activeCodeRoles(code).map(({id, label, light, dark}) => {
    const override = code.overrides?.[id];
    return {
      id, label, required: false, extension: "code",
      exportId: `${ALMA_MODULES_ROOT}/${id}`,
      light: override?.light ?? canonicalScaleReference(light, steps),
      dark: override?.dark ?? canonicalScaleReference(dark, steps),
      ...(override?.light ? { lightOrigin: "user" as const } : {}),
      ...(override?.dark ? { darkOrigin: "user" as const } : {}),
    };
  });
}

export const shadcnThemeAliases: SemanticAlias[] = [
  {
    id: "background",
    label: "Background",
    light: "neutral/50",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "foreground",
    label: "Foreground",
    light: "neutral/950",
    dark: "neutral/50",
    required: true,
  },
  {
    id: "card",
    label: "Card",
    light: "neutral/50",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "cardForeground",
    label: "Card Foreground",
    light: "neutral/950",
    dark: "neutral/50",
    required: true,
  },
  {
    id: "popover",
    label: "Popover",
    light: "neutral/50",
    dark: "neutral/900",
    required: true,
  },
  {
    id: "popoverForeground",
    label: "Popover Foreground",
    light: "neutral/950",
    dark: "neutral/50",
    required: true,
  },
  {
    id: "primary",
    label: "Primary",
    light: "primary/600",
    dark: "primary/400",
    required: true,
  },
  {
    id: "primaryForeground",
    label: "Primary Foreground",
    light: "neutral/50",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "secondary",
    label: "Secondary",
    light: "neutral/150",
    dark: "neutral/800",
    required: true,
  },
  {
    id: "secondaryForeground",
    label: "Secondary Foreground",
    light: "neutral/900",
    dark: "neutral/100",
    required: true,
  },
  {
    id: "muted",
    label: "Muted",
    light: "neutral/100",
    dark: "neutral/800",
    required: true,
  },
  {
    id: "mutedForeground",
    label: "Muted Foreground",
    light: "neutral/600",
    dark: "neutral/400",
    required: true,
  },
  {
    id: "accent",
    label: "Accent",
    light: "neutral/100",
    dark: "neutral/800",
    required: true,
  },
  {
    id: "accentForeground",
    label: "Accent Foreground",
    light: "neutral/900",
    dark: "neutral/100",
    required: true,
  },
  {
    id: "destructive",
    label: "Destructive",
    light: "danger/600",
    dark: "danger/400",
    required: true,
  },
  {
    id: "destructiveForeground",
    label: "Destructive Foreground",
    light: "neutral/50",
    dark: "neutral/950",
    required: true,
  },
  {
    id: "border",
    label: "Border",
    light: "neutral/200",
    dark: "neutral/700",
    required: true,
  },
  {
    id: "input",
    label: "Input",
    light: "neutral/200",
    dark: "neutral/700",
    required: true,
  },
  {
    id: "ring",
    label: "Ring",
    light: "primary/500",
    dark: "primary/400",
    required: true,
  },
];

const appleThemeAliases: SemanticAlias[] = [
  ["background/primary", "neutral/50", "neutral/950"],
  ["background/secondary", "neutral/100", "neutral/900"],
  ["background/tertiary", "neutral/150", "neutral/850"],
  ["label/primary", "neutral/950", "neutral/50"],
  ["label/secondary", "neutral/650", "neutral/350"],
  ["label/tertiary", "neutral/500", "neutral/500"],
  ["label/quaternary", "neutral/350", "neutral/650"],
  ["fill/primary", "neutral/300", "neutral/700"],
  ["fill/secondary", "neutral/200", "neutral/800"],
  ["fill/tertiary", "neutral/150", "neutral/850"],
  ["fill/quaternary", "neutral/100", "neutral/900"],
  ["separator", "neutral/250", "neutral/700"],
  ["opaque-separator", "neutral/300", "neutral/650"],
  ["link", "primary/600", "primary/400"],
  ["tint", "primary/600", "primary/400"],
  ["system/red", "danger/600", "danger/400"],
  ["system/green", "success/600", "success/400"],
  ["system/orange", "warning/600", "warning/400"],
  ["system/blue", "primary/600", "primary/400"],
  ["extension/success", "success/600", "success/400"],
  ["extension/warning", "warning/600", "warning/400"],
  ["extension/info", "primary/600", "primary/400"],
].map(([id, light, dark]) => ({
  id,
  label: id
    .split("/")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" / "),
  light,
  dark,
  required: true,
}));

export const frameworkOptionsByPlatform: Record<PlatformId, FrameworkId[]> = {
  web: ["alma", "shadcn"],
  desktop: ["alma"],
  android: ["alma"],
  ios: ["apple-hig"],
};
export const frameworkLabels: Record<FrameworkId, string> = {
  alma: "Alma",
  shadcn: "shadcn/ui",
  material3: "Legacy Android",
  "apple-hig": "Apple HIG",
};

export interface GeneratedState {
  foundations: FoundationToken[];
  typography: TypographyRow[];
  colors: ColorToken[];
  colorRoles?: ColorRoleToken[];
  alphaColors?: AlphaColorToken[];
  theme: ResolvedAlias[];
  contract?: ThemeContractToken[];
  platform?: PlatformConstraintToken[];
}

export function resolveThemeColor(
  theme: ResolvedAlias[],
  ids: string | string[],
  mode: ThemeMode,
  fallback = "currentColor",
): string {
  const candidates = Array.isArray(ids) ? ids : [ids],
    alias = theme.find((item) => candidates.includes(item.id)),
    hex = alias?.[`${mode}Hex`],
    alpha = alias?.[`${mode}Alpha`];
  return hex && alpha !== undefined ? rgbaCss(hex, alpha) : (hex ?? fallback);
}
export function exportThemeCss(
  theme: ResolvedAlias[],
  mode: ThemeMode,
  options: boolean | Pick<ThemeBuilderConfig, "settings"> = true,
): string {
  const includeAxis =
    typeof options === "boolean"
      ? options
      : options.settings?.includeSemanticAxis !== false;
  assertSemanticPaths(
    theme.map((alias) =>
      canonicalSemanticPath(
        alias.exportId ?? `theme/default/archetypes/${alias.id}`,
      ),
    ),
    includeAxis,
  );
  const declarations = theme
    .filter((alias) => alias[`${mode}Hex`])
    .map(
      (alias) =>
        `  ${contractCssName(alias.exportId ?? `theme/default/archetypes/${alias.id}`, "color")}: ${alias[mode].startsWith("theme/") ? `var(${contractCssName(alias[mode], "color")})` : resolveThemeColor(theme, alias.id, mode)};`,
    );
  return `:root {\n${declarations.join("\n")}\n}`;
}
export function exportPlatformCss(platform: PlatformConstraintToken[]): string {
  return `:root {\n${platform.map((token) => `  ${cssName(publicName({id:token.id,sourcePath:token.id,family:"platform",category:"platform",owner:"alma",property:token.id.split("/").at(-1)!,semanticRole:token.id.split("/").slice(1,-1),layer:"semantic",provenance:"platform"},{prefix:dsPrefix}))}: ${token.value}px;`).join("\n")}\n}`;
}

export function canonicalThemeAliases(
  aliases: SemanticAlias[],
): SemanticAlias[] {
  aliases = aliases.map((alias) => ({
    ...alias,
    id: relationshipModelPath(alias.id),
  }));
  const legacyForeground = aliases.find(
      (alias) => alias.id === "card/foreground",
    ),
    legacyMap: Record<string, string> = {
      overlay: "overlay/background",
      elevation: "elevation/medium/background",
      "elevation/background": "elevation/medium/background",
      "accessibility/focus-ring": "accessibility/focus-ring/border",
      "accessibility/focusRing/border": "accessibility/focus-ring/border",
      popover: "popover/polarity/default/background",
      "popover/background": "popover/polarity/default/background",
      "popover/border": "popover/polarity/default/border",
      "card/tone-1/background":
        "card/intent/neutral/treatment/subtle/background",
      "card/tone-1/border": "card/intent/neutral/treatment/subtle/border",
      "card/tone-2/background":
        "card/intent/accent/treatment/subtle/background",
      "card/tone-2/border": "card/intent/accent/treatment/subtle/border",
      "card/primary/background":
        "card/intent/accent/treatment/subtle/background",
      "card/primary/foreground":
        "card/intent/accent/treatment/subtle/foreground",
      "card/primary/border": "card/intent/accent/treatment/subtle/border",
    };
  Object.assign(legacyMap, {
    "text/primary": "text/primary/foreground",
    "text/secondary": "text/secondary/foreground",
    "text/tertiary": "text/tertiary/foreground",
    "text/disabled": "text/disabled/foreground",
    "text/inverse": "text/inverse/foreground",
  });
  const treatmentPath = (id: string) => {
    if(id.startsWith(ALMA_SURFACE_MODEL_ROOT+"/")&&/\/prominence\/(low|medium|high)\//.test(canonicalSemanticPath(id)))return canonicalSemanticPath(id);
    const parsed = interactiveParts(id),
      parts = parsed?.parts;
    if (!parts) return id;
    const role =
        parts[0] === "primary"
          ? "accent"
          : parts[0] === "secondary"
            ? "action"
            : parts[0],
      channel = parts.at(-1) === "stroke" ? "border" : parts.at(-1);
    if (parts.length > 3 && parts[2] === "stroke") parts[2] = "border";
    return parts.length === 2
      ? `${ALMA_SURFACE_MODEL_ROOT}/${role}/solid/${channel}`
      : parts.length === 3
        ? `${ALMA_SURFACE_MODEL_ROOT}/${role}/${parts[1]}/${channel}`
        : `${parsed!.root}/${[role, ...parts.slice(1)].join("/")}`;
  };
  const migrateReference = (reference: string) =>
    reference
      .replace(/^primary\//, "accent/")
      .replace(/^secondary\//, "action/")
      .replace(/^tertiary\//, "action/");
  const cardPath = (id: string) =>
    /^card\/(neutral|accent|info)\/(background|foreground|border)$/.test(id)
      ? id.replace(/^(card\/(?:neutral|accent|info))\//, "$1/subtle/")
      : id;
  const migrated = aliases.map((alias) => ({
    ...alias,
    id: treatmentPath(cardPath(legacyMap[alias.id] ?? alias.id)),
    light: migrateReference(alias.light),
    dark: migrateReference(alias.dark),
  }));
  if (legacyForeground)
    for (const variant of ["neutral", "accent"])
      if (
        !migrated.some(
          (alias) => alias.id === `card/${variant}/subtle/foreground`,
        )
      )
        migrated.push({
          ...legacyForeground,
          id: `card/${variant}/subtle/foreground`,
        });
  const schema = [...minimumWebThemeAliases, ...defaultAlmaCoreAliases()],
    byId = new Map(
      migrated.map((alias) => [canonicalSemanticPath(alias.id), alias]),
    );
  const canonicalReference = (reference: string) => {
    const match = reference.match(/^([^/]+)\/(\d+)$/);
    if (
      !match ||
      !(
        [
          "neutral",
          "accent",
          "action",
          "danger",
          "success",
          "warning",
          "info",
        ] as string[]
      ).includes(match[1]!)
    )
      return reference;
    const steps =
        match[1] === "neutral" ? EXTENDED_COLOR_STEPS : STANDARD_COLOR_STEPS,
      current = Number(match[2]);
    return steps.includes(current as never)
      ? reference
      : `${match[1]}/${steps.reduce((best, step) => (Math.abs(step - current) < Math.abs(best - current) ? step : best), steps[0])}`;
  };
  return [
    ...schema.map((definition) => {
      const existing = byId.get(canonicalSemanticPath(definition.id)),
        alias = {
          ...definition,
          ...existing,
          lightOrigin: existing?.lightOrigin ?? (existing ? "user" : "auto"),
          darkOrigin: existing?.darkOrigin ?? (existing ? "user" : "auto"),
          id: canonicalSemanticPath(definition.id),
          label: definition.label,
          required: true,
          exportId: canonicalSemanticPath(
            definition.id.startsWith(`${ALMA_DEFAULT_ROOT}/`)
              ? definition.id
              : `${ALMA_DEFAULT_COLOR_ROOT}/${definition.id}`,
          ),
          semantic: resolveSemanticIdentity(
            definition.id.startsWith(`${ALMA_DEFAULT_ROOT}/`)
              ? definition.id
              : `${ALMA_DEFAULT_COLOR_ROOT}/${definition.id}`,
          ),
        };
      return existing
        ? alias
        : {
            ...alias,
            light: canonicalReference(alias.light),
            dark: canonicalReference(alias.dark),
          };
    }),
    ...migrated.filter((alias) => alias.extension === "material" || (canonicalSemanticPath(alias.id).startsWith("theme/default/models/surface/")&&!schema.some(definition=>canonicalSemanticPath(definition.id)===canonicalSemanticPath(alias.id)))).map(alias=>({...alias,id:canonicalSemanticPath(alias.id),exportId:canonicalSemanticPath(alias.exportId??alias.id),semantic:resolveSemanticIdentity(canonicalSemanticPath(alias.id))})),
  ];
}
export const normalizeExtendedRolePath = cleanRolePath;
export function extendedRoleTokenPath(role: ExtendedSemanticRole, channel: import('./namedChannels').ChannelKey, state?: InteractionState): string {
  const path = cleanRolePath(role.path);
  return role.interactive
    ? `${ALMA_EXTENDED_SURFACE_ROOT}/${path}/solid/${channel}${state ? `/${state}` : ''}`
    : `${ALMA_EXTENDED_ROOT}/${path}/${channel}`;
}
export function extendedThemeAliases(extended: ThemeExtensions): SemanticAlias[] {
  const custom: SemanticAlias[] = [];
  for (const role of extended.roles) {
    const path = cleanRolePath(role.path);
    if (!path || (role.interactive && path.split("/")[0] === "card")) continue;
    for (const channel of role.channels) {
      if (channel === "effect"||channel.startsWith("effect-")) continue;
      const values = role.values[channel] ?? {
          light: "neutral/500",
          dark: "neutral/500",
        },
        id = extendedRoleTokenPath(role, channel);
      custom.push({
        id,
        label: `${role.label} / ${role.interactive ? "solid / " : ""}${channel}`,
        light: values.light,
        dark: values.dark,
        lightOpacityRef: values.lightOpacityRef,
        darkOpacityRef: values.darkOpacityRef,
        required: false,
        extension: "custom",
        exportId: id,
      });
    }
  }
  return serializeTokenGraph(custom, true, false);
}
export function additionalThemeAliases(config: ThemeBuilderConfig): SemanticAlias[] {
  return [
    ...metaColorAliases(config),
    ...moduleThemeAliases(config.themes.modules, resolveColorSteps(config.colors)),
    ...extendedThemeAliases(config.themes.extended),
  ];
}

export function allThemeAliases(config: ThemeBuilderConfig): SemanticAlias[] {
  return [
    ...canonicalThemeAliases(config.themes.aliases),
    ...additionalThemeAliases(config),
    ...brandThemeAliases(config.products ?? []),
  ];
}

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
const borderOffset = (value: number | undefined) =>
  clamp(Math.round(value ?? 0), -3, 3);
function offsetToneReference(
  reference: string,
  offset: number,
  mode: ThemeMode,
  steps: readonly number[],
): string {
  const match = reference.match(/^(.+)\/(\d+)$/);
  if (!match || offset === 0) return reference;
  const current = Number(match[2]),
    direction =
      current < 500 ? 1 : current > 500 ? -1 : mode === "light" ? 1 : -1;
  return `${match[1]}/${moveScaleStep(current, direction * offset, steps)}`;
}
function relativeToneReference(
  reference: string,
  relationship: number,
  steps: readonly number[],
): string {
  const match = reference.match(/^(.+)\/(\d+)$/);
  return match
    ? `${match[1]}/${moveScaleStep(Number(match[2]), -Math.round(relationship), steps)}`
    : reference;
}
/** Alma stores semantic relationships; adapters remain free to rename/materialize them. */
export function applyAlmaBorderRelationships(config: ThemeBuilderConfig): void {
  if (config.platform.adapter !== "alma") return;
  const aliases = config.themes.aliases,
    byId = (id: string) =>
      aliases.find(
        (alias) =>
          canonicalSemanticPath(alias.id) === canonicalSemanticPath(id),
      );
  const derive = (backgroundId: string, borderId: string, offset: number, lightOffset = offset) => {
    const background = byId(backgroundId),
      border = byId(borderId);
    if (!background || !border) return;
    if(!interactiveParts(border.id)||config.themes.surfaceModel?.version!==3||!isExplicitValue(border,"light"))border.light = offsetToneReference(
      background.light,
      lightOffset,
      "light",
      resolveColorSteps(config.colors),
    );
    if(!interactiveParts(border.id)||config.themes.surfaceModel?.version!==3||!isExplicitValue(border,"dark"))border.dark = offsetToneReference(
      background.dark,
      offset,
      "dark",
      resolveColorSteps(config.colors),
    );
  };
  const layout = borderOffset(config.platform.layoutBorderContrast);
  const popoverRelation = config.relationships?.content.popover,
    popoverAnchors = popoverRelation?.surfaceAnchors ?? {
      default: { light: "neutral/50", dark: "neutral/950" },
      inverse: { light: "neutral/900", dark: "neutral/100" },
    },
    panelBackground = byId("panel/background"),
    popoverOffset = Math.max(
      0,
      Math.min(2, popoverRelation?.panelToneOffset ?? 1),
    );
  for (const polarity of ["default", "inverse"] as const) {
    const background = byId(`popover/${polarity}/background`);
    if (background) {
      if (polarity === "default" && panelBackground) {
        background.light = relativeToneReference(
          panelBackground.light,
          popoverOffset,
          resolveColorSteps(config.colors),
        );
        background.dark = relativeToneReference(
          panelBackground.dark,
          -popoverOffset,
          resolveColorSteps(config.colors),
        );
      } else {
        background.light = popoverAnchors[polarity].light;
        background.dark = popoverAnchors[polarity].dark;
      }
    }
    derive(
      `popover/${polarity}/background`,
      `popover/${polarity}/border`,
      layout,
    );
  }
  // Alma Light starts with a flush panel border. Custom layout offsets still apply.
  const flushPanel = byId("panel/border")?.lightOrigin === "preset" &&
    layout === almaDefaultSettings.platform.layoutBorderContrast;
  derive("panel/background", "panel/border", layout, flushPanel ? 0 : layout);
  for (const [background, border] of [
    ["modal/background", "modal/border"],
    ["tooltip/background", "tooltip/border"],
  ])
    derive(background, border, layout);
  const card = borderOffset(config.platform.cardBorderContrast),
    cardRelationship = borderOffset(config.platform.cardContrast ?? -1),
    contentNeutralBase = config.relationships?.content.card
      .contentNeutralBase ?? { light: "neutral/500", dark: "neutral/500" };
  for (const tone of ["neutral", "accent", "info"]) {
    const interactiveBackground =
        tone === "neutral"
          ? undefined
          : byId(`${ALMA_SURFACE_MODEL_ROOT}/${tone}/solid/background`),
      solidBackground = byId(`card/${tone}/solid/background`);
    if (solidBackground) {
      const lightBase =
          tone === "neutral"
            ? contentNeutralBase.light
            : (interactiveBackground?.light ?? `${tone}/500`),
        darkBase =
          tone === "neutral"
            ? contentNeutralBase.dark
            : (interactiveBackground?.dark ?? `${tone}/500`);
      solidBackground.light = relativeToneReference(
        lightBase,
        cardRelationship,
        resolveColorSteps(config.colors),
      );
      solidBackground.dark = relativeToneReference(
        darkBase,
        cardRelationship,
        resolveColorSteps(config.colors),
      );
    }
    // Foregrounds are resolved against the actual surface in the shared contrast engine.
    for (const treatment of ["subtle", "solid"]) {
      derive(
        `card/${tone}/${treatment}/background`,
        `card/${tone}/${treatment}/border`,
        card,
      );
    }
  }
  const controls = borderOffset(config.platform.controlsBorderContrast);
  for (const alias of aliases.filter(
    (item) => interactiveParts(item.id)?.parts.at(-1) === "background",
  ))
    derive(alias.id, alias.id.replace(/\/background$/, "/border"), controls);
  const page = byId("page/background");
  if (page)
    for (const [id, offset] of [
      ["separator/subtle", 1],
      ["separator/default", 2],
      ["separator/strong", 3],
    ] as const) {
      const separator = byId(id);
      if (separator) {
        separator.light = offsetToneReference(
          page.light,
          offset,
          "light",
          resolveColorSteps(config.colors),
        );
        separator.dark = offsetToneReference(
          page.dark,
          offset,
          "dark",
          resolveColorSteps(config.colors),
        );
      }
    }
}
const compositingParents: Record<string, string> = {
  "page/background": "canvas/background",
  "panel/background": "page/background",
  "card/intent/neutral/treatment/subtle/background": "page/background",
  "card/intent/neutral/treatment/solid/background": "page/background",
  "card/intent/accent/treatment/subtle/background": "page/background",
  "card/intent/accent/treatment/solid/background": "page/background",
  "card/intent/info/treatment/subtle/background": "page/background",
  "card/intent/info/treatment/solid/background": "page/background",
  "popover/polarity/default/background":
    "card/intent/neutral/treatment/subtle/background",
  "popover/polarity/inverse/background":
    "card/intent/neutral/treatment/subtle/background",
  "modal/background": "page/background",
  "tooltip/background": "page/background",
  "code/surface/background": "page/background",
};
export function resolveCompositedThemeHex(
  theme: ResolvedAlias[],
  id: string,
  mode: ThemeMode,
  seen = new Set<string>(),
): string | undefined {
  if (seen.has(id)) return;
  seen.add(id);
  const alias = theme.find((item) => item.id === id),
    value = alias?.[`${mode}Hex`];
  if (!value) return;
  const alpha = alias?.[`${mode}Alpha`];
  if (alpha === undefined) return value;
  const parent =
    id === "canvas/background"
      ? mode === "light"
        ? "#FFFFFF"
        : "#000000"
      : resolveCompositedThemeHex(
          theme,
          compositingParents[id] ?? "canvas/background",
          mode,
          seen,
        );
  return parent ? compositeColor(value, alpha, parent) : undefined;
}
export function resolveCompositedForegroundHex(
  theme: ResolvedAlias[],
  id: string,
  mode: ThemeMode,
  background: string,
): string | undefined {
  const alias = theme.find((item) => item.id === id),
    value = alias?.[`${mode}Hex`];
  if (!value) return;
  const alpha = alias?.[`${mode}Alpha`];
  return alpha === undefined ? value : compositeColor(value, alpha, background);
}

export function migrateLegacyColorReference(
  reference: string,
  config: ThemeBuilderConfig["colors"],
): string {
  const match = reference.match(/^(.+)\/(\d+)$/);
  if (!match) return reference;
  const family = match[1]!,
    legacyStep = Number(match[2]),
    source = config.sources.find(
      (item) =>
        cleanRolePath(item.role) === family ||
        cleanRolePath(item.name) === family,
    );
  if (!source || resolveColorSteps(config).includes(legacyStep))
    return reference;
  const old = rgbToOklch(
      rgb(generatedColorAtStep(source, source.algorithm ?? config.profile, legacyStep)),
    ),
    steps = resolveColorSteps(config);
  const nearest = steps.reduce((best, step) => {
    const candidate = rgbToOklch(
        rgb(generatedColorAtStep(source, source.algorithm ?? config.profile, step)),
      ),
      distance = Math.hypot(
        old.l - candidate.l,
        old.c - candidate.c,
        Math.min(
          Math.abs(old.h - candidate.h),
          Math.PI * 2 - Math.abs(old.h - candidate.h),
        ) * 0.1,
      ),
      bestColor = rgbToOklch(
        rgb(generatedColorAtStep(source, source.algorithm ?? config.profile, best)),
      ),
      bestDistance = Math.hypot(
        old.l - bestColor.l,
        old.c - bestColor.c,
        Math.min(
          Math.abs(old.h - bestColor.h),
          Math.PI * 2 - Math.abs(old.h - bestColor.h),
        ) * 0.1,
      );
    return distance < bestDistance ? step : best;
  }, steps[0]!);
  return `${family}/${nearest}`;
}
function alignAliasesToColorScales(
  aliases: SemanticAlias[],
  colors: ThemeBuilderConfig["colors"],
): SemanticAlias[] {
  return aliases.map((alias) => ({
    ...alias,
    light: migrateLegacyColorReference(alias.light, colors),
    dark: migrateLegacyColorReference(alias.dark, colors),
  }));
}

export function defaultThemeDimensions(
  profile: FoundationProfileId = "web",
): ThemeDimensionConfig {
  if (profile === "android-material3") return material3ThemeDimensions();
  const web = profile === "web";
  const { item, control } = controlCalibration(profile);
  const cardPadding = (
    profile === "hmi"
      ? ["spacing/7", "spacing/8", "spacing/9"]
      : web
        ? ["spacing/7", "spacing/8", "spacing/9"]
        : ["spacing/2", "spacing/3", "spacing/4"]
  ) as [GeometryReference, GeometryReference, GeometryReference];
  const panelInline = (
      profile === "hmi"
        ? ["spacing/6", "spacing/7", "spacing/8"]
        : web
          ? ["spacing/6", "spacing/7", "spacing/8"]
          : ["spacing/2", "spacing/3", "spacing/4"]
    ) as [GeometryReference, GeometryReference, GeometryReference],
    panelBlock = (
      profile === "hmi"
        ? ["spacing/6", "spacing/7", "spacing/8"]
        : web
          ? ["spacing/6", "spacing/7", "spacing/8"]
          : ["spacing/3", "spacing/4", "spacing/6"]
    ) as [GeometryReference, GeometryReference, GeometryReference];
  const surface = (
    padding: [GeometryReference, GeometryReference, GeometryReference],
    radius: [GeometryReference, GeometryReference, GeometryReference],
  ): SurfaceGeometryRecipe => ({
    sm: { padding: padding[0], radius: radius[0] },
    md: { padding: padding[1], radius: radius[1] },
    lg: { padding: padding[2], radius: radius[2] },
  });
  const popover = (
    web
      ? {
          sm: {
            paddingInline: "spacing/4",
            paddingBlock: "spacing/4",
            radius: "radius/3",
          },
          md: {
            paddingInline: "spacing/6",
            paddingBlock: "spacing/6",
            radius: "radius/4",
          },
          lg: {
            paddingInline: "spacing/8",
            paddingBlock: "spacing/8",
            radius: "radius/5",
          },
        }
      : {
          sm: {
            paddingInline: "spacing/6",
            paddingBlock: "spacing/5",
            radius: "radius/3",
          },
          md: {
            paddingInline: "spacing/7",
            paddingBlock: "spacing/6",
            radius: "radius/4",
          },
          lg: {
            paddingInline: "spacing/8",
            paddingBlock: "spacing/7",
            radius: "radius/5",
          },
        }
  ) as ThemeDimensionConfig["popover"];
  const dimensions:ThemeDimensionConfig = {
    view: {
      shell: { padding: "spacing/4", radius: "radius/5" },
      primary: { radius: "radius/0" },
      secondary: { padding: "spacing/5", radius: "radius/5" },
    },
    sidebar: {
      mode: {
        default: {
          paddingInline: web ? "spacing/7" : "spacing/5",
          radius: "radius/2",
        },
      },
    },
    stack: web
      ? {
          sm: { gap: "spacing/6" },
          md: { gap: "spacing/7" },
          lg: { gap: "spacing/8" },
        }
      : {
          sm: { gap: "spacing/2" },
          md: { gap: "spacing/3" },
          lg: { gap: "spacing/4" },
        },
    inline: web
      ? {
          sm: { gap: "spacing/4" },
          md: { gap: "spacing/6" },
          lg: { gap: "spacing/7" },
        }
      : {
          sm: { gap: "spacing/1" },
          md: { gap: "spacing/2" },
          lg: { gap: "spacing/3" },
        },
    separator: {
      thin: { borderWidth: "strokeWidth/1" },
      default: { borderWidth: "strokeWidth/2" },
    },
    accessibility: {
      focusRing: { borderWidth: "strokeWidth/2", offset: "spacing/2" },
    },
    panel: {
      sm: {
        paddingInlineStart: panelInline[0],
        paddingInlineEnd: panelInline[0],
        paddingBlock: panelBlock[0],
        radius: "radius/2",
      },
      md: {
        paddingInlineStart: panelInline[1],
        paddingInlineEnd: panelInline[1],
        paddingBlock: panelBlock[1],
        radius: "radius/3",
      },
      lg: {
        paddingInlineStart: panelInline[2],
        paddingInlineEnd: panelInline[2],
        paddingBlock: panelBlock[2],
        radius: "radius/4",
      },
    },
    card: surface(cardPadding, ["radius/3", "radius/4", "radius/5"]),
    modal: surface(
      web
        ? ["spacing/8", "spacing/9", "spacing/9"]
        : ["spacing/3", "spacing/4", "spacing/6"],
      ["radius/3", "radius/4", "radius/5"],
    ),
    message: {
      paddingInline: "spacing/4",
      paddingBlock: "spacing/7",
      gap: "spacing/2",
      radius: "radius/3",
    },
    inlineLabel: {
      paddingInline: "spacing/6",
      paddingBlock: "spacing/2",
      gap: "spacing/4",
      radius: "radius/1",
    },
    popover,
    tooltip: {
      paddingInline: web ? "spacing/7" : "spacing/2",
      paddingBlock: web ? "spacing/5" : "spacing/1",
      radius: "radius/2",
    },
    item,
    field: web
      ? {
          sm: { gap: "spacing/4" },
          md: { gap: "spacing/6" },
          lg: { gap: "spacing/7" },
        }
      : {
          sm: { gap: "spacing/1" },
          md: { gap: "spacing/2" },
          lg: { gap: "spacing/3" },
        },
    track: web
      ? {
          sm: { thickness: "sizing/1" },
          md: { thickness: "sizing/2" },
          lg: { thickness: "sizing/3" },
        }
      : {
          sm: { thickness: "sizing/2" },
          md: { thickness: "sizing/3" },
          lg: { thickness: "sizing/4" },
        },
    icon: web
      ? {
          sm: { size: "sizing/3" },
          md: { size: "sizing/4" },
          lg: { size: "sizing/5" },
        }
      : {
          sm: { size: "sizing/2" },
          md: { size: "sizing/3" },
          lg: { size: "sizing/4" },
        },
    indicator: {
      sm: { size: "sizing/2", innerSize: "sizing/0", radius: "radius/1" },
      md: { size: "sizing/4", innerSize: "sizing/2", radius: "radius/1" },
      lg: { size: "sizing/5", innerSize: "sizing/3", radius: "radius/2" },
    },
    thumb: {
      sm: {
        crossAxisSize: "sizing/3",
        minMainAxisSize: "sizing/3",
        radius: "radius/full",
      },
      md: {
        crossAxisSize: "sizing/4",
        minMainAxisSize: "sizing/4",
        radius: "radius/full",
      },
      lg: {
        crossAxisSize: "sizing/5",
        minMainAxisSize: "sizing/5",
        radius: "radius/full",
      },
    },
    thumbnail: {
      sm: { size: "sizing/5", radius: "radius/2" },
      md: { size: "sizing/6", radius: "radius/3" },
      lg: { size: "sizing/8", radius: "radius/4" },
    },
    scrollbar: { thickness: "sizing/3", gutterPadding: "spacing/1" },
    control,
  };
  return migrateSizingReferences(dimensions,profile);
}

function material3ThemeDimensions(): ThemeDimensionConfig {
  return {
    view: {
      shell: { padding: "spacing/1", radius: "radius/6" },
      primary: { radius: "radius/0" },
      secondary: { padding: "spacing/2", radius: "radius/5" },
    },
    sidebar: {
      mode: { default: { paddingInline: "spacing/4", radius: "radius/0" } },
    },
    stack: {
      sm: { gap: "spacing/1" },
      md: { gap: "spacing/2" },
      lg: { gap: "spacing/4" },
    },
    inline: {
      sm: { gap: "spacing/1" },
      md: { gap: "spacing/2" },
      lg: { gap: "spacing/3" },
    },
    separator: {
      thin: { borderWidth: "strokeWidth/1" },
      default: { borderWidth: "strokeWidth/2" },
    },
    accessibility: {
      focusRing: { borderWidth: "strokeWidth/2", offset: "spacing/1" },
    },
    panel: {
      sm: {
        paddingInlineStart: "spacing/4",
        paddingInlineEnd: "spacing/4",
        paddingBlock: "spacing/2",
        radius: "radius/0",
      },
      md: {
        paddingInlineStart: "spacing/5",
        paddingInlineEnd: "spacing/5",
        paddingBlock: "spacing/3",
        radius: "radius/1",
      },
      lg: {
        paddingInlineStart: "spacing/6",
        paddingInlineEnd: "spacing/6",
        paddingBlock: "spacing/4",
        radius: "radius/2",
      },
    },
    card: {
      sm: { padding: "spacing/4", radius: "radius/3" },
      md: { padding: "spacing/5", radius: "radius/3" },
      lg: { padding: "spacing/6", radius: "radius/4" },
    },
    modal: {
      sm: { padding: "spacing/5", radius: "radius/5" },
      md: { padding: "spacing/6", radius: "radius/6" },
      lg: { padding: "spacing/7", radius: "radius/6" },
    },
    message: {
      paddingInline: "spacing/4",
      paddingBlock: "spacing/3",
      gap: "spacing/2",
      radius: "radius/1",
    },
    inlineLabel: {
      paddingInline: "spacing/2",
      paddingBlock: "spacing/1",
      gap: "spacing/1",
      radius: "radius/full",
    },
    popover: {
      sm: {
        paddingInline: "spacing/3",
        paddingBlock: "spacing/2",
        radius: "radius/1",
      },
      md: {
        paddingInline: "spacing/4",
        paddingBlock: "spacing/2",
        radius: "radius/2",
      },
      lg: {
        paddingInline: "spacing/5",
        paddingBlock: "spacing/3",
        radius: "radius/3",
      },
    },
    tooltip: {
      paddingInline: "spacing/2",
      paddingBlock: "spacing/1",
      radius: "radius/1",
    },
    item: {
      sm: {
        height: "sizing/15",
        paddingInline: "spacing/4",
        gap: "spacing/3",
        radius: "radius/0",
      },
      md: {
        height: "sizing/17",
        paddingInline: "spacing/4",
        gap: "spacing/4",
        radius: "radius/0",
      },
      lg: {
        height: "sizing/19",
        paddingInline: "spacing/4",
        gap: "spacing/4",
        radius: "radius/0",
      },
    },
    field: {
      sm: { gap: "spacing/1" },
      md: { gap: "spacing/2" },
      lg: { gap: "spacing/3" },
    },
    track: {
      sm: { thickness: "sizing/2" },
      md: { thickness: "sizing/3" },
      lg: { thickness: "sizing/4" },
    },
    icon: {
      sm: { size: "sizing/8" },
      md: { size: "sizing/9" },
      lg: { size: "sizing/10" },
    },
    indicator: {
      sm: { size: "sizing/8", innerSize: "sizing/0", radius: "radius/full" },
      md: { size: "sizing/9", innerSize: "sizing/5", radius: "radius/full" },
      lg: { size: "sizing/10", innerSize: "sizing/6", radius: "radius/full" },
    },
    thumb: {
      sm: {
        crossAxisSize: "sizing/10",
        minMainAxisSize: "sizing/10",
        radius: "radius/full",
      },
      md: {
        crossAxisSize: "sizing/11",
        minMainAxisSize: "sizing/11",
        radius: "radius/full",
      },
      lg: {
        crossAxisSize: "sizing/12",
        minMainAxisSize: "sizing/12",
        radius: "radius/full",
      },
    },
    thumbnail: {
      sm: { size: "sizing/11", radius: "radius/full" },
      md: { size: "sizing/13", radius: "radius/full" },
      lg: { size: "sizing/16", radius: "radius/3" },
    },
    scrollbar: { thickness: "sizing/5", gutterPadding: "spacing/0" },
    control: {
      xl:{height:"sizing/16",minHeight:"sizing/16",minWidth:"sizing/wide",paddingInline:"spacing/7",paddingBlock:"spacing/3",gap:"spacing/3",radius:"radius/full"},
      sm: {
        height: "sizing/12",
        minHeight: "sizing/12",
        minWidth: "sizing/wide",
        paddingInline: "spacing/4",
        paddingBlock: "spacing/2",
        gap: "spacing/2",
        radius: "radius/full",
      },
      md: {
        height: "sizing/13",
        minHeight: "sizing/13",
        minWidth: "sizing/wide",
        paddingInline: "spacing/5",
        paddingBlock: "spacing/2",
        gap: "spacing/2",
        radius: "radius/full",
      },
      lg: {
        height: "sizing/15",
        minHeight: "sizing/15",
        minWidth: "sizing/wide",
        paddingInline: "spacing/6",
        paddingBlock: "spacing/2",
        gap: "spacing/3",
        radius: "radius/full",
      },
    },
  };
}

export function minimumStrokeWidth(tokens:readonly FoundationToken[]):GeometryReference {
  const token=tokens.filter(t=>t.kind==='strokeWidth'&&t.value>0).sort((a,b)=>a.value-b.value)[0]
  if(!token)throw Error('Control geometry needs a positive stroke width in the active Foundation')
  return token.name as GeometryReference
}

export function initializeControlGeometry(config:ThemeBuilderConfig):void {
  const width=config.themes?.revision?minimumStrokeWidth(generateFoundations(config.foundations)):undefined
  const fallback = defaultThemeDimensions(config.foundations.profile);
  function initialize(control: ThemeDimensionConfig["control"], defaults: ThemeDimensionConfig["control"]) {
    control.xl ??= structuredClone(defaults.xl);
    for (const size of CONTROL_SIZES) {
      control[size].minWidth ??= defaults[size].minWidth
      if(width)control[size].borderWidth ??= width
    }
  }
  initialize(config.components.dimensions.control, fallback.control);
  if (config.axes) {
    const axes = createThemeAxes(fallback, config.foundations.profile);
    for (const mode of ["default", "compact", "comfortable"] as const)
      initialize(config.axes.density[mode].control, axes.density[mode].control);
  }
}

/** Fixed geometry recipes plus typography configuration. References are canonical Alma paths. */
/** v39 consumer contract: intrinsic geometry and shared View calibration. */
export function generateThemeContract(
  config: ThemeBuilderConfig,
): ThemeContractToken[] {
  return [
    ...intrinsicThemeContract(config),
    ...CARD_SIZES.flatMap(size=>CARD_PROPERTIES.map(property=>({id:`component/default/archetypes/card/size/${size}/${property}`,type:"number" as const,value:0,reference:effectiveCardGeometry(config).density.default[size][property]}))),
    ...viewTokens(config).map((token) => ({
      ...token,
      type: "number" as const,
      value: 0,
    })),
  ];
}
function intrinsicThemeContract(
  config: ThemeBuilderConfig,
): ThemeContractToken[] {
  const dimensions = config.components.dimensions;
  const tokens: ThemeContractToken[] = [
    ...Object.entries(ELEVATION_DEPTH_REFERENCES).map(([level, reference]) => ({
      id: elevationDepthPath(level),
      type: "number" as const,
      value: 0,
      reference,
    })),
    ...CONTROL_SIZES.flatMap((size) =>
      (
        [
          "height",
          "minHeight",
          "minWidth",
          "paddingInline",
          "paddingBlock",
          "gap",
          "radius",
          ...(config.themes.revision?["borderWidth" as const]:[]),
        ] as const
      ).map((property) => ({
        id: `component/default/archetypes/control/size/${size}/${property}`,
        type: "number" as const,
        value: 0,
        reference: dimensions.control[size][property],
      })),
    ),
    ...ICON_SIZES.map((size) => ({
      id: `component/default/archetypes/icon/size/${size}/size`,
      type: "number" as const,
      value: 0,
      reference: dimensions.icon[size].size,
    })),
    ...(["thin", "default"] as const).map((variant) => ({
      id: `component/default/archetypes/separator/${variant}/borderWidth`,
      type: "number" as const,
      value: 0,
      reference: dimensions.separator[variant].borderWidth,
    })),
    {
      id: `component/default/archetypes/accessibility/focusRing/borderWidth`,
      type: "number",
      value: 0,
      reference: dimensions.accessibility.focusRing.borderWidth,
    },
    {
      id: `component/default/archetypes/accessibility/focusRing/offset`,
      type: "number",
      value: 0,
      reference: dimensions.accessibility.focusRing.offset,
    },
    ...(["sm", "md", "lg"] as const).flatMap((size) =>
      (["height", "radius"] as const).map((property) => ({
        id: `component/default/archetypes/item/size/${size}/${property}`,
        type: "number" as const,
        value: 0,
        reference: dimensions.item[size][property],
      })),
    ),
    ...(["sm", "md", "lg"] as const).map((size) => ({
      id: `component/default/archetypes/track/size/${size}/thickness`,
      type: "number" as const,
      value: 0,
      reference: dimensions.track[size].thickness,
    })),
    ...(["sm", "md", "lg"] as const).flatMap((size) =>
      (["size", "innerSize", "radius"] as const).map((property) => ({
        id: `component/default/archetypes/indicator/size/${size}/${property}`,
        type: "number" as const,
        value: 0,
        reference: dimensions.indicator[size][property],
      })),
    ),
    ...(["sm", "md", "lg"] as const).flatMap((size) =>
      (["crossAxisSize", "minMainAxisSize", "radius"] as const).map(
        (property) => ({
          id: `component/default/archetypes/thumb/size/${size}/${property}`,
          type: "number" as const,
          value: 0,
          reference: dimensions.thumb[size][property],
        }),
      ),
    ),
    ...(["sm", "md", "lg"] as const).flatMap((size) =>
      (["size", "radius"] as const).map((property) => ({
        id: `component/default/archetypes/thumbnail/size/${size}/${property}`,
        type: "number" as const,
        value: 0,
        reference: dimensions.thumbnail[size][property],
      })),
    ),
    ...(["thickness"] as const).map((property) => ({
      id: `component/default/archetypes/scrollbar/${property}`,
      type: "number" as const,
      value: 0,
      reference: dimensions.scrollbar[property],
    })),
    {
      id: `typography/config/fontFace/sans`,
      type: "string",
      value: config.typography.sansFont,
    },
    {
      id: `typography/config/fontFace/display`,
      type: "string",
      value: config.typography.displayFont,
    },
    {
      id: `typography/config/fontFace/mono`,
      type: "string",
      value: config.typography.monoFont,
    },
    {
      id: `typography/config/baseSize`,
      type: "number",
      value: config.typography.baseSize,
    },
    {
      id: `typography/config/lineHeightStep`,
      type: "number",
      value:
        config.typography.lineHeightMode === "grid-8"
          ? 8
          : config.typography.lineHeightMode === "grid-4"
            ? 4
            : 1,
    },
  ];
  return tokens.map((token) => ({
    ...token,
    id: canonicalSemanticPath(token.id),
    semantic: resolveSemanticIdentity(token.id),
  }));
}
export function generatePlatformContract(
  config: ThemeBuilderConfig,
): PlatformConstraintToken[] {
  return [
    {
      id: "platform/interaction/minTargetSize",
      type: "number",
      value: config.platform.interaction.minTargetSize,
    },
  ];
}

/** TE boundary remains config -> derived rows. Weight rows retain foundation alias paths. */
export const modernIdeTypography: TypographyPreset = getModernIdeTypographyPreset();
export const typographyPresets: TypographyPreset[] = getTypographyPresets();
export function applyTypographyPreset(
  config: ThemeBuilderConfig,
  presetId: TypographyPresetId,
): void {
  const preset = typographyPresets.find((item) => item.id === presetId);
  if (!preset) return;
  Object.assign(config.typography, structuredClone(preset.defaults), {
    presetId,
    calibration: structuredClone(preset.calibration ?? {}),
  });
  migrateTypography(config)
}
/** Keep palette fallback within its family; prefer the higher step when distances tie. */
function closestPaletteColor(
  reference: string,
  colors: ColorToken[],
): ColorToken | undefined {
  const exact = colors.find((token) => token.name === reference);
  if (exact) return exact;
  const match = reference.match(/^(.+)\/(\d+)$/);
  if (!match) return;
  const family = match[1]!,
    step = Number(match[2]);
  return colors
    .filter((token) => token.name === `${family}/${token.step}`)
    .reduce<ColorToken | undefined>((best, token) => {
      const distance = Math.abs(token.step - step),
        bestDistance = best ? Math.abs(best.step - step) : Infinity;
      return distance < bestDistance ||
        (distance === bestDistance && token.step > (best?.step ?? -Infinity))
        ? token
        : best;
    }, undefined);
}

/** Resolve an alias to the closest available primitive. This keeps themes valid when scale resolution changes. */
export function resolveTheme(
  aliases: SemanticAlias[],
  colors: ColorToken[],
  statePattern?: ThemeBuilderConfig["themes"]["statePattern"],
  stateOverrides: NonNullable<ThemeBuilderConfig["themes"]["stateOverrides"]> = {},
  configuredStates: ThemeBuilderConfig["themes"]["states"] = [
    ...ALMA_INTERACTION_STATES,
  ],
  transparency?: ThemeBuilderConfig["themes"]["transparency"],
  alphaSteps: number[] = [
    0, 4, 8, 12, 16, 24, 32, 40, 48, 64, 72, 80, 88, 92, 96, 100,
  ],
  controlsBorderContrast = 0,
  stateApplications: Record<string, StateApplicationMode> = {},
  opacity: SemanticOpacityToken[] = createSemanticOpacity(
    alphaSteps.includes(38) ? 38 : 40,
  ),
  pairing: ForegroundResolutionOptions & {inverseNames?:string[];revision?:ThemeBuilderConfig["themes"]["revision"];surfaceModel?:SurfaceModelConfig;foundations?:FoundationToken[];baseColors?:InteractiveBaseColors} = {},
): ResolvedAlias[] {
  const surfaceModel=pairing.surfaceModel??defaultSurfaceModel(),lowBased=surfaceModel.version===3;
  const isSurface=(path:string)=>canonicalSemanticPath(path).startsWith(ALMA_SURFACE_MODEL_ROOT+'/');
  const sourceLevel=lowBased?'low':'high';
  const sourceAliases=aliases.filter(alias=>!isSurface(alias.id)||semanticAxes(canonicalSemanticPath(alias.id)).prominence===sourceLevel).map(contentSeed);
  // Project the Light calibration only for the original automatic Surface seed.
  // Keep the shared link in the project so editing Accent immediately takes precedence.
  const focusIndex = sourceAliases.findIndex(alias => alias.id === "accessibility/focus-ring/border");
  const focus = sourceAliases[focusIndex];
  if (focus && (focus.lightOrigin === "auto" || focus.lightOrigin === "preset")) {
    const shared = sourceAliases.find(alias => alias.id === focus.light);
    const defaultSeed = shared?.lightOrigin === "auto" && shared.light === "accent/600" && !shared.lightOpacityRef;
    if ((defaultSeed || focus.light === "accent/500" || focus.light === "accent/550") &&
        colors.some(color => color.name === "accent/550")) {
      sourceAliases[focusIndex] = {...focus, light: "accent/550", lightOrigin: "preset"};
    } else if (focus.light === "accent/550") {
      sourceAliases[focusIndex] = {...focus, lightOrigin: "auto"};
    }
  }
  // Legacy callers may still supply only High calibration aliases. Their public
  // identities remain High; this private projection supplies a Low base input.
  for(const alias of aliases.filter(alias=>isSurface(alias.id)&&semanticAxes(canonicalSemanticPath(alias.id)).prominence!=='medium')){
    const id=canonicalSemanticPath(alias.id).replace(/\/prominence\/(?:high|low)\//,`/prominence/${sourceLevel}/`);
    if(!sourceAliases.some(row=>canonicalSemanticPath(row.id)===id))sourceAliases.push({...alias,id,exportId:id,...lowBased?{lightOrigin:'auto',darkOrigin:'auto'}:{}});
  }
  const engineIdentity=(path:string)=>lowBased&&isSurface(path)?path.replace(/\/prominence\/low(?=\/|$)/,'/prominence/high'):path;
  function projectEntries<T>(entries:Record<string,T>){
    if(!pairing.revision)return entries
    return Object.fromEntries(Object.entries(entries).map(([path,value])=>[
      path===CONTROL_SURFACE_ROOT||path.startsWith(CONTROL_SURFACE_ROOT+'/')
        ?path.replace(CONTROL_SURFACE_ROOT,ALMA_SURFACE_MODEL_ROOT).replace('/intent/neutral-inverse/','/intent/neutralInverse/'):path,value
    ]))
  }
  function baseEntries<T>(entries:Record<string,T>){
    const result:Record<string,T>={}
    for(const [key,value] of Object.entries(projectEntries(entries))){
      const level=semanticAxes(key).prominence
      if(!isSurface(key)||!level||level===sourceLevel)result[engineIdentity(key)]=value
    }
    return result
  }
  // The relationship engine consumes a private projection of typed axes, never public identities.
  const model = <T>(value: T): T => {
    const visit = (input: unknown): unknown =>
      typeof input === "string"
        ? surfaceGenerationPath(input)
        : Array.isArray(input)
          ? input.map(visit)
          : input && typeof input === "object"
            ? Object.fromEntries(
                Object.entries(input).map(([key, nested]) => [
                  surfaceGenerationPath(key),
                  visit(nested),
                ]),
              )
            : input;
    return visit(value) as T;
  };
  // Direct bindings may use intermediate tones without shifting Hover, Pressed or prominence.
  const scaleColors = colors.some(color => color.supplemental) ? colors.filter(color => !color.supplemental) : colors;
  const result = resolveThemeModel(
    model(sourceAliases.map(alias=>({...alias,id:engineIdentity(alias.id),exportId:alias.exportId?engineIdentity(alias.exportId):undefined}))),
    scaleColors,
    statePattern,
    model(baseEntries(stateOverrides)),
    configuredStates,
    model(transparency?{...transparency,overrides:baseEntries(transparency.overrides)}:transparency),
    alphaSteps,
    controlsBorderContrast,
    model(baseEntries(stateApplications)),
    opacity,
    pairing.baseColors?{...pairing.baseColors,branches:baseEntries(pairing.baseColors.branches),offsets:baseEntries(pairing.baseColors.offsets??{})}:undefined,
    colors, pairing.revision,pairing.inverseNames,
  );
  const canonical:ResolvedAlias[] = serializeTokenGraph(result, true).map((alias) => ({
    ...alias,
    id: lowBased&&isSurface(alias.id)?canonicalSemanticPath(alias.id).replace('/prominence/high/','/prominence/low/'):canonicalSemanticPath(alias.id),
    light:canonicalSemanticPath(alias.light),dark:canonicalSemanticPath(alias.dark),
    lightColorValue:alias.lightColorValue?{...alias.lightColorValue,colorRef:canonicalSemanticPath(alias.lightColorValue.colorRef)}:undefined,
    darkColorValue:alias.darkColorValue?{...alias.darkColorValue,colorRef:canonicalSemanticPath(alias.darkColorValue.colorRef)}:undefined,
    exportId: alias.exportId
      ? lowBased&&isSurface(alias.exportId)?canonicalSemanticPath(alias.exportId).replace('/prominence/high/','/prominence/low/'):canonicalSemanticPath(alias.exportId)
      : undefined,
  }));
  if(lowBased)for(const token of canonical)if(isSurface(token.id)){token.canonicalIdentity=token.id;token.semanticAxes=semanticAxes(token.id);token.semantic=resolveSemanticIdentity(token.id);}
  const foundations=pairing.foundations??alphaSteps.map(step=>({name:`opacity/${step}`,value:step/100,kind:"opacity" as const}));
  const base=lowBased?canonical:resolveSemanticForegrounds({theme:canonical,colors,foundations,opacity},pairing);
  const prominenceOpacity=Object.fromEntries(Object.entries(projectEntries(transparency?.overrides??{})).map(([id,modes])=>[canonicalSemanticPath(id),Object.fromEntries((['light','dark']as const).flatMap(mode=>{
    const selection=selectionAlpha(modes[mode],alphaSteps);return selection?[[mode,selection.ref??'opacity/100']]:[];
  }))]));
  const revision=pairing.revision;
  const theme=revision&&!revision.prominence?.enabled?base:deriveSurfaceProminences(base,aliases,scaleColors,projectEntries(stateOverrides),opacity,foundations,pairing.baseColors?{...pairing.baseColors,branches:projectEntries(pairing.baseColors.branches)}:undefined,surfaceModel,prominenceOpacity,statePattern,transparency,pairing.revision);
  const resolved=lowBased?resolveSemanticForegrounds({theme,colors,foundations,opacity},pairing):pairing.strict?resolveSemanticForegrounds({theme,colors,foundations,opacity},{...pairing,automatic:false}):theme;
  if(!revision)return resolved;
  return resolved.map(row=>{
    const id=controlPath(row.id,revision);
    const result={...row,id,exportId:row.exportId && controlPath(row.exportId,revision)};
    if(id!==row.id){
      result.canonicalIdentity=id;
      result.semanticAxes=semanticAxes(id);
      result.semantic=resolveSemanticIdentity(id);
      if(row.prominenceDerivation)result.prominenceDerivation={...row.prominenceDerivation,source:controlPath(row.prominenceDerivation.source,revision)};
    }
    for(const mode of ['light','dark'] as const){
      result[mode]=controlPath(row[mode],revision);
      const value=row[`${mode}ColorValue`];
      if(value)result[`${mode}ColorValue`]={...value,colorRef:controlPath(value.colorRef,revision)};
    }
    return result;
  });
}
const interactiveShiftCaches=new WeakMap<ColorToken[],{signature:string;values:Map<string,ColorToken|undefined>}>();
function resolveThemeModel(
  aliases: SemanticAlias[],
  colors: ColorToken[],
  statePattern?: ThemeBuilderConfig["themes"]["statePattern"],
  stateOverrides: NonNullable<ThemeBuilderConfig["themes"]["stateOverrides"]> = {},
  configuredStates: ThemeBuilderConfig["themes"]["states"] = [
    ...ALMA_INTERACTION_STATES,
  ],
  transparency?: ThemeBuilderConfig["themes"]["transparency"],
  alphaSteps: number[] = [
    0, 4, 8, 12, 16, 24, 32, 40, 48, 64, 72, 80, 88, 92, 96, 100,
  ],
  controlsBorderContrast = 0,
  stateApplications: Record<string, StateApplicationMode> = {},
  opacity: SemanticOpacityToken[] = createSemanticOpacity(
    alphaSteps.includes(38) ? 38 : 40,
  ),
  baseColors?: InteractiveBaseColors,
  bindingColors: ColorToken[] = colors,
  revision?: ThemeBuilderConfig["themes"]["revision"],
  inverseNames?:string[],
): ResolvedAlias[] {
  const paletteKey=colors,signature=JSON.stringify(colors),cached=interactiveShiftCaches.get(paletteKey);
  const shiftCache=cached?.signature===signature?cached.values:new Map<string,ColorToken|undefined>();
  if(cached?.signature!==signature)interactiveShiftCaches.set(paletteKey,{signature,values:shiftCache});
  colors = [...new Map(colors.map((token) => [token.name, token])).values()];
  const resolve = (reference: string) => closestPaletteColor(reference, colors);
  const aliasesById = new Map(
    aliases.flatMap(
      (alias) =>
        [
          [alias.id, alias],
          [alias.exportId ?? alias.id, alias],
        ] as const,
    ),
  );
  const colorFor = (
    reference: string,
    mode: ThemeMode,
    seen = new Set<string>(),
  ): ColorToken | undefined => {
    if (seen.has(reference)) return;
    seen.add(reference);
    const alias =
      aliasesById.get(reference) ??
      aliasesById.get(canonicalSemanticPath(reference));
    return alias ? colorFor(alias[mode], mode, seen) : closestPaletteColor(reference, bindingColors);
  };
  const resolved = aliases.map((a) => {
    const light = colorFor(a.light, "light"),
      dark = colorFor(a.dark, "dark");
    return {
      ...a,
      light: a.lightOrigin!=="auto"||a.light.startsWith("theme/") ? a.light : (light?.name ?? a.light),
      dark: a.darkOrigin!=="auto"||a.dark.startsWith("theme/") ? a.dark : (dark?.name ?? a.dark),
      lightHex: light?.hex,
      darkHex: dark?.hex,
    };
  });
  if (!statePattern || !aliases.some((alias) => isInteractiveAliasId(alias.id)))
    return composeOpacity(
      applyAlphaRecipes(resolved, transparency ?? { preset: "opaque", categoryRules: {}, overrides: {} }, alphaSteps, statePattern),
      opacity,
      alphaSteps,
      transparency ?? { preset: "opaque", categoryRules: {}, overrides: {} },
      statePattern,
    );
  const legacyAlphaStates = usesOpacityStateGeneration(statePattern, transparency);
  const legacyAmounts = {
    default: 0,
    hover: statePattern.hover,
    pressed: statePattern.pressed,
    focused: statePattern.focused,
    selected: statePattern.pressed,
    disabled: -1,
  };
  const shift = (
    reference: string,
    amount: number,
    mode: ThemeMode,
    state: string,
  ) => {
    const base = resolve(reference);
    if (!base || amount === 0) return base;
    const key=JSON.stringify([reference,amount,mode,state]);
    if(shiftCache.has(key))return shiftCache.get(key);
    const slash = base.name.lastIndexOf("/"),
      family = base.name.slice(0, slash),
      scale = colors
        .filter((token) => token.name.startsWith(`${family}/`))
        .sort((a, b) => a.step - b.step),
      index = scale.findIndex((token) => token.name === base.name),
      direction = mode === "light" ? 1 : -1,
      target = Math.max(
        0,
        Math.min(scale.length - 1, index + direction * Math.round(amount)),
      );
    const result=scale[target]??base;
    if(shiftCache.size>2048)shiftCache.clear();shiftCache.set(key,result);
    return result;
  };
  const configuredChannel = (
    root: string,
    tone: string,
    treatment: string,
    role: string,
  ) =>
    resolved.find(
      (alias) => alias.id === `${root}/${tone}/${treatment}/${role}`,
    );
  const families = [
      ...new Set(
        colors.map((token) => token.name.slice(0, token.name.lastIndexOf("/"))),
      ),
    ],
    neutral = families.includes("neutral") ? "neutral" : families[0];
  const canonical = [
    ...new Set(
      resolved
        .filter((alias) =>
          alias.id.startsWith(`${ALMA_SURFACE_MODEL_ROOT}/`),
        )
        .map((alias) => {
          const parts = interactiveParts(alias.id)?.parts ?? [];
          return parts.length >= 3 ? `${parts[0]}/${parts[1]}` : undefined;
        })
        .filter((value): value is string => Boolean(value)),
    ),
  ].map((value) => {
    const [tone, treatment] = value.split("/");
    return { root: ALMA_SURFACE_MODEL_ROOT, tone, treatment };
  });
  const extended = [
    ...new Set(
      resolved
        .filter((alias) =>
          alias.id.startsWith(`${ALMA_EXTENDED_SURFACE_ROOT}/`),
        )
        .map((alias) => {
          const parts = interactiveParts(alias.id)?.parts ?? [];
          return parts.length >= 3
            ? parts.slice(0, -1).join("/")
            : parts.length === 2
              ? `${parts[0]}/solid`
              : undefined;
        }),
    ),
  ]
    .filter((value): value is string => Boolean(value))
    .map((value) => {
      const parts = value.split("/"),
        treatment = ALMA_COLOR_TREATMENTS.includes(
          parts.at(-1) as ColorTreatment,
        )
          ? parts.pop()!
          : "solid";
      return {
        root: ALMA_EXTENDED_SURFACE_ROOT,
        tone: parts.join("/"),
        treatment,
      };
    });
  const states = [...canonical, ...extended].flatMap(
    ({ root, tone, treatment }) => {
      const alphaStates = root === ALMA_SURFACE_MODEL_ROOT ? usesOpacityStateGeneration(statePattern, transparency, treatment as ColorTreatment) : legacyAlphaStates;
      const backgroundLight =
          configuredChannel(root, tone, treatment, "background")?.light ??
          `${tone}/500`,
        backgroundDark =
          configuredChannel(root, tone, treatment, "background")?.dark ??
          `${tone}/500`,
        customTone = root === ALMA_EXTENDED_SURFACE_ROOT;
      const channels = [
        { role: "background", light: backgroundLight, dark: backgroundDark },
        {
          role: "foreground",
          light:
            configuredChannel(root, tone, treatment, "foreground")?.light ??
            `${neutral}/50`,
          dark:
            configuredChannel(root, tone, treatment, "foreground")?.dark ??
            `${neutral}/50`,
        },
        {
          role: "border",
          light:
            configuredChannel(root, tone, treatment, "border")?.light ??
            offsetToneReference(
              backgroundLight,
              borderOffset(controlsBorderContrast),
              "light",
              colors
                .filter((token) =>
                  token.name.startsWith(
                    `${backgroundLight.slice(0, backgroundLight.lastIndexOf("/"))}/`,
                  ),
                )
                .map((token) => token.step)
                .sort((a, b) => a - b),
            ),
          dark:
            configuredChannel(root, tone, treatment, "border")?.dark ??
            offsetToneReference(
              backgroundDark,
              borderOffset(controlsBorderContrast),
              "dark",
              colors
                .filter((token) =>
                  token.name.startsWith(
                    `${backgroundDark.slice(0, backgroundDark.lastIndexOf("/"))}/`,
                  ),
                )
                .map((token) => token.step)
                .sort((a, b) => a - b),
            ),
        },
      ].filter(
        (channel) =>
          !customTone ||
          Boolean(configuredChannel(root, tone, treatment, channel.role)),
      );
      if(customTone&&revision){
        const prefix=root+'/'+tone+'/'+treatment+'/'
        for(const alias of resolved){
          if(!alias.id.startsWith(prefix))continue
          const role=alias.id.slice(prefix.length)
          if(/^(background|foreground|border)-[a-z0-9-]+$/.test(role))
            channels.push({role,light:alias.light,dark:alias.dark})
        }
      }
      return channels.flatMap((channel) => {
        const amounts = root === ALMA_SURFACE_MODEL_ROOT
          ? {default:0,...effectiveSurfaceStateTones(statePattern,transparency,channel.role as SurfaceStateChannel,treatment as ColorTreatment)}
          : legacyAmounts;
        const inverse=!!revision && (tone.endsWith('-inverse')||inverseNames?.includes(tone))
        const pattern=revision?.generation?.patterns?.[inverse?'inverse':'default']
        const direction=pattern?.direction ?? (inverse?'reverse':'forward')
        const foregroundDefault = root === ALMA_SURFACE_MODEL_ROOT && channel.role === 'foreground'
          ? effectiveSurfaceForegroundToneOffset(statePattern,treatment as ColorTreatment) : 0;
        const stateValues = configuredStates.map(id => ({
          id, amount: id==='default' ? foregroundDefault : alphaStates ? 0 :
            stateShift(pattern,channel.role.split("-")[0] as SurfaceStateChannel,id,amounts[id]),
        }));
        const channelId = `${root}/${tone}/${treatment}/${channel.role}`,
          defaultOverride = stateOverrides[`${channelId}/default`],
          baseLight = defaultOverride?.light ?? channel.light ?? `${tone}/500`,
          baseDark = defaultOverride?.dark ?? channel.dark ?? `${tone}/500`,
          hasOverrides = Object.keys(stateOverrides).some(
            (id) => id.startsWith(`${channelId}/`) && !id.endsWith("/default"),
          ),
          application =
            stateApplications[channelId] ??
            (hasOverrides ? "custom" : "pattern");
        return stateValues.map((state) => {
          const id = `${channelId}/${state.id}`,
            configured = configuredChannel(root, tone, treatment, channel.role),
            override =
              state.id === "default"
                ? undefined
                : application === "custom"
                  ? stateOverrides[id]
                  : undefined,
            light = override
              ? resolve(override.light)
              : shift(baseLight, state.amount, "light", state.id),
            dark = override
              ? resolve(override.dark)
              : shift(baseDark, state.amount, "dark", state.id);
          const deriveMode=(mode:ThemeMode)=>{
            if(customTone&&revision){
              const ref=(state.id==='default'?defaultOverride:override)?.[mode]??configured?.[mode]
              if(ref?.startsWith(ALMA_EXTENDED_ROOT+'/'))return {[mode]:ref}
            }
            if(!baseColors&&root!==ALMA_SURFACE_MODEL_ROOT)return {};
            const binding=resolveBaseColor(baseColors,canonicalSemanticPath(id),mode),authored=stateOverrides[id];
            const key=binding&&aliasesById.get(binding.reference);
            // Untouched Surface defaults already supply the profile seed. Retain
            // the original calibration and allow the contrast solver to move it.
            const effective=binding?.inherited && !baseColors?.offsets?.[binding.source]?.[mode] && (isExplicitValue(configured,mode) ||
              (key?.[`${mode}Origin`]==='auto' && !key[`${mode}OpacityRef`])) ? undefined : binding;
            // Default is a leaf override, not a second base-color root.
            if(isExplicitValue(authored,mode)||authored?.[`${mode}Origin`]==="preset")return {[mode]:authored![mode],[`${mode}Hex`]:colorFor(authored![mode],mode)?.hex,[`${mode}Origin`]:authored![`${mode}Origin`]??"user",[`${mode}OpacityRef`]:authored![`${mode}OpacityRef`]??configured?.[`${mode}OpacityRef`]};
            if(foregroundDefault && state.id==='default' && isExplicitValue(configured,mode)){
              const reference=configured![mode];
              return {[mode]:reference,[`${mode}Hex`]:colorFor(reference,mode)?.hex,[`${mode}Origin`]:'user'};
            }
            let seed=configured?.[mode]??channel[mode];
            if(effective&&!(channel.role==="border"&&isExplicitValue(configured,mode))){
              const base=colorFor(effective.reference, mode),templateBackground=configuredChannel(root,tone,treatment,"background")?.[mode],template=resolve(seed);
              if(base){
                if(channel.role==="background")seed=base.name;
                else if(channel.role==="foreground"&&configured?.[`${mode}Origin`]!=="user"){
                  // Keep the profile's treatment foreground tone, in the new palette.
                  seed=closestPaletteColor(`${base.name.slice(0,base.name.lastIndexOf("/"))}/${template?.step??base.step}`,colors)?.name??base.name;
                }else if(channel.role==="border"){
                  const oldBackground=templateBackground?resolve(templateBackground):undefined;
                  const oldScale=oldBackground?colors.filter(color=>color.name.startsWith(oldBackground.name.slice(0,oldBackground.name.lastIndexOf("/"))+"/")).sort((a,b)=>a.step-b.step):[];
                  const newScale=colors.filter(color=>color.name.startsWith(base.name.slice(0,base.name.lastIndexOf("/"))+"/")).sort((a,b)=>a.step-b.step);
                  const offset=oldBackground&&template?oldScale.findIndex(color=>color.name===template.name)-oldScale.findIndex(color=>color.name===oldBackground.name):0;
                  const position=newScale.findIndex(color=>color.name===base.name);
                  seed=newScale[Math.max(0,Math.min(newScale.length-1,position+offset))]?.name??base.name;
                }
              }
            }
            const amount=effective && isMetaColor(effective.reference) && channel.role==='background'
              ? baseColors?.offsets?.[effective.source]?.[mode]?.[state.id] : undefined;
            const reverse=()=>{
              const anchor=resolve(seed)
              if(!anchor)return
              const family=anchor.name.slice(0,anchor.name.lastIndexOf('/'))
              const steps=colors.filter(t=>t.name.slice(0,t.name.lastIndexOf('/'))===family).map(t=>t.step).sort((a,b)=>a-b)
              return resolve(family+'/'+patternStep(steps,anchor.step,amount??state.amount,'reverse'))
            }
            const generated=direction==='reverse'?reverse():amount===undefined ? shift(seed,state.amount,mode,state.id)
              : resolve(offsetStep(effective!.reference,seed,[...new Set(colors.filter(c=>c.name.slice(0,c.name.lastIndexOf('/'))===seed.slice(0,seed.lastIndexOf('/'))).map(c=>c.step))].sort((a,b)=>a-b),amount,id));
            const opacityRef=authored?.[`${mode}OpacityRef`]??configured?.[`${mode}OpacityRef`];
            // Keep the shared alias wherever the state pattern uses the base tone unchanged.
            const reference = effective && isMetaColor(effective.reference) && channel.role === "background"
              && generated?.name === seed ? effective.reference : generated?.name ?? seed;
            return {[mode]:reference,[`${mode}Hex`]:generated?.hex,[`${mode}Origin`]:(channel.role==="foreground"?(configured?.[`${mode}Origin`]==="user"?(state.id==="default"?"user":"inherited"):"auto"):"inherited"),[`${mode}OpacityRef`]:opacityRef};
          };
          return {
            id,
            label: `Interactive / ${tone} / ${treatment} / ${channel.role} / ${state.id}`,
            light: override&&override.lightOrigin!=="auto"?override.light:state.id==="default"&&defaultOverride&&defaultOverride.lightOrigin!=="auto"?defaultOverride.light:state.id==="default"&&configured?.lightOrigin!=="auto"?baseLight:light?.name ?? override?.light ?? baseLight,
            dark: override&&override.darkOrigin!=="auto"?override.dark:state.id==="default"&&defaultOverride&&defaultOverride.darkOrigin!=="auto"?defaultOverride.dark:state.id==="default"&&configured?.darkOrigin!=="auto"?baseDark:dark?.name ?? override?.dark ?? baseDark,
            lightHex: light?.hex,
            darkHex: dark?.hex,
            lightOpacityRef: (state.id==="default"?defaultOverride:override)?.lightOpacityRef ?? configured?.lightOpacityRef,
            darkOpacityRef: (state.id==="default"?defaultOverride:override)?.darkOpacityRef ?? configured?.darkOpacityRef,
            required: true,
            lightOrigin: (state.id==="default"?defaultOverride:override)?.lightOrigin ?? ((state.id==="default"?defaultOverride:override) ? "user" : configured?.lightOrigin==="auto"?"auto":"inherited"),
            darkOrigin: (state.id==="default"?defaultOverride:override)?.darkOrigin ?? ((state.id==="default"?defaultOverride:override) ? "user" : configured?.darkOrigin==="auto"?"auto":"inherited"),
            extension: configured?.extension,
            exportId: id,
            ...deriveMode("light"),
            ...deriveMode("dark"),
          };
        });
      });
    },
  );
  if(revision&&extended.length){
    // State leaves only exist after projection. Resolve their colors through the same alias index.
    for(const leaf of states)aliasesById.set(leaf.id,leaf)
    for(const leaf of [...resolved,...states]){
      for(const mode of ["light","dark"] as const){
        if(leaf[mode].startsWith(ALMA_EXTENDED_ROOT+"/"))leaf[`${mode}Hex`]=colorFor(leaf[mode],mode)?.hex
      }
    }
  }
  const exportedBase = resolved.filter(
    (alias) => !isInteractiveAliasId(alias.id),
  );
  return composeOpacity(
    applyAlphaRecipes(
      [...exportedBase, ...states],
      transparency ?? { preset: "opaque", categoryRules: {}, overrides: {} },
      alphaSteps,
      statePattern,
    ),
    opacity,
    alphaSteps,
    transparency ?? { preset: "opaque", categoryRules: {}, overrides: {} },
    statePattern,
  );
}
function transparencyCategory(id: string): string {
  if (id.startsWith("canvas/") || id.startsWith("page/")) return "canvas";
  if (id.startsWith("panel/")) return "panel";
  if (id.startsWith("card/")) return "card";
  if (id.startsWith("popover/")) return "popover";
  if (id.startsWith("modal/")) return "modal";
  if (id.startsWith("tooltip/")) return "tooltip";
  if (id.startsWith("overlay")) return "overlay";
  if (isInteractiveAliasId(id)) return "surface";
  return "content";
}
function presetAlpha(
  preset: TransparencyPreset,
  id: string,
  statePattern?: ThemeBuilderConfig["themes"]["statePattern"],
): number | undefined {
  const category = transparencyCategory(id),
    parts = interactiveParts(id)?.parts ?? [],
    treatment = parts[1] as ColorTreatment | undefined,
    channel = parts.at(-2),
    state = parts.at(-1),
    semanticAlpha: Record<
      "subtle" | "transparent",
      Record<string, Record<string, number>>
    > = {
      subtle: {
        background: {
          default: 12,
          hover: 16,
          pressed: 24,
          focused: 20,
          selected: 24,
          disabled: 8,
        },
        border: {
          default: 24,
          hover: 32,
          pressed: 40,
          focused: 40,
          selected: 40,
          disabled: 12,
        },
      },
      transparent: {
        background: {
          default: 0,
          hover: 8,
          pressed: 16,
          focused: 12,
          selected: 16,
          disabled: 0,
        },
        border: {
          default: 0,
          hover: 16,
          pressed: 24,
          focused: 40,
          selected: 24,
          disabled: 0,
        },
      },
    };
  if (
    (treatment === "subtle" || treatment === "transparent") &&
    channel &&
    state
  )
    return semanticAlpha[treatment][channel]?.[state];
  const isPaintSurface = !id.includes("/foreground") && !id.includes("/border"),
    strategy = surfaceStateStrategy(statePattern,id.startsWith(`${ALMA_SURFACE_MODEL_ROOT}/`)?treatment:undefined),
    alphaStates =
      strategy === "alpha-overlay" ||
      (strategy === "auto" && preset !== "opaque");
  if (!isPaintSurface) return undefined;
  if (
    alphaStates &&
    category === "surface" &&
    id.includes("/background/") &&
    state &&
    ["hover", "focused", "pressed", "selected"].includes(state)
  )
    return state === "selected"
      ? statePattern?.pressed
      : statePattern?.[state as "hover" | "focused" | "pressed"];
  if (preset === "opaque" || preset === "custom") return undefined;
  if (preset === "subtle") return category === "overlay" ? 40 : undefined;
  const layered: Record<string, number> = {
    panel: 96,
    card: 88,
    popover: 92,
    modal: 96,
    tooltip: 96,
    overlay: 40,
  };
  const glass: Record<string, number> = {
    panel: 88,
    card: 80,
    popover: 84,
    modal: 88,
    tooltip: 92,
    overlay: 40,
  };
  return (preset === "glass" ? glass : layered)[category];
}
/** Reproduce the previous engine's implicit opacity choices when migrating a draft. */
export function legacySemanticOpacity(
  config: ThemeBuilderConfig,
): SemanticOpacityToken[] {
  return createSemanticOpacity().map((role) => {
    if (role.id.endsWith("/root")) return role;
    const suffix = relationshipModelPath(role.id).slice(
        "opacity/surface/".length,
      ),
      tokenId = `${ALMA_SURFACE_MODEL_ROOT}/action/${suffix}`,
      raw = presetAlpha(
        config.themes.transparency?.preset ?? "opaque",
        tokenId,
        config.themes.statePattern,
      ),
      requested = raw ?? 100,
      steps = config.foundations.alphaSteps,
      step = steps.reduce(
        (best, candidate) =>
          Math.abs(candidate - requested) < Math.abs(best - requested)
            ? candidate
            : best,
        steps[0] ?? 100,
      );
    return { ...role, reference: `opacity/${step}` };
  });
}
function selectionAlpha(
  selection: AlphaSelection | undefined,
  steps: number[],
): { ref?: string; alpha?: number } | undefined {
  if (!selection || selection === "inherit") return;
  if (selection === "opaque") return {};
  const requested = Number(selection.split("/")[1]);
  if (!Number.isFinite(requested)) return {};
  const value = steps.reduce(
    (best, step) =>
      Math.abs(step - requested) < Math.abs(best - requested) ? step : best,
    steps[0] ?? 100,
  );
  return value >= 100
    ? {}
    : { ref: `opacity/${value}`, alpha: figmaOpacityRatio(value) };
}
function applyAlphaRecipes(
  theme: ResolvedAlias[],
  config: ThemeBuilderConfig["themes"]["transparency"] | undefined,
  steps: number[],
  statePattern?: ThemeBuilderConfig["themes"]["statePattern"],
): ResolvedAlias[] {
  const forcedAlpha = surfaceStateStrategy(statePattern) === "alpha-overlay" || ALMA_COLOR_TREATMENTS.some(treatment=>surfaceStateStrategy(statePattern,treatment)==="alpha-overlay"),
    hasTreatments = theme.some((alias) =>
      /\/(subtle|transparent)\//.test(alias.id),
    );
  if (
    !config ||
    (config.preset === "opaque" &&
      !Object.keys(config.overrides).length &&
      !forcedAlpha &&
      !hasTreatments &&
      !theme.some(alias => alias.id.startsWith("elevation/")))
  )
    return theme;
  return theme.map((alias) => {
    if (isMetaColor(alias.id)) {
      const result={...alias};
      for(const mode of ['light','dark'] as const) {
        const ref=alias[`${mode}OpacityRef`];
        if(!ref)continue;
        result[`${mode}ColorValue`]={colorRef:alias[mode],opacityRef:ref};
        result[`${mode}AlphaRef`]=ref;
        result[`${mode}Alpha`]=figmaOpacityRatio(Number(ref.split('/').at(-1)));
      }
      return result;
    }
    // The editor persists public archetype paths even when the engine uses short IDs.
    const local = config.overrides[appearancePath(alias)] ?? config.overrides[alias.id];
    const elevation = alias.id.startsWith("elevation/") && alias.id.endsWith("/background");
    const category = transparencyCategory(alias.id),
      resolveMode = (mode: ThemeMode) => {
        const explicit = local?.[mode],
          categorySelection = config.categoryRules[category]?.[mode],
          selected =
            selectionAlpha(explicit, steps) ??
            selectionAlpha(categorySelection, steps);
        if (selected) return selected;
        if (elevation) {
          const authored = alias[`${mode}ColorValue`]?.opacityRef ?? alias[`${mode}OpacityRef`];
          if (authored) return {ref: authored, alpha: undefined};
          return selectionAlpha(`alpha/${elevationOpacityStep(steps)}`, steps) ?? {};
        }
        const value = presetAlpha(config.preset, alias.id, statePattern);
        return value === undefined
          ? {}
          : (selectionAlpha(`alpha/${value}`, steps) ?? {});
      };
    const light = resolveMode("light"),
      dark = resolveMode("dark"),
      localComposition = (mode: ThemeMode, ref: string | undefined) => {
        const selection=local?.[mode];
        if(!elevation && (!selection || selection==="inherit"))return {};
        const opacityRef=ref??"opacity/100";
        return {[`${mode}OpacityRef`]:opacityRef,[`${mode}ColorValue`]:{colorRef:alias[`${mode}ColorValue`]?.colorRef??alias[mode],opacityRef}};
      },
      materialized = (colorRef: string, ref: string | undefined) =>
        ref
          ? `generated/alpha/${colorRef}/${ref.split("/")[1].padStart(2, "0")}`
          : undefined;
    return {
      ...alias,
      lightAlphaRef: light.ref,
      darkAlphaRef: dark.ref,
      lightAlpha: light.alpha,
      darkAlpha: dark.alpha,
      lightMaterialized: materialized(alias.light, light.ref),
      darkMaterialized: materialized(alias.dark, dark.ref),
      ...localComposition("light",light.ref),
      ...localComposition("dark",dark.ref),
    };
  });
}
export function generateAlphaColors(
  theme: ResolvedAlias[],
  colors: ColorToken[],
  _sources: SourceColor[] = [],
  _alphaSteps: number[] = [],
  _primitiveColors: ColorToken[] = colors,
): AlphaColorToken[] {
  const available = new Set(colors.map((token) => token.name)),
    result = new Map<string, AlphaColorToken>();
  for (const alias of theme)
    for (const mode of ["light", "dark"] as const) {
      const opacityRef = alias[`${mode}AlphaRef`],
        name = alias[`${mode}Materialized`],
        colorRef = alias[mode].startsWith("generated/alpha/")
          ? (alias[mode].match(/^generated\/alpha\/(.+)\/\d+$/)?.[1] ??
            alias[mode])
          : alias[mode];
      if (!opacityRef || !name || !available.has(colorRef)) continue;
      result.set(name, {
        id: name,
        name,
        colorRef,
        opacityRef: alias[`${mode}OpacityRef`] ?? opacityRef,
        rawOpacityRef: opacityRef,
        alphaRef: opacityRef,
      });
    }
  return [...result.values()];
}

export function brandThemeAliases(
  brands: BrandThemeNamespace[],
): SemanticAlias[] {
  return brands.flatMap((brand) =>
    brand.tokens.map((token) => ({
      id: `theme/${brand.slug}/${productAppearancePath(token.path.replace(/^\/+/, ""))}`,
      exportId: `theme/${brand.slug}/${productAppearancePath(token.path.replace(/^\/+/, ""))}`,
      label: `${brand.name} / ${token.path}`,
      light: token.light.ref,
      dark: token.dark.ref,
      lightOpacityRef: token.light.opacityRef,
      darkOpacityRef: token.dark.opacityRef,
      required: false,
    })),
  );
}
export function resolveBrandThemes(
  brands: BrandThemeNamespace[],
  colors: ColorToken[],
  defaultTheme: ResolvedAlias[],
  opacitySteps: number[],
  semanticOpacity: SemanticOpacityToken[] = [],
): ResolvedAlias[] {
  const colorByName = new Map(colors.map((token) => [token.name, token])),
    defaultByPath = new Map(
      defaultTheme.flatMap(
        (token) =>
          [
            [token.id, token],
            [token.exportId ?? token.id, token],
          ] as const,
      ),
    );
  return brandThemeAliases(brands).map((alias) => {
    const resolve = (reference: string, mode: ThemeMode) => {
      const color = colorByName.get(reference);
      if (color) return { hex: color.hex };
      if (reference.startsWith("generated/alpha/")) {
        const match = reference.match(/^generated\/alpha\/(.+)\/(\d+)$/),
          base = match ? colorByName.get(match[1]!) : undefined,
          step = match ? Number(match[2]) : NaN;
        if (base && opacitySteps.includes(step))
          return {
            hex: base.hex,
            alpha: figmaOpacityRatio(step),
            alphaRef: `opacity/${step}`,
            materialized: reference,
          };
      }
      const inherited = defaultByPath.get(reference);
      return inherited
        ? {
            hex: inherited[`${mode}Hex`],
            alpha: inherited[`${mode}Alpha`],
            alphaRef: inherited[`${mode}AlphaRef`],
            materialized: inherited[`${mode}Materialized`],
          }
        : {};
    };
    const resolveMode = (mode: ThemeMode) => {
      const result = resolve(alias[mode], mode),
        reference = alias[`${mode}OpacityRef`];
      if (!reference) return result;
      const raw =
          semanticOpacity.find((token) => token.id === reference)?.reference ??
          reference,
        step = Number(raw.split("/").at(-1));
      return { ...result, alpha: figmaOpacityRatio(step), alphaRef: raw };
    };
    const light = resolveMode("light"),
      dark = resolveMode("dark");
    return {
      ...alias,
      lightHex: light.hex,
      darkHex: dark.hex,
      lightAlpha: light.alpha,
      darkAlpha: dark.alpha,
      lightAlphaRef: light.alphaRef,
      darkAlphaRef: dark.alphaRef,
      lightMaterialized: light.materialized,
      darkMaterialized: dark.materialized,
    };
  });
}
export function validate(
  config: ThemeBuilderConfig,
  g: GeneratedState,
): ValidationIssue[] {
  const roleColors = g.colorRoles ?? [],
    issues: ValidationIssue[] = [
      ...validateColorSources(config.colors.sources),
      ...validateSemanticDimensions(config, g.foundations),
      ...validateContentRelationships(config, [...g.colors, ...roleColors]),
    ];
  if (config.axes)
    for (const density of ["compact", "comfortable"] as const) {
      const densityConfig = {
        ...config,
        themes: { ...config.themes, dimensions: config.axes.density[density] },
      };
      issues.push(
        ...validateSemanticDimensions(densityConfig, g.foundations).map(
          (issue) => ({
            ...issue,
            id: `density-${density}-${issue.id}`,
            path: `themes/axes/density/${density}/${issue.path}`,
          }),
        ),
      );
    }
  if (config.relationships)
    issues.push(
      ...relationshipWarnings(
        config.relationships,
        config.axes?.selection.density ?? "default",
      ).map((issue) => ({
        ...issue,
        severity: "warning" as const,
        path: "themes/relationships",
      })),
    );
  for (const a of g.theme) {
    if (!a.lightHex)
      issues.push({
        id: `${a.id}-light`,
        severity: "error",
        path: `themes/${a.id}/light`,
        message: `Missing color role ${a.light}`,
      });
    if (!a.darkHex)
      issues.push({
        id: `${a.id}-dark`,
        severity: "error",
        path: `themes/${a.id}/dark`,
        message: `Missing color role ${a.dark}`,
      });
  }
  for (const s of config.colors.sources) {
    if(isUnassignedColorRole(s.role))continue;
    const role = cleanRolePath(s.role);
    if (
      !g.theme.some(
        (a) => a.light.startsWith(`${role}/`) || a.dark.startsWith(`${role}/`),
      )
    )
      issues.push({
        id: `unused-${s.id}`,
        severity: "warning",
        path: `colors/${s.id}`,
        message: `${s.role || s.name} is not mapped by the theme`,
      });
  }
  return issues;
}
function validateColorSources(sources: SourceColor[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [],
    names = new Map<string, SourceColor>(),
    roles = new Map<string, string>();
  for (const source of sources) {
    const name = cleanRolePath(source.name),
      role = cleanRolePath(source.role),
      existing = names.get(name);
    if (!name)
      issues.push({
        id: `color-name-${source.id}`,
        severity: "error",
        path: `colors/${source.id}/name`,
        message: "Color name must contain at least one letter or number",
      });
    else if (
      existing &&
      existing.hex.toLowerCase() !== source.hex.toLowerCase()
    )
      issues.push({
        id: `duplicate-color-name-${source.id}`,
        severity: "error",
        path: `colors/${source.id}/name`,
        message: `Color name ${source.name} is already used with a different seed color`,
      });
    else if (!existing) names.set(name, source);
    if (!role)
      issues.push({
        id: `color-role-${source.id}`,
        severity: "error",
        path: `colors/${source.id}/role`,
        message: "Choose a semantic role or None",
      });
    else if (!isUnassignedColorRole(source.role)&&roles.has(role))
      issues.push({
        id: `duplicate-color-role-${source.id}`,
        severity: "error",
        path: `colors/${source.id}/role`,
        message: `Color role ${source.role} is already assigned`,
      });
    else if(!isUnassignedColorRole(source.role))roles.set(role, source.id);
  }
  return issues;
}
export function validateTokenGraph(
  config: ThemeBuilderConfig,
  g: GeneratedState,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [],
    brands = config.products ?? [],
    slugs = new Set<string>(),
    roles = new Set((g.colorRoles ?? []).map((token) => token.name)),
    primitives = new Set(g.colors.map((token) => token.name)),
    alphaNames = new Set((g.alphaColors ?? []).map((token) => token.name)),
    opacity = new Map(
      g.foundations
        .filter((token) => token.kind === "opacity")
        .map((token) => [token.name, token.value]),
    ),
    defaultPaths = new Set(
      g.theme
        .filter((token) =>
          (token.exportId ?? token.id).startsWith("theme/default/"),
        )
        .flatMap((token) => [token.id, token.exportId ?? token.id]),
    );
  for (const token of g.foundations.filter((item) => item.kind === "opacity"))
    if (!Number.isFinite(token.value) || token.value < 0 || token.value > 1)
      issues.push({
        id: `invalid-${token.name}`,
        severity: "error",
        path: `foundations/${token.name}`,
        message: `${token.name}: opacity must be a finite value from 0 to 1`,
      });
  for (const token of g.alphaColors ?? []) {
    if (!roles.has(token.colorRef) && !primitives.has(token.colorRef))
      issues.push({
        id: `alpha-color-${token.id}`,
        severity: "error",
        path: token.id,
        message: `${token.id}: unresolved color reference ${token.colorRef}`,
      });
    if (!opacity.has(token.rawOpacityRef ?? token.opacityRef))
      issues.push({
        id: `alpha-opacity-${token.id}`,
        severity: "error",
        path: token.id,
        message: `${token.id}: unresolved opacity reference ${token.opacityRef}`,
      });
  }
  for (const alias of config.themes.aliases)
    for (const mode of ["light", "dark"] as const)
      if (
        alias[mode].startsWith("theme/") &&
        !alias[mode].startsWith("theme/default/")
      )
        issues.push({
          id: `default-brand-dependency-${alias.id}-${mode}`,
          severity: "error",
          path: `theme/default/${alias.id}/${mode}`,
          message: `theme/default/${alias.id}: Default may not reference Brand token ${alias[mode]}`,
        });
  for (const brand of brands) {
    if (
      brand.slug === "default" ||
      !brand.slug ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(brand.slug)
    )
      issues.push({
        id: `brand-slug-${brand.id}`,
        severity: "error",
        path: `themes/brands/${brand.id}/slug`,
        message: `Brand slug ${brand.slug || "(empty)"} is invalid; default is reserved`,
      });
    else if (slugs.has(brand.slug))
      issues.push({
        id: `brand-slug-duplicate-${brand.id}`,
        severity: "error",
        path: `themes/brands/${brand.id}/slug`,
        message: `Brand slug ${brand.slug} is already used`,
      });
    else slugs.add(brand.slug);
    for (const token of brand.tokens)
      for (const mode of ["light", "dark"] as const) {
        const reference = token[mode].ref,
          path = `theme/${brand.slug}/${token.path}/${mode}`;
        if (
          reference.startsWith("theme/") &&
          !reference.startsWith("theme/default/")
        ) {
          issues.push({
            id: `brand-dependency-${token.id}-${mode}`,
            severity: "error",
            path,
            message: `${path}: Brand-to-Brand reference ${reference} is not allowed`,
          });
          continue;
        }
        if (
          reference.startsWith("theme/default/") &&
          !defaultPaths.has(reference)
        )
          issues.push({
            id: `brand-default-${token.id}-${mode}`,
            severity: "error",
            path,
            message: `${path}: unresolved Default reference ${reference}`,
          });
        else if (
          reference.startsWith("generated/alpha/") &&
          !alphaNames.has(reference)
        )
          issues.push({
            id: `brand-alpha-${token.id}-${mode}`,
            severity: "error",
            path,
            message: `${path}: unresolved Generated Alpha reference ${reference}`,
          });
        else if (
          !reference.startsWith("theme/") &&
          !reference.startsWith("generated/alpha/") &&
          !roles.has(reference)
        ) {
          issues.push({
            id: `brand-color-${token.id}-${mode}`,
            severity: primitives.has(reference) ? "warning" : "error",
            path,
            message: primitives.has(reference)
              ? `${path}: direct primitive ${reference} bypasses Color Roles`
              : `${path}: unresolved color reference ${reference}`,
          });
        }
      }
  }
  return issues;
}
export function validatePaletteReferences(
  config: ThemeBuilderConfig,
  g: GeneratedState,
): ValidationIssue[] {
  const roles = new Set((g.colorRoles ?? []).map((token) => token.name)),
    primitives = new Set(g.colors.map((token) => token.name)),
    issues: ValidationIssue[] = [];
  const inspect = (reference: string, path: string) => {
    if (
      reference.startsWith("theme/") ||
      reference.startsWith("generated/alpha/")
    )
      return;
    if (
      roles.has(reference) ||
      closestPaletteColor(reference, g.colorRoles ?? [])
    )
      return;
    const primitive = closestPaletteColor(reference, g.colors);
    if (primitives.has(reference) || primitive) {
      issues.push({
        id: `primitive-${path}`,
        severity: "warning",
        path,
        message: `${path}: direct primitive ${reference} bypasses Color Roles`,
      });
      return;
    }
    if (/^.+\/\d+$/.test(reference))
      issues.push({
        id: `palette-${path}`,
        severity: "error",
        path,
        message: `${path}: referenced palette step ${reference} does not exist`,
      });
  };
  for (const alias of [
    ...config.themes.aliases,
    ...additionalThemeAliases(config),
  ])
    for (const mode of ["light", "dark"] as const)
      inspect(alias[mode], `themes/${alias.id}/${mode}`);
  for (const [id, value] of Object.entries(config.themes.stateOverrides ?? {}))
    for (const mode of ["light", "dark"] as const)
      inspect(value[mode], `themes/stateOverrides/${id}/${mode}`);
  return issues;
}
export function validateColorIntegrity(
  config: ThemeBuilderConfig,
  g: GeneratedState,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const source of config.colors.sources)
    if (!/^#[0-9a-f]{6}$/i.test(source.hex))
      issues.push({
        id: `invalid-color-${source.id}`,
        severity: "error",
        path: `colors/${source.id}/hex`,
        message: `colors/${source.id}: malformed color value ${source.hex}`,
      });
  for (const token of [...g.colors, ...(g.colorRoles ?? [])])
    if (!/^#[0-9a-f]{6}$/i.test(token.hex) || token.hex.includes("NaN"))
      issues.push({
        id: `non-finite-color-${token.id}`,
        severity: "error",
        path: token.name,
        message: `${token.name}: invalid or non-finite generated color ${token.hex}`,
      });
  return issues;
}
/** Legacy API adapter. The shared evaluator owns contrast policy and calculations. */
export function validateColorTreatments(
  theme: ResolvedAlias[],
): ValidationIssue[] {
  const colors: ColorToken[] = [],
    foundations: FoundationToken[] = [];
  const converted = theme.map((token, index) => {
    const result = { ...token };
    for (const mode of ["light", "dark"] as const) {
      if (token[mode].startsWith("theme/")) continue;
      const name = `compatibility/${index}/${mode}`,
        hex = token[`${mode}Hex`],
        alpha = token[`${mode}Alpha`] ?? 1,
        opacityRef = `compatibility/opacity/${index}/${mode}`;
      if (hex) colors.push({ id: name, name, step: index, hex });
      foundations.push({ name: opacityRef, value: alpha, kind: "opacity" });
      result[mode] = name;
      result[`${mode}ColorValue`] = { colorRef: name, opacityRef };
    }
    return result;
  });
  const results = evaluateContrast({
    theme: converted,
    colors,
    foundations,
    opacity: [],
  }).filter((result) =>
    result.foreground.startsWith(`${ALMA_SURFACE_MODEL_ROOT}/`),
  );
  return contrastIssues(results).map((issue) => {
    const result = results.find(
      (result) => `wcag-${result.id}-${result.mode}` === issue.id,
    )!;
    return { ...issue, id: `wcag-${result.foreground}-${result.mode}` };
  });
}

export function validateShapeHierarchy(
  config: ThemeBuilderConfig,
  foundations: FoundationToken[],
): ValidationIssue[] {
  const values = new Map(foundations.map((token) => [token.name, token.value]));
  return CONTROL_SIZES.flatMap((size) => {
    const control = values.get(
        config.components.dimensions.control[size].radius,
      ),
      card = values.get(effectiveComposition(config, "card").geometry.radius);
    return control !== undefined && card !== undefined && control > card
      ? [
          {
            id: `shape-coherence-control-card-${size}`,
            severity: "warning" as const,
            path: `component/default/archetypes/control/size/${size}/radius`,
            message: `Control ${size} radius (${control}px) exceeds its surrounding card archetype (${card}px)`,
          },
        ]
      : [];
  });
}
export function validateContentRelationships(
  config: ThemeBuilderConfig,
  colors: ColorToken[],
): ValidationIssue[] {
  const cardBase = config.relationships?.content.card.contentNeutralBase ?? {
      light: "neutral/500",
      dark: "neutral/500",
    },
    anchors = config.relationships?.content.popover.surfaceAnchors ?? {
      default: { light: "neutral/100", dark: "neutral/900" },
      inverse: { light: "neutral/900", dark: "neutral/100" },
    },
    available = new Set(colors.map((token) => token.name)),
    issues: ValidationIssue[] = [];
  for (const mode of ["light", "dark"] as const) {
    const reference = cardBase[mode];
    if (!reference.startsWith("neutral/") || !available.has(reference))
      issues.push({
        id: `card-content-neutral-base-${mode}`,
        severity: "error",
        path: `themes/relationships/content/card/contentNeutralBase/${mode}`,
        message: `Card contentNeutralBase.${mode} must reference an existing neutral palette token.`,
      });
    for (const polarity of ["default", "inverse"] as const) {
      const anchor = anchors[polarity][mode];
      if (!anchor.startsWith("neutral/") || !available.has(anchor))
        issues.push({
          id: `popover-polarity-${polarity}-${mode}`,
          severity: "error",
          path: `themes/relationships/content/popover/surfaceAnchors/${polarity}/${mode}`,
          message: `Popover ${polarity} polarity anchor for ${mode} must reference an existing neutral palette token.`,
        });
    }
  }
  const tone = (reference: string) => Number(reference.split("/").at(-1));
  if (
    tone(anchors.inverse.light) <= tone(anchors.default.light) ||
    tone(anchors.inverse.dark) >= tone(anchors.default.dark)
  )
    issues.push({
      id: "popover-polarity-orientation",
      severity: "error",
      path: "themes/relationships/content/popover/surfaceAnchors",
      message:
        "Popover inverse polarity must resolve toward the dark side in Light appearance and the light side in Dark appearance.",
    });
  return issues;
}
export function validateSemanticDimensions(
  config: ThemeBuilderConfig,
  foundations: FoundationToken[],
): ValidationIssue[] {
  const dimensions = config.components.dimensions,
    values = new Map(foundations.map((token) => [token.name, token.value])),
    issues: ValidationIssue[] = [];
  const check = (
    archetype: string,
    size: string,
    property: string,
    reference: string | undefined,
    family: string,
  ) => {
    const path = canonicalSemanticPath(
      `component/default/archetypes/${archetype}/${size}/${property}`,
    );
    if (
      !reference ||
      !reference.startsWith(`${family}/`) ||
      !values.has(reference)
    )
      issues.push({
        id: `${archetype}-${size}-${property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
        severity: "error",
        path,
        message: `${archetype} ${size} ${property} must reference an existing Foundations/${family} token.`,
      });
  };
  check(
    "accessibility/focus-ring",
    "default",
    "borderWidth",
    dimensions.accessibility?.focusRing.borderWidth,
    "strokeWidth",
  );
  check(
    "accessibility/focus-ring",
    "default",
    "offset",
    dimensions.accessibility?.focusRing.offset,
    "spacing",
  );
  for (const size of ["sm", "md", "lg"] as const) {
    check(
      "track",
      size,
      "thickness",
      dimensions.track[size]?.thickness,
      "sizing",
    );
    for (const property of ["height", "minHeight", "minWidth"] as const)
      check(
        "control",
        size,
        property,
        dimensions.control[size]?.[property],
        "sizing",
      );
    check(
      "control",
      size,
      "paddingBlock",
      dimensions.control[size]?.paddingBlock,
      "spacing",
    );
    for (const property of ["size", "innerSize"] as const)
      check(
        "indicator",
        size,
        property,
        dimensions.indicator[size]?.[property],
        "sizing",
      );
    check(
      "indicator",
      size,
      "radius",
      dimensions.indicator[size]?.radius,
      "radius",
    );
    for (const property of ["crossAxisSize", "minMainAxisSize"] as const)
      check(
        "thumb",
        size,
        property,
        dimensions.thumb[size]?.[property],
        "sizing",
      );
    check("thumb", size, "radius", dimensions.thumb[size]?.radius, "radius");
    check(
      "thumbnail",
      size,
      "size",
      dimensions.thumbnail[size]?.size,
      "sizing",
    );
    check(
      "thumbnail",
      size,
      "radius",
      dimensions.thumbnail[size]?.radius,
      "radius",
    );
    const indicator = dimensions.indicator[size],
      thumb = dimensions.thumb[size],
      thumbnail = dimensions.thumbnail[size],
      indicatorSize = values.get(indicator.size),
      innerSize = values.get(indicator.innerSize),
      cross = values.get(thumb.crossAxisSize),
      main = values.get(thumb.minMainAxisSize),
      mediaSize = values.get(thumbnail.size),
      mediaRadius =
        thumbnail.radius === "radius/full"
          ? undefined
          : values.get(thumbnail.radius);
    if (
      indicatorSize !== undefined &&
      innerSize !== undefined &&
      innerSize > indicatorSize
    )
      issues.push({
        id: `indicator-${size}-inner-size-bounds`,
        severity: "error",
        path: `component/default/archetypes/indicator/size/${size}/innerSize`,
        message: "Indicator innerSize must not exceed size.",
      });
    if (cross !== undefined && cross <= 0)
      issues.push({
        id: `thumb-${size}-cross-axis-positive`,
        severity: "error",
        path: `component/default/archetypes/thumb/size/${size}/crossAxisSize`,
        message: "Thumb crossAxisSize must be positive.",
      });
    if (main !== undefined && main < 0)
      issues.push({
        id: `thumb-${size}-main-axis-nonnegative`,
        severity: "error",
        path: `component/default/archetypes/thumb/size/${size}/minMainAxisSize`,
        message: "Thumb minMainAxisSize must be non-negative.",
      });
    if (
      mediaSize !== undefined &&
      mediaRadius !== undefined &&
      mediaRadius > mediaSize / 2
    )
      issues.push({
        id: `thumbnail-${size}-radius-bounds`,
        severity: "warning",
        path: `component/default/archetypes/thumbnail/size/${size}/radius`,
        message:
          "Thumbnail radius exceeds half its size; verify clipping intent.",
      });
  }
  check(
    "scrollbar",
    "default",
    "thickness",
    dimensions.scrollbar.thickness,
    "sizing",
  );
  if(config.themes.revision)for(const size of CONTROL_SIZES)
    check("control",size,"borderWidth",dimensions.control[size]?.borderWidth,"strokeWidth")
  for(const [property,family] of Object.entries({height:"sizing",minHeight:"sizing",minWidth:"sizing",paddingInline:"spacing",paddingBlock:"spacing",gap:"spacing",radius:"radius"}))check("control","xl",property,dimensions.control.xl?.[property as keyof typeof dimensions.control.xl],family);
  const monotonic = (
    archetype: "control" | "indicator" | "thumb" | "thumbnail",
    property: string,
  ) => {
    const recipe = dimensions[archetype] as unknown as Record<
        ControlSize,
        Record<string, string>
      >,
      resolved = (archetype==="control"?CONTROL_SIZES:["sm", "md", "lg"] as const).map((size) =>
        values.get(recipe[size][property]!),
      );
    if (
      resolved.every((value) => value !== undefined) &&
      resolved.some((value,index)=>index>0&&resolved[index-1]!>value!)
    )
      issues.push({
        id: `${archetype}-${property}-monotonic`,
        severity: "error",
        path: `component/default/archetypes/${archetype}`,
        message: `${archetype} ${property} must be monotonic across declared sizes.`,
      });
  };
  for (const property of ["height", "minHeight"])
    monotonic("control", property);
  for (const property of ["size", "innerSize"])
    monotonic("indicator", property);
  for (const property of ["crossAxisSize", "minMainAxisSize"])
    monotonic("thumb", property);
  monotonic("thumbnail", "size");
  if (config.foundations.profile === "android-material3") {
    const dimensionContract = generateThemeContract(config).filter((token) =>
        token.id.startsWith("component/default/archetypes/"),
      ),
      available = new Set(foundations.map((token) => token.name));
    if (
      dimensionContract.length !== 93 ||
      dimensionContract.some(
        (token) => !token.reference || !available.has(token.reference),
      )
    )
      issues.push({
        id: "android-material3-semantic-completeness",
        severity: "error",
        path: "foundations/profile/android-material3",
        message:
          "android-material3 must resolve all 93 Universal Core geometry aliases.",
      });
    for (const duration of [
      50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 700, 800, 900,
      1000,
    ])
      if (!available.has(`motion/duration/${duration}`))
        issues.push({
          id: `android-material3-motion-${duration}`,
          severity: "error",
          path: "foundations/profile/android-material3/motion",
          message: `Missing Material motion duration ${duration}ms.`,
        });
  }
  return issues;
}
export function validateInteractionTarget(
  config: ThemeBuilderConfig,
  foundations: FoundationToken[],
): ValidationIssue[] {
  const project=config.settings?.interaction;
  if(project && project.output!=='Legacy')return activeTargets(project).flatMap(t=>{
    const size=minimum(t);
    if(!size)return [];
    return [{id:'interaction-target-'+t.id,severity:'warning' as const,path:'platform/interaction/minTargetSize',
      message:t.name+' · Needs verification. Check both hit dimensions, clipping and spacing against '+size.value+' '+size.unit+'.'}];
  });
  const values = new Map(foundations.map((token) => [token.name, token.value])),
    minimumSize = config.platform.interaction.minTargetSize;
  return (["sm", "md", "lg"] as const).flatMap((size) => {
    const value = values.get(config.components.dimensions.control[size].height);
    return value !== undefined && value < minimumSize
      ? [
          {
            id: `interaction-target-${size}`,
            severity: "warning" as const,
            path: "platform/interaction/minTargetSize",
            message: `Control ${size} visual height is ${value}px; implementations using visual bounds as the only hit area must expand it to at least ${minimumSize}px.`,
          },
        ]
      : [];
  });
}

export function applyFrameworkPreset(
  config: ThemeBuilderConfig,
  target: PlatformId,
  adapter: Exclude<FrameworkId, "material3">,
): void {
  const refreshAxes = () => {
    if (config.axes) {
      const selection = config.axes.selection;
      config.axes = createThemeAxes(config.components.dimensions,config.foundations.profile);
      config.axes.selection = {
        ...selection,
        platform:
          target === "android" || target === "ios"
            ? "mobile"
            : target === "web"
              ? "web"
              : "desktop",
      };
      config.relationships = createArchetypeRelationships(
        config.axes.density,
        config.platform.cardContrast ?? -1,
        config.platform.cardBorderContrast ?? 0,
      );
    }
  };
  config.platform.target = target;
  config.platform.carrier =
    target === "android" || target === "ios" ? "mobile" : "desktop";
  config.platform.adapter = adapter;
  config.platform.starter = `${target}-${adapter}`;
  config.themes.stateOverrides = {};
  config.themes.stateApplications = {};
  config.themes.transparency = {
    preset: "opaque",
    categoryRules: {},
    overrides: {},
  };
  if (adapter === "apple-hig") {
    config.themes.states = [...ALMA_INTERACTION_STATES];
    Object.assign(config.foundations, {
      profile: "ios",
      density: "comfortable",
      spacingBase: 1,
      sizingBase: 1,
      radiusBase: 12,
      strokeBase: 1,
      elevation: "soft",
    });
    config.platform.interaction.minTargetSize = 44;
    config.components.dimensions = defaultThemeDimensions("ios");
    Object.assign(config.typography, {
      presetId: "alma",
      calibration: {},
      model: "apple-hig",
      sansFont: "SF Pro Text",
      displayFont: "SF Pro Display",
      headingFont: "SF Pro Text",
      monoFont: "SF Mono",
      baseSize: 17,
      scale: 1.2,
      lineHeightMode: "normal",
      enabledRoles: ["display", "heading", "title", "body", "label", "code"],
    });
    config.colors.profile = "perceptual";
    ensureColorSources(config, [
      ["primary", "#007AFF", "Primary"],
      ["warning", "#F5A524", "Warning"],
    ]);
    config.themes.aliases = alignAliasesToColorScales(
      structuredClone(appleThemeAliases),
      config.colors,
    );
    refreshAxes();
    return;
  }
  Object.assign(config.foundations, {
    profile: target === "desktop" ? "desktop" : "web",
    density: "comfortable",
    spacingBase: 1,
    sizingBase: 1,
    radiusBase: 8,
    strokeBase: 1,
    elevation: "soft",
    alphaSteps: [0, 4, 8, 12, 16, 24, 32, 40, 48, 64, 72, 80, 88, 92, 96, 100],
  });
  config.platform.interaction.minTargetSize = target === "desktop" ? 32 : 44;
  config.components.dimensions = defaultThemeDimensions(
    target === "desktop" ? "desktop" : "web",
  );
  config.themes.states = [...ALMA_INTERACTION_STATES];
  Object.assign(config.typography, {
    presetId: "alma",
    calibration: {},
    model: "advanced-ds",
    sansFont: "Inter",
    displayFont: "Inter",
    headingFont: "Inter",
    monoFont: "IBM Plex Mono",
    baseSize: 16,
    scale: 1.25,
    lineHeightMode: "grid-4",
    enabledRoles: [
      "display",
      "heading",
      "title",
      "subhead",
      "body",
      "label",
      "caption",
      "code",
    ],
  });
  config.colors.profile = adapter === "alma" ? DEFAULT_COLOR_PROFILE : "perceptual";
  if (adapter === "alma")
    config.colors.sources = canonicalAlmaColorSources(config.colors.sources);
  else ensureColorSources(config, [["primary", "#4797FF", "Primary"]]);
  config.themes.aliases =
    adapter === "shadcn"
      ? structuredClone(shadcnThemeAliases)
      : canonicalThemeAliases(config.themes.aliases);
  config.themes.modules ??= { version: 1, code: { enabled: true } };
  config.themes.extended ??= { roles: [] };
  refreshAxes();
  applyAlmaBorderRelationships(config);
}
const carrierDefaults: Record<
  CarrierId | HmiDeviceType,
  {
    density: Density;
    spacing: number;
    sizing: number;
    baseSize: number;
    scale: number;
    control: number;
    icon: number;
    readability: number;
  }
> = {
  desktop: {
    density: "comfortable",
    spacing: 4,
    sizing: 16,
    baseSize: 16,
    scale: 1.25,
    control: 40,
    icon: 20,
    readability: 1,
  },
  mobile: {
    density: "comfortable",
    spacing: 4,
    sizing: 16,
    baseSize: 17,
    scale: 1.25,
    control: 44,
    icon: 24,
    readability: 1.05,
  },
  hmi: {
    density: "spacious",
    spacing: 6,
    sizing: 18,
    baseSize: 21,
    scale: 1.3,
    control: 48,
    icon: 28,
    readability: 1.1,
  },
  watch: {
    density: "compact",
    spacing: 4,
    sizing: 16,
    baseSize: 16,
    scale: 1.2,
    control: 44,
    icon: 24,
    readability: 1.05,
  },
  kiosk: {
    density: "spacious",
    spacing: 6,
    sizing: 18,
    baseSize: 21,
    scale: 1.3,
    control: 48,
    icon: 28,
    readability: 1.1,
  },
  automotive: {
    density: "spacious",
    spacing: 8,
    sizing: 20,
    baseSize: 21,
    scale: 1.333,
    control: 56,
    icon: 32,
    readability: 1.2,
  },
  tv: {
    density: "spacious",
    spacing: 8,
    sizing: 22,
    baseSize: 22,
    scale: 1.4,
    control: 64,
    icon: 36,
    readability: 1.3,
  },
};
/** Applies Alma carrier defaults. Every assigned value remains editable downstream. */
export function applyAlmaCarrierPreset(
  config: ThemeBuilderConfig,
  carrier: CarrierId,
  deviceType: HmiDeviceType = config.platform.deviceType ?? "kiosk",
  viewingDistance: ViewingDistance = config.platform.viewingDistance ??
    "30-50cm",
): void {
  config.platform.carrier = carrier;
  config.platform.deviceType = deviceType;
  config.platform.viewingDistance = viewingDistance;
  config.platform.target = carrier === "desktop" ? "desktop" : "web";
  config.platform.adapter = "alma";
  config.platform.starter = `${carrier}-${carrier === "hmi" ? deviceType : "alma"}`;
  const base = carrierDefaults[carrier === "hmi" ? deviceType : carrier],
    customCm = Math.max(20, config.platform.customViewingDistanceCm ?? 100),
    factor = distanceFactor(viewingDistance,customCm);
  const spacingBaseline = carrier === "hmi" ? 6 : 4,
    sizingBaseline = carrier === "hmi" ? 18 : 16;
  Object.assign(config.foundations, {
    profile:
      carrier === "hmi" ? "hmi" : carrier === "mobile" ? "ios" : "desktop",
    density: base.density,
    spacingBase: (base.spacing / spacingBaseline) * factor,
    sizingBase: (base.sizing / sizingBaseline) * factor,
    radiusBase: 8,
    strokeBase: 1,
    elevation: "soft",
  });
  config.platform.interaction.minTargetSize =
    carrier === "hmi"
      ? hmiSize(deviceType,viewingDistance,customCm)
      : carrier === "mobile"
        ? 44
        : 32;
  if (config.axes) {
    const platformMode =
      carrier === "hmi" ? "hmi" : carrier === "mobile" ? "mobile" : "desktop";
    config.axes.selection.platform = platformMode;
    config.axes.platform[platformMode].minTargetSize =
      config.platform.interaction.minTargetSize;
  }
  config.components.dimensions = defaultThemeDimensions(
    config.foundations.profile,
  );
  if (config.axes) {
    const familyMax: Record<string, number> = {
        spacing: 9,
        sizing: 8,
        radius: 5,
        strokeWidth: 4,
      },
      shift = (value: unknown, delta: -1 | 1): unknown =>
        typeof value === "string"
          ? value.replace(/^([^/]+)\/(\d+)$/, (_, family, raw) => {
              const slot = Number(raw),
                max = familyMax[family];
              return max === undefined || slot === 0
                ? value
                : `${family}/${clamp(slot + delta, 1, max)}`;
            })
          : value && typeof value === "object"
            ? Object.fromEntries(
                Object.entries(value).map(([key, nested]) => [
                  key,
                  shift(nested, delta),
                ]),
              )
            : value;
    config.axes.density.default = structuredClone(config.components.dimensions);
    config.axes.density.compact = shift(
      config.components.dimensions,
      -1,
    ) as ThemeDimensionConfig;
    config.axes.density.comfortable = shift(
      config.components.dimensions,
      1,
    ) as ThemeDimensionConfig;
    config.relationships = createArchetypeRelationships(
      config.axes.density,
      config.platform.cardContrast ?? -1,
      config.platform.cardBorderContrast ?? 0,
    );
  }
  Object.assign(config.typography, {
    presetId: "alma",
    calibration: {},
    model: "advanced-ds",
    baseSize: Math.round(base.baseSize * factor),
    scale: Math.round((base.scale + (factor - 1) * 0.25) * 1000) / 1000,
    lineHeightMode: factor > 1.1 ? "optical" : "grid-4",
    enabledRoles: [
      "display",
      "heading",
      "title",
      "subhead",
      "body",
      "label",
      "caption",
      "code",
    ],
  });
  config.colors.profile = DEFAULT_COLOR_PROFILE;
  config.colors.sources = canonicalAlmaColorSources(config.colors.sources);
  config.themes.states = [...ALMA_INTERACTION_STATES];
  config.themes.aliases = canonicalThemeAliases(config.themes.aliases);
  config.themes.modules ??= { version: 1, code: { enabled: true } };
  config.themes.extended ??= { roles: [] };
  config.themes.stateOverrides = {};
  config.themes.stateApplications = {};
  applyAlmaBorderRelationships(config);
}
function ensureColorSources(
  config: ThemeBuilderConfig,
  items: ReadonlyArray<readonly [string, string, string]>,
) {
  for (const [id, color, role] of items)
    if (!config.colors.sources.some((source) => source.id === id))
      config.colors.sources.push({
        id,
        name: id,
        hex: color,
        role,
      });
}
const defaultNeutralSeed = "#74767C";
const almaColorSourceDefaults = [
  ["accent", "#4797FF", "Accent"],
  ["action", defaultNeutralSeed, "Action"],
  ["neutral", defaultNeutralSeed, "Neutral"],
  ["danger", "#E5484D", "Danger"],
  ["success", "#30A46C", "Success"],
  ["warning", "#F5A524", "Warning"],
  ["info", "#2E90FA", "Info"],
] as const;
export function canonicalAlmaColorSources(
  sources: SourceColor[],
): SourceColor[] {
  const roleMap: Record<string, string> = {
      primary: "accent",
      secondary: "action",
      tertiary: "action",
      error: "danger",
    },
    migrated = new Map<string, SourceColor>(),
    custom: SourceColor[] = [];
  for (const source of sources) {
    const id = roleMap[source.id] ?? source.id,
      definition = almaColorSourceDefaults.find(
        ([canonical]) => canonical === id,
      );
    if (definition) {
      if (!migrated.has(id))
        migrated.set(id, {
          ...source,
          id,
          name: source.name || id,
          role: source.id === id && source.role ? source.role : definition[2],
        });
    } else custom.push({ ...source });
  }
  return [
    ...almaColorSourceDefaults.map(
      ([id, hex, role]) =>
        migrated.get(id) ?? {
          id,
          name: id,
          hex,
          role,
        },
    ),
    ...custom,
  ];
}
// Shared tone targets. Each owner resolves independently against its own contrast checks.
const contentRoles = [
  ["contrast", 950, 50],
  ["primary", 900, 100],
  ["secondary", 700, 300],
  ["tertiary", 550, 450],
  ["disabled", 400, 600],
  ["inverse", 50, 950],
] as const;

function contentAliases(): SemanticAlias[] {
  return (["text", "icon"] as const).flatMap(owner =>
    contentRoles.map(([role, light, dark]) => ({
      id: `${owner}/${role}/foreground`,
      label: `${owner === "text" ? "Text" : "Icon"} / ${role} / Foreground`,
      light: `neutral/${light}`,
      dark: `neutral/${dark}`,
      required: true,
    })),
  );
}

const contentDefaults = new Map(contentAliases().map(role => [role.id, role]));

// Older presets recorded individual stops, including repeated tones. Recompute
// generated modes from their targets and leave authored modes intact.
function contentSeed(alias: SemanticAlias): SemanticAlias {
  const seed = contentDefaults.get(alias.id);
  if (!seed) return alias;
  const result = { ...alias };
  for (const mode of ["light", "dark"] as const) {
    const origin = `${mode}Origin` as const;
    if (alias[origin] === "auto" || alias[origin] === "preset") {
      result[mode] = seed[mode];
      result[origin] = "auto";
    }
  }
  return result;
}

export function defaultAlmaCoreAliases(): SemanticAlias[] {
  const treatmentAliases = ALMA_TREATMENT_ROLES.flatMap((role) =>
    LEGACY_COLOR_TREATMENTS.flatMap((treatment) =>
      ["background", "foreground", "border"].map((channel) => {
        const light =
            channel === "foreground"
              ? interactiveForegroundSeed(role,treatment,"light")
              : interactiveBackgroundSeed(role,"light"),
          dark =
            channel === "foreground"
              ? interactiveForegroundSeed(role,treatment,"dark")
              : interactiveBackgroundSeed(role,"dark");
        return {
          id: `${ALMA_SURFACE_MODEL_ROOT}/intent/${role}/treatment/${treatment}/prominence/low/${channel}`,
          label: `Surface / ${role} / ${treatment} / Low / ${channel}`,
          light,
          dark,
          required: true,
          lightOrigin: "auto" as const,
          darkOrigin: "auto" as const,
        };
      }),
    ),
  );
  return [
    ...contentAliases(),
    ...treatmentAliases,
    {
      id: "accessibility/focus-ring/border",
      label: "Accessibility / Focus Ring / Border",
      light: "accent/550",
      dark: "accent/400",
      required: true,
    },
  ];
}

export function applyInteractiveRoleBase(
  aliases: SemanticAlias[],
  roleId: string,
  mode: ThemeMode,
  reference: string,
): void {
  for (const treatment of ALMA_COLOR_TREATMENTS)
    for (const channel of ["background", "border"] as const) {
      const legacy=canonicalSemanticPath(`${roleId}/${treatment}/${channel}`),low=legacy.replace('/prominence/high/','/prominence/low/');
      const alias=aliases.find(item=>canonicalSemanticPath(item.id)===low)??aliases.find(item=>canonicalSemanticPath(item.id)===legacy);
      if(alias){alias[mode]=reference;alias[`${mode}Origin`]="user"}
    }
}

const baseConfig = (): ThemeBuilderConfig => ({
  schemaVersion: 49,
  systemPresetId: "alma-default",
  settings: {
    persistLocalConfig: true,
    syncStyles: true,
    includeSemanticAxis: true,
  },
  platform: {
    target: "desktop",
    adapter: "alma",
    interaction: { minTargetSize: 32 },
    carrier: "desktop",
    deviceType: "kiosk",
    viewingDistance: "30-50cm",
    customViewingDistanceCm: 100,
    starter: "alma-default",
    previewMode: "light",
    widthClass: "expanded",
    heightClass: "expanded",
    contrast: "standard",
    dynamicType: "large",
    controlsBorderContrast: 0,
    cardContrast: -1,
    cardBorderContrast: 0,
    layoutBorderContrast: 1,
  },
  foundations: {
    values: {},
    profile: "desktop",
    density: "comfortable",
    spacingBase: 1,
    sizingBase: 1,
    radiusBase: 8,
    strokeBase: 1,
    elevation: "soft",
    alphaPreset: "full",
    alphaSteps: [0, 4, 8, 12, 16, 24, 32, 40, 48, 64, 72, 80, 88, 92, 96, 100],
  },
  typography: {
    presetId: "alma",
    model: "advanced-ds",
    sansFont: "Inter",
    displayFont: "Inter",
    headingFont: "Inter",
    monoFont: "IBM Plex Mono",
    baseSize: 16,
    scale: 1.25,
    lineHeightMode: "grid-4",
    enabledRoles: [
      "display",
      "heading",
      "title",
      "subhead",
      "body",
      "label",
      "caption",
      "code",
    ],
    weights: { regular: 400, medium: 500, semiBold: 600, bold: 700 },
    calibration: {},
  },
  colors: {
    profile: DEFAULT_COLOR_PROFILE,
    steps: [...EXTENDED_COLOR_STEPS],
    sources: [
      {
        id: "accent",
        name: "accent",
        hex: "#4797FF",
        role: "Accent",
      },
      {
        id: "action",
        name: "action",
        hex: defaultNeutralSeed,
        role: "Action",
      },
      {
        id: "neutral",
        name: "neutral",
        hex: defaultNeutralSeed,
        role: "Neutral",
      },
      {
        id: "danger",
        name: "danger",
        hex: "#E5484D",
        role: "Danger",
      },
      {
        id: "success",
        name: "success",
        hex: "#30A46C",
        role: "Success",
      },
      {
        id: "warning",
        name: "warning",
        hex: "#F5A524",
        role: "Warning",
      },
      {
        id: "info",
        name: "info",
        hex: "#2E90FA",
        role: "Info",
      },
    ],
  },
  products: [],
  opacity: createSemanticOpacity(40),
  components: {
    dimensions: defaultThemeDimensions("desktop"),
    enabled: ["button", "input", "slider", "progressbar"],
    overrides: [],
  },
  themes: {
    surfaceModel:defaultSurfaceModel(),
    aliases: canonicalThemeAliases([]),
    modules: { version: 1, code: { enabled: true } },
    extended: { roles: [] },
    states: [...ALMA_INTERACTION_STATES],
    statePattern: {
      strategy: "auto",
      hover: 1,
      focused: 1,
      pressed: 1,
      disabledOpacity: 38,
      toneOffsets: {...DEFAULT_SURFACE_STATE_TONES},
      treatmentPatterns: {subtle:defaultSurfaceTreatmentPattern('subtle')},
    },
    stateApplications: {},
    strictContrast: "off",
    transparency: { preset: "opaque", categoryRules: {}, overrides: {} },
  },
});

export const ALMA_DEFAULT_PRESET_VERSION = "4.4.0";
/** The generic schema factory remains independent of named consumer presets. */
export const defaultConfig = ():ThemeBuilderConfig=>{const config=baseConfig();initializeCardGeometry(config);return config};

function presetConfig(typographyPreset: TypographyPreset): ThemeBuilderConfig {
  const config = baseConfig();
  applyTypographyPreset(config, typographyPreset.id);
  config.axes = createThemeAxes(config.components.dimensions,config.foundations.profile);
  config.relationships = createArchetypeRelationships(
    config.axes.density,
    config.platform.cardContrast ?? -1,
    config.platform.cardBorderContrast ?? 0,
  );
  return config;
}
function systemPresetFromConfig(
  id: SystemPresetId,
  name: string,
  description: string,
  config: ThemeBuilderConfig,
): SystemPreset {
  initializeControlGeometry(config);
  initializeCardGeometry(config);
  config.axes = normalizeThemeAppearances(config.axes ?? createThemeAxes(config.components.dimensions,config.foundations.profile));
  config.axes.selection.platform =
    config.platform.carrier === "mobile"
      ? "mobile"
      : config.platform.carrier === "hmi"
        ? "hmi"
        : "desktop";
  config.axes.platform[config.axes.selection.platform].minTargetSize =
    config.platform.interaction.minTargetSize;
  config.relationships ??= createArchetypeRelationships(
    config.axes.density,
    config.platform.cardContrast ?? -1,
    config.platform.cardBorderContrast ?? 0,
  );
  const themes = config.themes;
  return {
    id,
    name,
    description,
    platform: structuredClone(config.platform),
    foundations: structuredClone(config.foundations),
    typography: structuredClone(config.typography),
    colors: structuredClone(config.colors),
    themes: structuredClone(themes),
    composition: config.composition ? structuredClone(config.composition) : undefined,
    components: structuredClone(config.components),
    opacity: withSurfaceRootOpacity(structuredClone(config.opacity)),
    axes: config.axes ? structuredClone(config.axes) : undefined,
    relationships: config.relationships
      ? structuredClone(config.relationships)
      : undefined,
  };
}
// Preset construction is isolated so the web editor can request summaries without
// bundling the preset generators and their migration rules.
function createSystemPresets() {
  const almaDefaultPresetConfig = {...presetConfig(typographyPresets[0]!),...structuredClone(almaDefaultSettings)} as unknown as ThemeBuilderConfig;
  for (const mode of ['light', 'dark'] as const) {
    almaDefaultPresetConfig.axes!.appearance[mode]!.backgrounds = defaultBackgrounds('alma');
  }
  almaDefaultPresetConfig.themes.strictContrast=getStrictContrastMode(almaDefaultPresetConfig.themes);
  delete almaDefaultPresetConfig.themes.enforceWcagAA;
  // The historical settings fixture calibrates High. Fresh presets calibrate Low;
  // this is separate from migration, which protects actual authored High values.
  const lowPresetPath=(path:string)=>path.startsWith(ALMA_SURFACE_MODEL_ROOT+'/')?canonicalSemanticPath(path).replace('/prominence/high/','/prominence/low/'):path;
  almaDefaultPresetConfig.themes.aliases=almaDefaultPresetConfig.themes.aliases.map(alias=>alias.id.startsWith(ALMA_SURFACE_MODEL_ROOT+'/')?{...alias,id:lowPresetPath(alias.id),exportId:lowPresetPath(alias.exportId??alias.id),semantic:resolveSemanticIdentity(lowPresetPath(alias.id)),lightOrigin:'auto',darkOrigin:'auto'}:alias);
  almaDefaultPresetConfig.themes.stateOverrides=Object.fromEntries(Object.entries(almaDefaultPresetConfig.themes.stateOverrides??{}).map(([path,value])=>[lowPresetPath(path),path.startsWith(ALMA_SURFACE_MODEL_ROOT+'/')?{...value,lightOrigin:value.lightOrigin??'auto',darkOrigin:value.darkOrigin??'auto'}:value]));
  almaDefaultPresetConfig.themes.surfaceModel=defaultSurfaceModel();
  almaDefaultPresetConfig.themes.statePattern.toneOffsets={...DEFAULT_SURFACE_STATE_TONES};
  almaDefaultPresetConfig.themes.statePattern.treatmentPatterns = {
    ...almaDefaultPresetConfig.themes.statePattern.treatmentPatterns,
    solid: defaultSurfaceTreatmentPattern('solid'),
    subtle: defaultSurfaceTreatmentPattern('subtle'),
  };
  almaDefaultPresetConfig.themes.aliases=canonicalThemeAliases(almaDefaultPresetConfig.themes.aliases);
  // The bundled calibration was recorded in the editor. Its saved choices are
  // defaults for new projects, even when the recording used manual controls.
  for (const row of [...almaDefaultPresetConfig.themes.aliases, ...Object.values(almaDefaultPresetConfig.themes.stateOverrides ?? {})]) {
    for (const mode of ["light", "dark"] as const) {
      if (row[`${mode}Origin`] === "user") row[`${mode}Origin`] = "preset";
    }
  }

  /** Older Alma drafts stored the entire bundled calibration as user edits.
   * Recognize that inventory as a group and keep any edited stops per mode. */
  function normalizeAlmaPresetOrigins(themes:ThemeBuilderConfig["themes"]){
    const preset = almaDefaultPresetConfig.themes;
    const aliases = new Map(themes.aliases.map(alias => [alias.id, alias]));
    const recorded = preset.aliases.filter(alias => alias.lightOrigin === "preset" && alias.darkOrigin === "preset");
    if (!recorded.every(alias => {
      const row = aliases.get(alias.id);
      return row?.lightOrigin === "user" && row.darkOrigin === "user";
    })) return;
    const restore = (row:Partial<SemanticAlias> | undefined, original:Partial<SemanticAlias>) => {
      if (!row) return;
      for (const mode of ["light","dark"] as const) {
        const origin = `${mode}Origin` as const;
        if (original[origin] === "preset" && row[origin] === "user" && row[mode] === original[mode]
          && row[`${mode}OpacityRef`] === original[`${mode}OpacityRef`]) row[origin] = "preset";
      }
    };
    for (const alias of recorded) restore(aliases.get(alias.id), alias);
    for (const [id, original] of Object.entries(preset.stateOverrides ?? {})) restore(themes.stateOverrides?.[id], original);
  }
  const modernIdePresetConfig = presetConfig(modernIdeTypography);
  modernIdePresetConfig.foundations.profile = "desktop-modern-ide";
  modernIdePresetConfig.foundations.alphaSteps.splice(7, 0, 38);
  modernIdePresetConfig.opacity = createSemanticOpacity();
  modernIdePresetConfig.components.dimensions.view = {
    shell: { padding: "spacing/4", radius: "radius/8" },
    primary: { radius: "radius/0" },
    secondary: { padding: "spacing/5", radius: "radius/7" },
  };
  for (const [index, size] of (["sm", "md", "lg"] as const).entries()) {
    const height = `sizing/${index + 6}` as GeometryReference,
      paddingInline = `spacing/${index + 6}` as GeometryReference,
      gap = `spacing/${index === 2 ? 7 : 6}` as GeometryReference;
    modernIdePresetConfig.components.dimensions.control[size] = {
      height,
      minHeight: height,
      minWidth: "sizing/wide",
      paddingInline,
      paddingBlock: index === 0 ? "spacing/5" : "spacing/6",
      gap,
      radius: "radius/3",
    };
    modernIdePresetConfig.components.dimensions.item[size] = {
      height,
      paddingInline,
      gap,
      radius: "radius/3",
    };
  }
  for (const [id, light, dark] of [
    ["canvas/background", "neutral/50", "neutral/950"],
    ["page/background", "neutral/25", "neutral/950"],
    ["sidebar/mode/default/background", "neutral/50", "neutral/900"],
  ]) {
    const alias = modernIdePresetConfig.themes.aliases.find(
      (token) => token.id === id,
    );
    if (alias) Object.assign(alias, { light, dark });
  }
  modernIdePresetConfig.components.dimensions.control.xl={height:"sizing/9",minHeight:"sizing/9",minWidth:"sizing/wide",paddingInline:"spacing/9",paddingBlock:"spacing/7",gap:"spacing/7",radius:"radius/3"};
  modernIdePresetConfig.axes = createThemeAxes(
    modernIdePresetConfig.components.dimensions,
    modernIdePresetConfig.foundations.profile,
  );
  modernIdePresetConfig.relationships = createArchetypeRelationships(
    modernIdePresetConfig.axes.density,
    -1,
    0,
  );
  const iosPresetConfig = baseConfig();
  applyFrameworkPreset(iosPresetConfig, "ios", "apple-hig");
  // Subsystem consumers share the same definitions as the system selector.
  // Geometry and opacity calibration follow the supplied architecture specification.
  // Unspecified seed colors and surface aliases retain Alma defaults.
  const modernIdePlatform = modernIdePresetConfig.platform;
  const modernIdeFoundations = modernIdePresetConfig.foundations;
  const modernIdeColors = modernIdePresetConfig.colors;
  const modernIdeThemeConfig = modernIdePresetConfig.themes;
  const modernIdeTheme = modernIdeThemeConfig;
  const modernIdePreset: SystemPreset = {
    id: "modern-ide",
    name: "Modern IDE",
    description:
      "Editable desktop starting point for IDEs, design tools, data tools and technical workbenches.",
    platform: modernIdePlatform,
    foundations: modernIdeFoundations,
    typography: modernIdePresetConfig.typography,
    colors: modernIdeColors,
    themes: modernIdeTheme,
    components: modernIdePresetConfig.components,
    opacity: modernIdePresetConfig.opacity,
    axes: modernIdePresetConfig.axes,
    relationships: modernIdePresetConfig.relationships,
  };
  const systemPresets: SystemPreset[] = [
    systemPresetFromConfig(
      "alma-default",
      "Alma Default",
      "Alma Default 2.1: supplied desktop calibration with directional Card geometry.",
      almaDefaultPresetConfig,
    ),
    modernIdePreset,
    systemPresetFromConfig(
      "ios",
      "iOS",
      "Apple HIG / SwiftUI system configuration.",
      iosPresetConfig,
    ),
  ];
  return {modernIdePlatform, modernIdeFoundations, modernIdeColors, modernIdeTheme, modernIdePreset, systemPresets, normalizeAlmaPresetOrigins};
}
export const {modernIdePlatform, modernIdeFoundations, modernIdeColors, modernIdeTheme, modernIdePreset, systemPresets, normalizeAlmaPresetOrigins} = /* @__PURE__ */ createSystemPresets();

export function applySystemPreset(
  config: ThemeBuilderConfig,
  presetId: SystemPresetId,
): void {
  const preset = systemPresets.find((item) => item.id === presetId);
  if (!preset) return;
  const previewMode = config.platform.previewMode;
  if (preset.platform)
    Object.assign(config.platform, structuredClone(preset.platform), {
      previewMode,
    });
  if (preset.foundations)
    Object.assign(config.foundations, structuredClone(preset.foundations));
  if (preset.typography)
    Object.assign(config.typography, structuredClone(preset.typography));
  if (preset.colors) config.colors = structuredClone(preset.colors);
  if (preset.themes)
    config.themes = { ...config.themes, ...structuredClone(preset.themes) };
  if (preset.components) config.components = structuredClone(preset.components);
  if (preset.opacity) config.opacity = structuredClone(preset.opacity);
  if (preset.axes) config.axes = structuredClone(preset.axes);
  if (preset.relationships)
    config.relationships = structuredClone(preset.relationships);
  config.composition = preset.composition ? structuredClone(preset.composition) : defaultCompositionConfig(config);
  config.systemPresetId = presetId;
  initializeControlGeometry(config);
  initializeCardGeometry(config);
  config.themes.surfaceModel??=defaultSurfaceModel();
  config.platform.starter = presetId;
  applyAlmaBorderRelationships(config);
}
