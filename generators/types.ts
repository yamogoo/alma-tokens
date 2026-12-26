// Shared input/output contracts for the standalone generators.
export type ColorScaleProfile = "standard" | "extended";
export type Density = "compact" | "comfortable" | "spacious";

export type ScaleProfile = "linear" | "perceptual" | "oklch" | "material" | "hct";

export type FoundationProfileId =
  | "web"
  | "desktop"
  | "android-material3"
  | "ios"
  | "hmi"
  | "desktop-modern-ide";

export type TypographyModelId = "advanced-ds" | "material3" | "apple-hig";

export type TypographyPresetId = "alma" | "modern-ide";

export interface ColorScaleDistribution {
  type: "linear" | "power";
  exponent?: number;
  reverse?: boolean;
  min?: number;
  max?: number;
}

export interface SourceColor {
  distribution?: ColorScaleDistribution;
  algorithm?: ScaleProfile;
  id: string;
  name: string;
  hex: string;
  role: string;
  /** @deprecated Legacy per-seed scale. Use colors.steps. */
  scale?: ColorScaleProfile;
}

export interface ColorToken {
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
    GeneratorInputs["typography"],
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

/** Temporary legacy alpha materialization for compatibility validation. Never a canonical token owner. */
export interface AlphaColorToken {
  id: string;
  name: string;
  colorRef: string;
  opacityRef: string;
  rawOpacityRef?: string;
  /** @deprecated compatibility alias */ alphaRef?: string;
}
export interface AlphaAlias { light:string; dark:string; lightAlphaRef?:string; darkAlphaRef?:string; lightMaterialized?:string; darkMaterialized?:string; lightOpacityRef?:string; darkOpacityRef?:string }
export interface GeneratorInputs {
colors: {
    distribution?: ColorScaleDistribution;
    profile: ScaleProfile;
    /** Shared tone stops for every seed color. Legacy inputs may omit this field. */
    steps?: number[];
    /** @deprecated v30 migration input */ step?: 50 | 100;
    sources: SourceColor[];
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
}
export type ColorConfig = GeneratorInputs["colors"];
export type TypographyConfig = GeneratorInputs["typography"];
export type FoundationConfig = GeneratorInputs["foundations"];
