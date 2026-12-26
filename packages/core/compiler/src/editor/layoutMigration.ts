import { retiredGeometry, hasRetiredNamespace } from "../layoutMigration";
import { canonicalSemanticPath } from "../semanticPath";
import {
  viewTokens,
  compositionRecipes,
  type ViewReference,
} from "./composition";
import { generateAlmaFoundations } from "@alma-tokens/foundations";
import type { ThemeBuilderConfig } from "./domain";
import type { ComponentToken } from "./tokenArchitecture";

/** Retired inputs are resolved once. Ambiguous authored data stays in the migration archive. */
export function migrateLayoutGeometry(config: ThemeBuilderConfig): void {
  const foundation = new Map(
    generateAlmaFoundations({
      ...config.foundations,
      platform:
        config.foundations.profile === "ios"
          ? "mobile"
          : (config.foundations.profile ?? "web"),
    }).map((token) => [
      token.name,
      config.foundations.values?.[token.name] ?? Number(token.value),
    ]),
  );
  const view = viewTokens(config),
    recipes = new Set(compositionRecipes(config).map((recipe) => recipe.owner));
  const read = (model: unknown, path: string[]) =>
    path.reduce<unknown>(
      (value, key) =>
        value && typeof value === "object"
          ? (value as Record<string, unknown>)[key]
          : undefined,
      model,
    );
  const errors = (path: string, message: string) => {
    const id = `geometry-migration-${path}`;
    config.migrationIssues ??= [];
    if (!config.migrationIssues.some((issue) => issue.id === id))
      config.migrationIssues.push({
        id,
        severity: "error",
        path: canonicalSemanticPath(path),
        message,
      });
  };
  const archive = (token: ComponentToken) => {
    config.compatibility ??= {};
    config.compatibility.retiredGeometry ??= [];
    if (
      !config.compatibility.retiredGeometry.some((item) => item.id === token.id)
    )
      config.compatibility.retiredGeometry.push(token);
  };
  const target = (path: string, reference?: string): string => {
    const old = retiredGeometry(path);
    if (!old) return canonicalSemanticPath(path);
    let source = reference ?? read(config.components.dimensions, old.modelPath);
    if (
      old.owner === "sidebar" &&
      ["sm", "lg", "small", "large"].includes(old.modelPath[1])
    )
      source =
        reference ??
        read(
          config.compatibility?.sidebarGeometry?.dimensions,
          old.modelPath.slice(1),
        );
    if (typeof source !== "string") {
      errors(
        path,
        "Retired geometry requires an explicit composition or product mapping; no unambiguous source exists.",
      );
      return path;
    }
    if (old.category === "shape") return source;
    if (old.category !== "composition") {
      errors(
        path,
        "Product/platform geometry cannot migrate into Core. Define an explicit product/layout contract.",
      );
      return path;
    }
    const kind = old.property === "gap" ? "gap" : "inset",
      match = view.find(
        (token) =>
          token.id.includes(`/view/${kind}/`) &&
          (token.reference === source ||
            (foundation.get(token.reference!) !== undefined &&
              foundation.get(token.reference!) === foundation.get(source))),
      );
    if (!match) {
      errors(
        path,
        `The authored ${source} spacing has no exact View calibration. Review normalization before exporting.`,
      );
      return path;
    }
    return match.id;
  };
  const rewrite = (token: ComponentToken): ComponentToken => ({
    ...token,
    reference: token.reference ? target(token.reference) : undefined,
    density: token.density
      ? Object.fromEntries(
          Object.entries(token.density).map(([density, reference]) => [
            density,
            target(reference),
          ]),
        )
      : undefined,
  });
  const overrides: ComponentToken[] = [],
    slots = new Map<string, string>();
  for (const token of config.components.overrides) {
    const old = retiredGeometry(token.id);
    if (!old) {
      overrides.push(rewrite(token));
      continue;
    }
    archive(token);
    const refs = Object.values(token.density ?? { default: token.reference });
    if (refs.some((ref) => ref !== token.reference)) {
      errors(
        token.id,
        "Authored density differences require explicit composition theme overrides; shared View calibration cannot preserve them automatically.",
      );
      continue;
    }
    let reference = token.reference;
    if (token.value !== undefined) {
      const family = old.category === "shape" ? "radius/" : "spacing/";
      reference = [...foundation].find(
        ([id, value]) => id.startsWith(family) && value === token.value,
      )?.[0];
      if (!reference) {
        errors(
          token.id,
          "The authored literal has no exact Foundation calibration; review before migrating.",
        );
        continue;
      }
    }
    const resolved = target(token.id, reference),
      owner = old.owner;
    if (resolved === token.id) continue;
    if (!recipes.has(owner)) {
      errors(
        token.id,
        "The retired layout owner has no canonical Recipe; select a composition explicitly.",
      );
      continue;
    }
    const slot = `${owner}/${old.property}`,
      previous = slots.get(slot);
    if (previous && previous !== resolved) {
      errors(
        token.id,
        "Several historical tiers assign different values to one composition slot; select the intended mapping explicitly.",
      );
      continue;
    }
    slots.set(slot, resolved);
    const mapping = (config.composition!.mappings[owner] ??= {});
    if (old.category === "shape")
      mapping.geometry = { ...mapping.geometry, radius: resolved };
    else if (old.property === "gap")
      mapping.gap = resolved.replace(
        "component/default/archetypes/",
        "",
      ) as ViewReference;
    else {
      const ref = resolved.replace(
        "component/default/archetypes/",
        "",
      ) as ViewReference;
      const direction: Record<string, string> = {
        paddingInline: "inline",
        paddingInlineStart: "inlineStart",
        paddingInlineEnd: "inlineEnd",
        paddingBlock: "block",
      };
      if (direction[old.property]) {
        const current = mapping.inset;
        mapping.inset = {
          ...(typeof current === "string"
            ? { inline: current, block: current }
            : current),
          [direction[old.property]]: ref,
        };
      } else mapping.inset = ref;
    }
  }
  config.components.overrides = overrides;
  for (const product of config.products)
    product.components = product.components?.map(rewrite);
  // Previous temporary migration notices/archives never describe canonical output.
  config.migrationIssues = config.migrationIssues?.filter(
    (issue) => issue.id !== "layout-geometry-v38",
  );
  if (config.compatibility) delete config.compatibility.layoutGeometry;
}
/** Editable canonical exports exclude migration archives; the project draft preserves review evidence. */
export function canonicalExportConfig(
  config: ThemeBuilderConfig,
): ThemeBuilderConfig {
  const copy = JSON.parse(JSON.stringify(config)) as ThemeBuilderConfig;
  delete copy.typography.calibration?.["subhead-lg"];
  delete copy.typography.calibration?.["subhead-md"];
  const surfaceArchive=copy.compatibility?.surfaceProminenceV2;
  delete copy.compatibility;
  if(surfaceArchive)copy.compatibility={surfaceProminenceV2:surfaceArchive};
  const intrinsic = (dimensions: unknown) => {
    if (!dimensions || typeof dimensions !== "object") return;
    const record = dimensions as Record<string, unknown>;
    for (const owner of [
      "view",
      "sidebar",
      "panel",
      "card",
      "modal",
      "popover",
      "message",
      "tooltip",
      "inlineLabel",
      "stack",
      "inline",
      "field",
    ])
      delete record[owner];
    for (const tier of Object.values(
      (record.item as Record<string, Record<string, unknown>>) ?? {},
    )) {
      delete tier.paddingInline;
      delete tier.gap;
    }
    if (record.scrollbar)
      delete (record.scrollbar as Record<string, unknown>).gutterPadding;
  };
  intrinsic(copy.components.dimensions);
  for (const density of Object.values(copy.axes?.density ?? {}))
    intrinsic(density);
  if (copy.relationships)
    delete (copy.relationships as Partial<typeof copy.relationships>).layout;
  copy.migrationIssues = copy.migrationIssues?.filter(
    (issue) => !hasRetiredNamespace(issue),
  );
  return copy;
}
