import type {
  CompositionGapSize,
  GeometryReference,
  GeometrySize,
  ThemeDimensionConfig,
} from "./domain";
import { STANDARD_COLOR_STEPS, moveScaleStep } from "./colorScales";

export type RelationshipOffset = -2 | -1 | 0 | 1 | 2;
export type RelationshipDensity = "compact" | "default" | "comfortable";
export type ArchetypeDomain = "layout" | "content" | "system";

/** Guidance only: local archetype tiers never propagate automatically to children. */
export const SCALE_HARMONY_MATRIX = {
  sm: ["sm"],
  md: ["sm", "md"],
  lg: ["md", "lg"],
} as const;
export const SIZE_AWARE_ARCHETYPES = [
  "control","item","icon","indicator","thumb","thumbnail","track",
] as const;

export const ARCHETYPE_TAXONOMY = {
  layout: {
    surfaces: ["canvas", "page", "sidebar", "panel", "modal"],
    composition: ["view"],
  },
  content: [
    "card",
    "message",
    "popover",
    "tooltip",
    "item",
    "track",
    "control",
    "icon",
    "indicator",
    "thumb",
    "thumbnail",
  ],
  system: [
    "text",
    "separator",
    "scrollbar",
    "caret",
    "highlight",
    "accessibility",
    "elevation",
  ],
} as const;

export interface LayoutBaseRelation {
  paddingInline: GeometryReference;
  paddingBlock: GeometryReference;
  radius: GeometryReference;
}
export interface LayoutArchetypeRelation {
  paddingInlineOffset: RelationshipOffset;
  paddingBlockOffset: RelationshipOffset;
  radiusOffset: RelationshipOffset;
}
export interface SidebarRelation extends LayoutArchetypeRelation {
  isRounded: boolean;
  isElevated: boolean;
  marginInline: GeometryReference;
  marginBlock: GeometryReference;
}
export interface PanelRelation extends LayoutArchetypeRelation {
  paddingInlineEndOffset: RelationshipOffset;
}
/** Compatibility recipe calibration; excluded from the v38 semantic geometry contract. */
export interface LayoutDensityRelations {
  base: Record<GeometrySize, LayoutBaseRelation>;
  sidebar: {mode:{default: SidebarRelation}};
  panel: Record<GeometrySize, PanelRelation>;
  modal: Record<GeometrySize, LayoutArchetypeRelation>;
  composition: {
    stack: Record<CompositionGapSize, { gap: GeometryReference }>;
    inline: Record<CompositionGapSize, { gap: GeometryReference }>;
  };
}
export type Polarity = "default" | "inverse";
export interface PolarityAnchors {
  default: { light: string; dark: string };
  inverse: { light: string; dark: string };
}
export interface ContentRelations {
  card: {
    contentNeutralBase: { light: string; dark: string };
    solidToneOffset: RelationshipOffset;
    borderToneOffset: RelationshipOffset;
  };
  popover: {
    surfaceAnchors: PolarityAnchors;
    panelToneOffset?: RelationshipOffset;
  };
}
export interface ArchetypeRelationships {
  layout: Record<RelationshipDensity, LayoutDensityRelations>;
  content: ContentRelations;
}
export interface RelationResolution {
  reference: GeometryReference;
  requestedIndex: number;
  resolvedIndex: number;
  clamped: boolean;
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const indexOf = (reference: string) => Number(reference.split("/").at(-1));
const offsetOf = (reference: string, base: string): RelationshipOffset =>
  Math.max(
    -2,
    Math.min(2, indexOf(reference) - indexOf(base)),
  ) as RelationshipOffset;
const relation = (
  reference: GeometryReference,
  offset: number,
  min = 0,
  max = 9,
): RelationResolution => {
  const [family] = reference.split("/"),
    requestedIndex = indexOf(reference) + offset,
    resolvedIndex = Math.max(min, Math.min(max, requestedIndex));
  return {
    reference: `${family}/${resolvedIndex}` as GeometryReference,
    requestedIndex,
    resolvedIndex,
    clamped: requestedIndex !== resolvedIndex,
  };
};

export const resolveSpacingRelation = (
  reference: GeometryReference,
  offset: RelationshipOffset,
) => relation(reference, offset, 0, 9);
export const resolveRadiusRelation = (
  reference: GeometryReference,
  offset: RelationshipOffset,
) => relation(reference, offset, 0, 5);
export const resolveToneRelation = (
  reference: string,
  offset: RelationshipOffset,
  availableSteps: readonly number[] = STANDARD_COLOR_STEPS,
) => {
  const [family] = reference.split("/"),
    current = Number(reference.split("/").at(-1)),
    resolved = moveScaleStep(current, offset, availableSteps),
    requestedIndex = availableSteps.indexOf(current) + offset,
    resolvedIndex = availableSteps.indexOf(resolved);
  return {
    reference: `${family}/${resolved}`,
    requestedIndex,
    resolvedIndex,
    clamped: requestedIndex !== resolvedIndex,
  };
};
export function resolveFigmaFocusRingRadius(
  radiusReference: GeometryReference,
  offsetReference: GeometryReference,
  values: Map<string, number>,
): number | GeometryReference | undefined {
  if (radiusReference === "radius/full") return radiusReference;
  const radius = values.get(radiusReference),
    offset = values.get(offsetReference);
  return radius === undefined || offset === undefined
    ? undefined
    : radius + offset;
}

export function createArchetypeRelationships(
  density: Record<RelationshipDensity, ThemeDimensionConfig>,
  cardContrast = -1,
  cardBorderContrast = 0,
): ArchetypeRelationships {
  const layout = Object.fromEntries(
    (Object.keys(density) as RelationshipDensity[]).map((mode) => {
      const dimensions = density[mode],
        base = Object.fromEntries(
          (["sm", "md", "lg"] as const).map((size) => [
            size,
            {
              paddingInline: dimensions.panel[size].paddingInlineStart,
              paddingBlock: dimensions.panel[size].paddingBlock,
              radius: dimensions.panel[size].radius,
            },
          ]),
        ) as Record<GeometrySize, LayoutBaseRelation>;
      const sidebar = {mode:{default:{
        paddingInlineOffset: offsetOf(dimensions.sidebar.mode.default.paddingInline,base.md.paddingInline),
        paddingBlockOffset:0,
        radiusOffset:offsetOf(dimensions.sidebar.mode.default.radius,base.md.radius),
        isRounded:indexOf(dimensions.sidebar.mode.default.radius)>0,
        isElevated:false,marginInline:"spacing/0" as GeometryReference,marginBlock:"spacing/0" as GeometryReference,
      }}};
      const panel = Object.fromEntries(
        (["sm", "md", "lg"] as const).map((size) => [
          size,
          {
            paddingInlineOffset: offsetOf(
              dimensions.panel[size].paddingInlineStart,
              base[size].paddingInline,
            ),
            paddingInlineEndOffset: offsetOf(
              dimensions.panel[size].paddingInlineEnd,
              base[size].paddingInline,
            ),
            paddingBlockOffset: offsetOf(
              dimensions.panel[size].paddingBlock,
              base[size].paddingBlock,
            ),
            radiusOffset: offsetOf(
              dimensions.panel[size].radius,
              base[size].radius,
            ),
          },
        ]),
      ) as Record<GeometrySize, PanelRelation>;
      const modal = Object.fromEntries(
        (["sm", "md", "lg"] as const).map((size) => [
          size,
          {
            paddingInlineOffset: offsetOf(
              dimensions.modal[size].padding,
              base[size].paddingInline,
            ),
            paddingBlockOffset: offsetOf(
              dimensions.modal[size].padding,
              base[size].paddingBlock,
            ),
            radiusOffset: offsetOf(
              dimensions.modal[size].radius,
              base[size].radius,
            ),
          },
        ]),
      ) as Record<GeometrySize, LayoutArchetypeRelation>;
      const composition = {
        stack: clone(dimensions.stack),
        inline: clone(dimensions.inline),
      };
      return [mode, { base, sidebar, panel, modal, composition }];
    }),
  ) as Record<RelationshipDensity, LayoutDensityRelations>;
  return {
    layout,
    content: {
      card: {
        contentNeutralBase: { light: "neutral/500", dark: "neutral/500" },
        solidToneOffset: Math.max(
          -1,
          Math.min(1, cardContrast),
        ) as RelationshipOffset,
        borderToneOffset: Math.max(
          -1,
          Math.min(1, cardBorderContrast),
        ) as RelationshipOffset,
      },
      popover: {
        surfaceAnchors: {
          default: { light: "neutral/50", dark: "neutral/950" },
          inverse: { light: "neutral/900", dark: "neutral/100" },
        },
        panelToneOffset: 1,
      },
    },
  };
}

export function resolveLayoutRelationships(
  source: ThemeDimensionConfig,
  relationships: ArchetypeRelationships,
  density: RelationshipDensity,
): ThemeDimensionConfig {
  const result = clone(source),
    layout = relationships.layout[density];
  for (const size of ["sm", "md", "lg"] as const) {
    const base = layout.base[size],
      sidebar = layout.sidebar.mode.default,
      panel = layout.panel[size],
      modal = layout.modal[size];
    result.stack[size].gap = layout.composition.stack[size].gap;
    result.inline[size].gap = layout.composition.inline[size].gap;
    if(size==="md"){
      result.sidebar.mode.default.paddingInline=resolveSpacingRelation(base.paddingInline,sidebar.paddingInlineOffset).reference;
      result.sidebar.mode.default.radius=sidebar.isRounded?resolveRadiusRelation(base.radius,sidebar.radiusOffset).reference:"radius/0";
    }
    result.panel[size].paddingInlineStart = resolveSpacingRelation(
      base.paddingInline,
      panel.paddingInlineOffset,
    ).reference;
    result.panel[size].paddingInlineEnd = resolveSpacingRelation(
      base.paddingInline,
      panel.paddingInlineEndOffset,
    ).reference;
    result.panel[size].paddingBlock = resolveSpacingRelation(
      base.paddingBlock,
      panel.paddingBlockOffset,
    ).reference;
    result.panel[size].radius = resolveRadiusRelation(
      base.radius,
      panel.radiusOffset,
    ).reference;
    result.modal[size].padding = resolveSpacingRelation(
      base.paddingInline,
      modal.paddingInlineOffset,
    ).reference;
    result.modal[size].radius = resolveRadiusRelation(
      base.radius,
      modal.radiusOffset,
    ).reference;
  }
  return result;
}

export function relationshipWarnings(
  relationships: ArchetypeRelationships,
  density: RelationshipDensity,
): Array<{ id: string; message: string }> {
  const warnings: Array<{ id: string; message: string }> = [],
    layout = relationships.layout[density];
  for (const size of ["sm", "md", "lg"] as const) {
    const base = layout.base[size];
    for (const [name, item] of Object.entries({
      ...(size==="md"?{sidebar:layout.sidebar.mode.default}:{}),
      panel: layout.panel[size],
      modal: layout.modal[size],
    }))
      for (const [property, offset] of Object.entries(item)) {
        if (!property.endsWith("Offset") || typeof offset !== "number")
          continue;
        const resolution = property.includes("radius")
          ? resolveRadiusRelation(base.radius, offset as RelationshipOffset)
          : resolveSpacingRelation(
              property.includes("paddingBlock")
                ? base.paddingBlock
                : base.paddingInline,
              offset as RelationshipOffset,
            );
        if (resolution.clamped)
          warnings.push({
            id: `clamped-${density}-${name}-${size}-${property}`,
            message: `${name}.${size}.${property} clamps ${resolution.requestedIndex} to ${resolution.resolvedIndex}.`,
          });
      }
  }
  const valid = (value: string, family: string) =>
    new RegExp(`^${family}\\/\\d+$`).test(value);
  for (const size of ["sm", "md", "lg"] as const) {
    const base = layout.base[size],
      sidebar = layout.sidebar.mode.default;
    for (const [property, value, family] of [
      ["paddingInline", base.paddingInline, "spacing"],
      ["paddingBlock", base.paddingBlock, "spacing"],
      ["radius", base.radius, "radius"],
      ["marginInline", sidebar.marginInline, "spacing"],
      ["marginBlock", sidebar.marginBlock, "spacing"],
    ] as const)
      if (!valid(value, family))
        warnings.push({
          id: `invalid-${density}-${size}-${property}`,
          message: `${size}.${property} must reference an existing ${family} foundation.`,
        });
    // Panel and Sidebar are independent owners. No containment relationship is
    // declared here, so comparing their radii would invent component anatomy.

  }
  return warnings;
}
