// Alma generation algorithms, copyright 2026 Misha Grebennikov; MIT licensed.
import {semanticMetrics} from './semantic.js'
import type { GeneratorInputs, TypographyRow, TypographyCalibration, TypographyPreset } from "../../types.js";
/** TE boundary remains config -> derived rows. Weight rows retain foundation alias paths. */
const advancedTypographyRoles = [
  "display",
  "heading",
  "title",
  "subhead",
  "body",
  "label",
  "caption",
  "code",
];

/** Quarks is evidence for this product-neutral professional-tool calibration. */
const modernIdeMetrics: Array<
  [string, string, number, number, number, number]
> = [
  ["display", "lg", 59, 72, -0.02, 700],
  ["display", "md", 46, 56, -0.02, 700],
  ["display", "sm", 35, 44, -0.02, 700],
  ["heading", "lg", 46, 56, -0.02, 700],
  ["heading", "md", 35, 44, -0.02, 700],
  ["heading", "sm", 27, 36, -0.02, 700],
  ["title", "lg", 32, 44, 0.2, 400],
  ["title", "md", 22, 32, 0.2, 400],
  ["title", "sm", 18, 26, 0.2, 400],
  ["subhead", "sm", 11, 16, 2.36, 400],
  ["body", "lg", 16, 24, 0.2, 400],
  ["body", "md", 14, 23, 0.2, 400],
  ["body", "sm", 13, 20, 0.2, 400],
  ["label", "lg", 17, 25, 0.2, 400],
  ["label", "md", 15, 23, 0.2, 400],
  ["label", "sm", 12, 20, 0, 400],
  ["caption", "lg", 16, 24, 0, 400],
  ["caption", "md", 12, 20, 0, 400],
  ["caption", "sm", 10, 16, 0, 400],
  ["code", "lg", 15, 23, 0.2, 400],
  ["code", "md", 14, 21, 0.2, 400],
  ["code", "sm", 11, 18, 0.2, 400],
];

export const modernIdeTypography: TypographyPreset = {
  id: "modern-ide",
  name: "Modern IDE / Typography",
  defaults: {
    model: "advanced-ds",
    sansFont: "Geist",
    displayFont: "Geist",
    headingFont: "Geist",
    monoFont: "Geist Mono",
    baseSize: 16,
    scale: 1.3,
    lineHeightMode: "grid-4",
    enabledRoles: [...advancedTypographyRoles],
    weights: { regular: 400, medium: 500, semiBold: 600, bold: 700 },
  },
  calibration: Object.fromEntries(
    modernIdeMetrics.map(
      ([role, size, fontSize, lineHeight, letterSpacing, fontWeight]) => [
        `${role}-${size}`,
        { fontSize, lineHeight, letterSpacing, fontWeight },
      ],
    ),
  ) as Record<string, TypographyCalibration>,
};

export const typographyPresets: TypographyPreset[] = [
  {
    id: "alma",
    name: "Alma",
    defaults: {
      model: "advanced-ds",
      sansFont: "Inter",
      displayFont: "Inter",
      headingFont: "Inter",
      monoFont: "IBM Plex Mono",
      baseSize: 16,
      scale: 1.25,
      lineHeightMode: "grid-4",
      enabledRoles: [...advancedTypographyRoles],
      weights: { regular: 400, medium: 500, semiBold: 600, bold: 700 },
    },
  },
  modernIdeTypography,
];

const typographyDecoration = () => ({
  textTransform: "none" as const,
  textDecoration: "none" as const,
});

const weightAliasFor = (weight: number, weights: Record<string, number>) => {
  const exact = Object.entries(weights).find(
    ([, value]) => value === weight,
  )?.[0];
  if (exact) return `weight/${exact}`;
  const fallback =
    weight >= 700
      ? "bold"
      : weight >= 600
        ? "semiBold"
        : weight >= 500
          ? "medium"
          : "regular";
  return `weight/${fallback}`;
};

export function generateTypography(
  c: GeneratorInputs["typography"],
): TypographyRow[] {
  let rows: TypographyRow[];
  if (c.model === "material3")
    rows = metricTypography(c, [
      ["display", "lg", 57, 64, 400, 0],
      ["display", "md", 45, 52, 400, 0],
      ["display", "sm", 36, 44, 400, 0],
      ["heading", "lg", 32, 40, 400, 0],
      ["heading", "md", 28, 36, 400, 0],
      ["heading", "sm", 24, 32, 400, 0],
      ["title", "lg", 22, 28, 400, 0],
      ["title", "md", 16, 24, 500, 0.15],
      ["title", "sm", 14, 20, 500, 0.1],
      ["body", "lg", 16, 24, 400, 0.5],
      ["body", "md", 14, 20, 400, 0.25],
      ["body", "sm", 12, 16, 400, 0.4],
      ["label", "lg", 14, 20, 500, 0.1],
      ["label", "md", 12, 16, 500, 0.5],
      ["label", "sm", 11, 16, 500, 0.5],
    ]);
  else if (c.model === "apple-hig") rows = appleTypography(c);
  else {
    const roles = advancedTypographyRoles.filter((r) =>
      c.enabledRoles.includes(r),
    );
    const offsets: Record<string, number> = {
      display: 4,
      heading: 3,
      title: 2,
      subhead: -0.5,
      body: 0,
      label: 0,
      caption: -1,
      code: -1,
    };
    const sizeStep: Record<string, number> = { sm: -1, md: 0, lg: 1 };
    rows = roles.flatMap((role) =>
      (role === "subhead" ? ["sm"] : ["lg", "md", "sm"]).map((size) => {
        const step = offsets[role] + sizeStep[size],
          fs = Math.round(c.baseSize * Math.pow(c.scale, step));
        const ratio = ["display", "heading"].includes(role)
            ? 1.2
            : role === "body"
              ? 1.5
              : role === "subhead"
                ? 1.3
                : 1.35,
          weightKey = ["display", "heading"].includes(role)
            ? "bold"
            : role === "label"
              ? "medium"
              : "regular",
          fontWeight = c.weights[weightKey] ?? 400;
        const raw = fs * ratio,
          grid =
            c.lineHeightMode === "grid-8"
              ? 8
              : c.lineHeightMode === "grid-4"
                ? 4
                : 0;
        return {
          id: `${role}-${size}`,
          role,
          size,
          fontFamily:
            role === "code"
              ? c.monoFont
              : role === "display"
                ? c.displayFont
                : role === "heading"
                  ? (c.headingFont ?? c.sansFont)
                  : c.sansFont,
          fontSize: fs,
          lineHeight: grid ? Math.ceil(raw / grid) * grid : Math.round(raw),
          fontWeight,
          weightAlias: `weight/${weightKey}`,
          letterSpacing: role === "subhead"
            ? Number((fs * 3 / 14).toFixed(2))
            : ["display", "heading"].includes(role) ? -0.02 : 0,
          ...typographyDecoration(),
        };
      }),
    );
  }
  if(c.semanticScale===1)rows=semanticMetrics(c,rows)
  return rows.map((row) => {
    const override = c.calibration?.[row.id];
    if (!override) return row;
    const fontWeight = override.fontWeight ?? row.fontWeight;
    return {
      ...row,
      ...override,
      ...(c.semanticScale===1?{id:row.id,role:row.role,size:row.size}:{}),
      fontWeight,
      weightAlias: weightAliasFor(fontWeight, c.weights),
      ...typographyDecoration(),
    };
  });
}

type MetricTuple = [string, string, number, number, number, number];

function metricTypography(
  c: GeneratorInputs["typography"],
  rows: MetricTuple[],
): TypographyRow[] {
  return rows.map(
    ([role, size, fontSize, lineHeight, fontWeight, letterSpacing]) => ({
      id: `${role}-${size}`,
      role,
      size,
      fontFamily:
        role === "code"
          ? c.monoFont
          : role === "display"
            ? c.displayFont
            : role === "heading"
              ? (c.headingFont ?? c.sansFont)
              : c.sansFont,
      fontSize,
      lineHeight,
      fontWeight,
      weightAlias: weightAliasFor(fontWeight, c.weights),
      letterSpacing,
      ...typographyDecoration(),
    }),
  );
}

function appleTypography(c: GeneratorInputs["typography"]): TypographyRow[] {
  const rows: Array<[string, number, number, number]> = [
    ["largeTitle", 34, 41, 400],
    ["title", 28, 34, 400],
    ["title2", 22, 28, 400],
    ["title3", 20, 25, 400],
    ["headline", 17, 22, 600],
    ["subheadline", 15, 20, 400],
    ["body", 17, 22, 400],
    ["callout", 16, 21, 400],
    ["footnote", 13, 18, 400],
    ["caption", 12, 16, 400],
    ["caption2", 11, 13, 400],
  ];
  return rows.map(([id, fontSize, lineHeight, fontWeight]) => ({
    id,
    role: id,
    size: "semantic",
    fontFamily: id === "largeTitle" ? c.displayFont : c.sansFont,
    fontSize,
    lineHeight,
    fontWeight,
    weightAlias: weightAliasFor(fontWeight, c.weights),
    letterSpacing: 0,
    ...typographyDecoration(),
  }));
}
