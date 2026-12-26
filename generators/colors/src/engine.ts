// Alma generation algorithms, copyright 2026 Misha Grebennikov; MIT licensed.
import type { SourceColor, ScaleProfile, GeneratorInputs, ColorToken, ColorRoleToken, AlphaColorToken, AlphaAlias } from "../../types.js";
import { distributedLightness } from './distribution.js';
import {resolveColorSteps} from "./stops.js";
import {argbFromHex,hexFromArgb,Hct} from "@material/material-color-utilities";
export const rgb = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

const hex = ({ r, g, b }: { r: number; g: number; b: number }) =>
  `#${[r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

const mix = (
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
  t: number,
) => ({
  r: a.r + (b.r - a.r) * t,
  g: a.g + (b.g - a.g) * t,
  b: a.b + (b.b - a.b) * t,
});

type Oklch = { l: number; c: number; h: number };

const srgbToLinear = (value: number) => {
  const channel = value / 255;
  return channel <= 0.04045
    ? channel / 12.92
    : Math.pow((channel + 0.055) / 1.055, 2.4);
};

const linearToSrgb = (value: number) =>
  255 *
  (value <= 0.0031308
    ? 12.92 * value
    : 1.055 * Math.pow(value, 1 / 2.4) - 0.055);

export function rgbToOklch(value: { r: number; g: number; b: number }): Oklch {
  const r = srgbToLinear(value.r),
    g = srgbToLinear(value.g),
    b = srgbToLinear(value.b),
    l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b),
    L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(a, bb), h: Math.atan2(bb, a) };
}

export interface OklchColorValue {
  colorSpace: "oklch";
  components: [number, number, number];
  alpha: number;
}

/** Serialize an existing sRGB color in OKLCH without regenerating its tone. */
export function hexToOklchColor(value: string): OklchColorValue {
  if (!/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(value)) {
    throw new Error(`Invalid sRGB color: ${value}`);
  }
  const { l, c, h } = rgbToOklch(rgb(value.slice(0, 7)));
  // CSS and DTCG use degrees, while the palette engine uses radians.
  const achromatic = c < 1e-7;
  const lightness = l > 1 - 1e-7 ? 1 : Number(clamp(l, 0, 1).toFixed(8));
  const chroma = achromatic ? 0 : Number(c.toFixed(8));
  const hue = achromatic ? 0 : Number(((h * 180 / Math.PI + 360) % 360).toFixed(6)) % 360;
  return {
    colorSpace: "oklch",
    components: [lightness, chroma, hue],
    alpha: value.length === 9 ? parseInt(value.slice(7), 16) / 255 : 1,
  };
}

export function hexToOklchCss(value: string): string {
  const { components, alpha } = hexToOklchColor(value);
  return `oklch(${components.join(" ")}${alpha < 1 ? ` / ${alpha}` : ""})`;
}

function rawOklchRgb({ l, c, h }: Oklch) {
  const a = c * Math.cos(h),
    b = c * Math.sin(h),
    ll = Math.pow(l + 0.3963377774 * a + 0.2158037573 * b, 3),
    m = Math.pow(l - 0.1055613458 * a - 0.0638541728 * b, 3),
    s = Math.pow(l - 0.0894841775 * a - 1.291485548 * b, 3);
  return {
    r: linearToSrgb(4.0767416621 * ll - 3.3077115913 * m + 0.2309699292 * s),
    g: linearToSrgb(-1.2684380046 * ll + 2.6097574011 * m - 0.3413193965 * s),
    b: linearToSrgb(-0.0041960863 * ll - 0.7034186147 * m + 1.707614701 * s),
  };
}

function oklchHex(value: Oklch): string {
  let low = 0,
    high = value.c,
    result = rawOklchRgb(value);
  const inGamut = (color: { r: number; g: number; b: number }) =>
    Object.values(color).every((channel) => channel >= 0 && channel <= 255);
  if (!inGamut(result))
    for (let i = 0; i < 16; i++) {
      const c = (low + high) / 2,
        color = rawOklchRgb({ ...value, c });
      if (inGamut(color)) {
        low = c;
        result = color;
      } else high = c;
    }
  return hex(result);
}

export function compositeColor(
  foreground: string,
  alpha: number,
  background: string,
): string {
  return hex(mix(rgb(background), rgb(foreground), clamp(alpha, 0, 1)));
}

export function rgbaCss(value: string, alpha: number): string {
  const color = rgb(value);
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${clamp(alpha, 0, 1)})`;
}

/** CSG runtime-compatible tone curve: curves t, then mixes sRGB with white/black. */
export function generatedColorAtStep(
  source: SourceColor,
  profile: ScaleProfile,
  step: number,
): string {
  if (source.distribution) {
    const {distribution, hex: seedHex} = source;
    if (profile !== 'oklch' && profile !== 'hct') throw Error('Distribution requires HCT or OKLCH');
    const hct = profile === 'hct' ? Hct.fromInt(argbFromHex(seedHex)) : undefined;
    const oklch = rgbToOklch(rgb(seedHex));
    const lightness = distributedLightness(step, hct ? hct.tone / 100 : oklch.l, distribution);
    if (step === 500) return seedHex.toUpperCase();
    if (step === 0 || step === 1000) return step === 0 ? '#FFFFFF' : '#000000';
    if (hct) return hexFromArgb(Hct.from(hct.hue, hct.chroma, lightness * 100).toInt()).toUpperCase();
    return oklchHex({l:lightness, c:oklch.c * Math.pow(Math.sin(Math.PI * step / 1000), .7), h:oklch.h});
  }
  // Every palette has true light and dark endpoints, independent of its seed and curve.
  if (step === 0) return "#FFFFFF";
  if (step === 1000) return "#000000";
  // Material Color Utilities solves HCT hue/chroma/tone in the sRGB gamut.
  // Alma uses the same white-to-black scale and keeps the authored seed at 500.
  if (profile === "hct") {
    if (step === 500) return source.hex.toUpperCase();
    const seed = Hct.fromInt(argbFromHex(source.hex));
    const tone = step < 500
      ? 100 + (seed.tone - 100) * (step / 500)
      : seed.tone * ((1000 - step) / 500);
    return hexFromArgb(Hct.from(seed.hue, seed.chroma, tone).toInt()).toUpperCase();
  }
  const baseRgb = rgb(source.hex),
    baseOklch = rgbToOklch(baseRgb),
    curve = (u: number) =>
      profile === "linear"
        ? u
        : (() => {
            const p = profile === "material" ? 1.5 : 1.25,
              bias = profile === "material" ? -0.015 : 0,
              c = u - 0.5,
              d = c < 0 ? -1 : 1;
            return clamp(
              0.5 + d * Math.pow(Math.abs(c) / 0.5, p) * 0.5 + bias,
              0,
              1,
            );
          })();
  if (profile === "material") {
    const position = step / 1000,
      targetL = 0.99 - position * 0.92,
      chromaFactor = Math.pow(Math.sin(Math.PI * position), 0.55);
    return oklchHex({
      l: clamp(targetL, 0.04, 0.99),
      c: baseOklch.c * chromaFactor,
      h: baseOklch.h,
    });
  }
  if (profile === "oklch") {
    if (step === 500) return hex(baseRgb);
    const position = step / 1000,
      targetL =
        step < 500
          ? 0.985 + (baseOklch.l - 0.985) * (step / 500)
          : baseOklch.l + (0.12 - baseOklch.l) * ((step - 500) / 500),
      chromaFactor = Math.pow(Math.sin(Math.PI * position), 0.7);
    return oklchHex({
      l: clamp(targetL, 0.02, 0.99),
      c: baseOklch.c * chromaFactor,
      h: baseOklch.h,
    });
  }
  const t = curve(step / 1000),
    mixed =
      t < 0.5
        ? mix(baseRgb, { r: 255, g: 255, b: 255 }, (0.5 - t) / 0.5)
        : mix(baseRgb, { r: 0, g: 0, b: 0 }, (t - 0.5) / 0.5);
  return hex(mixed);
}

export function colorPrimitiveName(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "-");
}

export function generateColors(
  config: GeneratorInputs["colors"],
): ColorToken[] {
  const steps = resolveColorSteps(config);
  const palettes = new Map<string, SourceColor>();
  for (const source of config.sources) {
    if (!/^#[0-9a-f]{6}$/i.test(source.hex)) continue;
    const name = colorPrimitiveName(source.name);
    if (!palettes.has(name)) palettes.set(name, source);
  }
  return [...palettes].flatMap(([name, source]) =>
    steps.map((step) => ({
      id: `${source.id}/${step}`,
      name: `${name}/${step}`,
      step,
      hex: generatedColorAtStep({...source,distribution:source.distribution ?? config.distribution}, source.algorithm ?? config.profile, step),
    })),
  );
}

/** Role palettes are aliases over seed-derived primitives, never another color implementation. */
export function generateColorRoles(
  config: GeneratorInputs["colors"],
  colors: ColorToken[],
): ColorRoleToken[] {
  const result = new Map<string, ColorRoleToken>();
  const steps = new Set(resolveColorSteps(config));
  for (const source of config.sources) {
    const role = cleanRolePath(source.role),
      sourceColors = colors.filter(
        (token) =>
          token.name === `${colorPrimitiveName(source.name)}/${token.step}` &&
          steps.has(token.step),
      );
    if (!role) continue;
    for (const color of sourceColors) {
      const name = `${role}/${color.step}`;
      result.set(name, {
        id: `${source.id}/role/${color.step}`,
        name,
        step: color.step,
        hex: color.hex,
        sourceRef: color.name,
      });
    }
  }
  return [...result.values()];
}

export function generateAlphaColors(
  theme: AlphaAlias[],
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

const cleanRolePath = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, "-")
    .replace(/\/+|\.+/g, "/")
    .replace(/^\/|\/$/g, "");

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
