# Alma

**AI-native design system engineering for Tauri 2 and Vue.**

Alma is an open-source platform for building, configuring, validating and exporting cross-platform application design systems from a single declarative core.

Designed for complex applications, developer tools, IDEs, dashboards and embedded interfaces.

**Desktop-first. Cross-platform. Semantic-first. Constraint-driven.**

## Philosophy

Alma approaches design systems as structured, executable models rather than collections of tokens and components.

```text
Traditional DS = Tokens + Components + Documentation

Alma = Schema + Context + Constraints
     + Resolution + Composition
```

Component configurations are derived from semantic archetypes, typed contracts, contextual properties and reusable rules.

The objective is to formalize design decisions and make their application predictable, traceable and machine-readable.

## Capabilities

- **Design Tokens** — foundations, typography, color generation, semantic roles and nested themes.
- **Semantic Archetypes & Geometry** — typed properties, reusable relationships and contextual dimensions.
- **Component Contracts** — functional anatomy, slots, constraints and composition rules.
- **Facet & State Matrices** — declarative variants and interaction states.
- **Responsive Matrix** — window- and container-based overrides and reusable patterns.
- **Platform Contexts** — device capabilities, interaction requirements and geometry adaptation.
- **Product Design Systems** — inheritance, local overrides and independent product configurations.
- **Motion & Materials** — reusable animations, effects and procedural materials.
- **Validation** — accessibility, token integrity, dependency tracing and structural diagnostics.
- **Documentation & Export** — generated guidelines, DTCG, CSS, SCSS, TypeScript, JSON and machine-readable contracts.

## Architecture

```text
Alma Studio
    │
    ├── Core
    │   ├── Semantic Schema
    │   ├── Tokens & Themes
    │   ├── Geometry & Platform Profiles
    │   ├── Resolution & Validation
    │   ├── Matrices & Patterns
    │   └── UIKit & Component Contracts
    │
    ├── Product Design Systems
    │   ├── Desktop
    │   ├── Mobile
    │   └── Embedded / HMI
    │
    └── Export
         ├── Tokens & Contracts
         ├── Component Definitions
         ├── Documentation
         └── Vue Runtime
                ├── Tauri 2
                └── Web
```

Core defines a universal semantic language. Each ProductDS independently configures its theme, geometry, platform context, component recipes and composition patterns.

A ProductDS is a contextual parameterization of Core, not a fork of Core.

Alma separates platform-independent definitions from runtime implementation. Vue is the reference implementation, not a limitation of the underlying model.

## Deterministic Resolution

Alma resolves component properties through explicit semantic references, contextual inheritance, facets, states and constraints.

```text
Semantic Reference
    ↓
Context
    ↓
Inheritance & Overrides
    ↓
Constraint Validation
    ↓
Resolved Value
```

The resolution engine is designed around the following invariants:

| Invariant | Requirement |
| --- | --- |
| Determinism | Equivalent inputs produce equivalent results. |
| Traceability | Every resolved value has identifiable provenance. |
| Explicit precedence | Override priorities are formally defined. |
| Context isolation | Independent ProductDS contexts do not interfere. |
| Termination | Invalid and circular dependencies are detected. |
| Incremental equivalence | Partial resolution matches full resolution. |
| Serialization equivalence | Export and import preserve semantic definitions. |
| Constraint soundness | Invalid configurations cannot silently enter validated exports. |

These invariants are architectural requirements and verification targets.

## AI-native by design

Alma separates **probabilistic composition from deterministic property resolution**.

```text
Natural Language
    ↓
AI Agent
    ↓
Typed Component Composition
    ↓
Constraint Validation
    ↓
Deterministic Resolution
    ↓
Visual Result
```

Instead of generating individual visual properties, AI agents operate on semantic contracts, component definitions and permitted configurations.

This approach aims to improve reproducibility, semantic consistency and cross-platform adaptability while preserving expressive capabilities.

MCP integration is part of the development roadmap.

## Research foundations

Alma draws on established principles from Model-Based UI Design, Model-Driven Engineering, Constraint-Based Layout, Context-Aware Computing and Software Product Line Engineering.

Selected research:

- Badros, Borning & Stuckey (2001). [The Cassowary Linear Arithmetic Constraint Solving Algorithm](https://doi.org/10.1145/504704.504705).
- Gajos, Weld & Wobbrock (2010). [Automatically Generating Personalized User Interfaces with Supple](https://doi.org/10.1016/j.artint.2010.05.005).
- Heymann & Degani (2007). [Formal Analysis and Automatic Generation of User Interfaces](https://scholar.google.com/scholar?q=Formal+Analysis+and+Automatic+Generation+of+User+Interfaces+Heymann+Degani).

### Research hypothesis

> A typed, constraint-driven and context-aware design system can reduce the variability of AI-generated interfaces while preserving cross-platform adaptability, semantic consistency and deterministic visual resolution.

Future empirical evaluation will examine constraint violations, visual consistency, accessibility, generation reproducibility and manual correction effort.

Existing research provides conceptual foundations, not direct empirical validation of Alma.

## Target platforms

Tauri 2 is the primary application runtime target.

| Platform | Runtime |
| --- | --- |
| macOS / iOS | WKWebView |
| Windows | WebView2 |
| Linux | WebKitGTK |
| Android | Android WebView |
| Web | Modern browsers |

Mobile support targets Tauri WebView applications rather than separate SwiftUI or Jetpack Compose implementations.

## Technology

Vue 3 · TypeScript · Ark UI · CSS / SCSS · Tauri 2 · DTCG

## Quick start

Requires Node.js 22.18+ and pnpm 10.34.10.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Development commands:

```sh
pnpm build
pnpm test
pnpm typecheck
pnpm storybook
```

### Border emphasis

In Core 45, set `config.themes.revision.borderPattern = { high: 2 }` to change only the High shift. UI themes can supply a sparse `borderPattern` in their existing scope definitions. Removing a key restores the parent value. The defaults are −1, 0, +1 and −2 available tone steps for Low, Medium, High and Separator. A shift stops at the end of the scale or a contrast reversal. A missing tone or an opacity product that cannot be represented by one reference keeps the exact base composition and reports a diagnostic.

Set `config.themes.revision.borderBindings = { button: 'low', input: 'high' }` to opt recipes into different strokes. Omitted bindings keep the original `border`. The sibling tokens `borderLow`, `borderMedium`, `borderHigh` and `borderSeparator` preserve its DTCG leaf and CSS name. Their registry metadata records the source, shift, tone and opacity. Check the actual backdrop and non-text contrast before switching an interactive recipe.

Vue Separator uses the independent semantic color by default. In a revisioned theme with the generated CSS, set `controlSurface.separator` to `'surface'` to consume the nearest surface separator. A nested theme boundary clears the context. A custom container can call `provideSurfaceSeparator` during setup with a getter for the parent recipe’s separator token expression.

### Surface state tones

Under **State pattern → Tone offsets**, edit **Foreground → Default** to shift the automatic text color by whole palette steps. The offset applies to the selected treatment across its intents and prominence levels. A positive step moves toward higher palette indices in Light and lower indices in Dark on the standard scale. Other states retain their own offsets. Authored color references take precedence and WCAG adjustment still runs. Check both appearances in **Resolved Values**.

**Inherit** clears the channel overrides. **Reset pattern** restores the preset offsets for the treatment and leaves opacity settings intact.

### Outline treatment

In Core 45, choose `outline` in the ControlSurface treatment selector to put the emphasis on the border. The default fill is transparent. Change the state bindings in the same matrix as solid, subtle and transparent. The stroke uses existing geometry and keyboard focus keeps its own ring. Check the border and text against the intended backdrop, especially over a material or image.

Use `treatment="outline"` on Button, IconButton, Toggle or Input. Card can combine the treatment with `material="none"` or a material from the active library. The three original treatments remain the complete inventory for Core 44 projects.

### Geometry

Open **Geometry → Contracts** for shared sizes and spacing. **Geometry → Recipes** shows the consumers of those values. **Platform → Geometry** controls the minimum interaction target separately from visual height.

In the component inspector, open a geometry reference. **Link Token** selects another source. **Edit Token** changes a shared source and shows dependent references. **Local Override** changes the component in the selected appearance and size across densities. Check the draft preview before applying. Reset removes that local change. Older documents retain their component aliases.

Open **Geometry → Recipes** to inspect the active part and state, apply a token override or reset it to its inherited source. Preview controls affect the sample only. Grouped padding writes the logical sides together and preserves independently edited sides when you ungroup them. The Vue profile maps Select trigger styles onto the Core recipe. Use `pnpm --filter @alma-tokens/ds-vue components:check` to check the generated profile.

Choose one platform for each product build. **Platform → Geometry** stores local references by path and density. Reset restores inheritance. In the Core UI Kit, selecting another platform builds a temporary preview without saving a product or changing its history.

### Headless compilation

Build the compiler and its workspace dependencies with `pnpm --filter @alma-tokens/compiler... build`. Use the ESM entry in a Node process without Studio or a DOM.

```ts
import { defaultConfig, normalizeEditorConfig, applyConfiguration,
  readRegistry, registryStylesheet } from '@alma-tokens/compiler'

const core = normalizeEditorConfig(defaultConfig())
const effective = applyConfiguration(core, { typography: { baseSize: 18 } })
const css = registryStylesheet(readRegistry(effective), { prefix: 'alma' }, 'css')
```

`ThemeBuilderConfig` owns editable Core configuration. `ConfigurationPatch` stores explicit ProductDS settings for fonts, seed colors, role mappings, appearance, density, radius and extensions. Pass temporary preview settings as the third argument to `applyConfiguration`. Omit a field to inherit its value. The Vue theme API covers fonts, colors, roles and extensions. Apply Studio appearance, density and radius settings separately when compiling.

Use dot paths such as `spacing.6` in the editor. The shared path utilities preserve existing slash identifiers in stored graphs. `tokenAccess('tokens', 'spacing.6')` produces `tokens.spacing["6"]`. The Core type descriptors expose validation, reference compatibility and export policies. Resource IDs require their owning registry.

Run `node scripts/verify-headless.mjs` after installing dependencies to build and test the infrastructure in a temporary workspace without `apps/` and verify the packed entry points.

### Theme revision preview

Use `previewThemeMigration(config)` from `@alma-tokens/compiler` for an existing Core 44 project. Review the returned conflicts before saving the candidate as a separate revision. An explicit Medium selection keeps the original project on Core 44 until the author resolves it. Migrated themes retain the neutral control intent. The original Button and Input defaults supply the bindings when removing the prominence axis.

For a new project, `initialize({ revision: 45 })` creates editable schema 50. The neutral color role remains available to recipes when the public neutral control intent is off. Use `intentDefinitions(config, 'controlSurface')` to inspect availability and `buttonIntents(config, selection)` to validate a ProductDS restriction. Intent selections use stable role IDs. A default outside the effective selection is an error.

Input keeps `primary` and `plain` as local presentation choices. Existing calls such as `<Input intent="plain" />` map to `<Input presentation="plain" />`. With no semantic intent selected, the input reads its own channel bindings. Use `inputIntents(config, selection)` to check explicit choices against ControlSurface, UIKit and ProductDS. Validation colors take precedence while the field is enabled.

In Studio, open **Themes** and expand **Semantic contracts** to review a migration, change intent generation or adjust the action background limit. **Semantic Replacer** previews role references and conflicts before applying a rename or removal. Resolve base and inverse references separately. Use version history to restore a prior revision after further edits.

In UI Kit, browse by function, filter by capability or search by purpose or archetype. Open **Component contract** for the selected component’s anatomy, slots, inheritance and dependencies. `projectUIKit(catalog)` derives the same information from the effective catalog. A category change never changes an ID or enables new children.

Open **Component registry** to inspect logical parts, behavior providers, dependencies and lifecycle. Planned entries have no renderer. The public `componentRegistry(catalog, manifest)` projection accepts the Vue DS component manifest as data. Use `componentImpact` to trace dependencies and consumers. A reference alias never replaces an existing owner's anatomy.

In a composition, select a part and expand **Identity** to set or clear its optional public ID. Names are local to each instance. Addressable screens also require a unique screen ID. Public IDs are independent of internal binding keys and visual facets. Check external callers after renaming.

In Product DS, open **Availability** to review affected definitions and instance paths before excluding a component. Diagnostics replace unavailable previews, including internal dependencies. Re-enable the component to restore them. Resolve every affected path before exporting.

Use **Communication** to declare a shared field on a composition. In **Facets**, bind a compatible property to the field. Enable **Two-way** for a writable model. A provided alias can cross layout boundaries to a typed context consumer. Each instance owns its live values. Use **Event scope** to declare senders and subscribers, then choose the corresponding output in **Interactions**. **Show when** removes the part from the active tree. **Visibility** keeps it mounted. In Interact, open **Communication log** to inspect changes or reset the runtime.

In the component inspector, open **Interactions** on a part to configure pointer hit testing, ordered event guards, listener options and actions. Choose **Instance** for a local override. Use **Interact** to try it. A child with explicit **auto** can receive pointer input beneath a parent with **none**. Keyboard focus stays independent. Use a declared output or a writable boolean state as an action target.

Use **Build inclusion** to select definitions, parts or workspace branches for delivery. Excluding an ancestor keeps each local choice. **Build Preview** shows the effective selection. Download **Build manifest** to inspect excluded IDs, dependencies, assets and diagnostics. The project preserves the editing source, while Product JSON contains only the effective build.

In Code Colors, choose the edit scope separately from the preview theme. The root has Light and Dark values. A nested syntax theme inherits one branch from its parent. Open a token to reset one value, or reset a role or the selected module scope. Reset removes local entries so future parent changes flow through. Preview theme and mode stay local to the panel.

Core 45 custom roles can repeat a channel type. Use `changeChannel` with a lowercase name such as `inner` to create `border-inner`. The channel ID survives a rename or move. Use `changeCustomRole` for structural edits and provide dependent product bindings for review. The compiler checks reference cycles, names and export collisions before returning a new configuration. Collapsing or filtering a column only changes the editor view.

Core 45 uses typography scale 1. The generator option `createTypographyConfig('alma', { semanticScale: 1 })` and the Vue option `font: { semanticScale: 1 }` select the same fifteen styles. Use `typographyRoles` for role guidance and `legacyTypographyBindings` for retired identifiers. Subhead and Caption have one style each. Check migration conflicts before publishing, especially when multiple local sizes would share one calibration. Mobile and HMI generated sizes start at 12 and 16 respectively. Review explicit calibrations against the target display.

Light defines the default implementation. All modes and UI themes share the revision’s token identifiers and types. Edit the shared role to change its identity. Remove a local override to inherit the value again. Check dependencies and Theme Contract Parity before exporting.

Use **Themes → Extends → Archetypes** to add an Intent or override a system Intent. Pick an active base in the same archetype and an existing color role. The editor stores only authored fields in `themes.extended.archetypes`. Use `reviewExtensions({ config, products }, 'cardSurface', entries)` for an atomic review. Include dependent ProductDS layers to check references before removing a definition. A conflict leaves the project unchanged. The effective inventory drives procedural recipes. Explicit component restrictions still apply.

In a ProductDS **Config** view, use **ThemeOverrides** to inspect inherited settings, show local edits, or reset the patch. **Compile CSS delta** compares a full product build with its pinned Core. Load Core `tokens.css` and `themes.css` first, then the product’s `overrides.css` and any product-only `tokens.css`. Keep the exported `theme.json` with its Core revision. Configuration edits recompile the live preview. Temporary context changes do not edit this file.

For headless builds call `compileThemeOverrides(core, coreDependency, overrides)` from the compiler. The result includes the standalone CSS, delta and dependent declarations for a nested preview. The delta supports unlayered token selectors emitted by the compiler. A removed declaration or unsupported condition requires a complete stylesheet replacement. Resolve the diagnostic before shipping. The Vue adapter uses `defineTheme` with the pinned parent. Build-time settings outside its API travel in CSS.

### Module settings and assets

Enable optional packs in **Config → Modules**. Omitted ProductDS settings inherit from the pinned Core revision. **Reset** removes a local setting. The semantic theme extension `themes.modules.code` stays independent of these switches.

```ts
import { defineConfig, defineProductDS, applyConfiguration } from '@alma-tokens/compiler'

const settings = defineConfig({ modules: { userAvatars: true, cardImages: true, cardBanners: true } })
const overrides = defineProductDS({ modules: { userAvatars: false, cardImages: true } }, settings)
const effective = applyConfiguration({ ...core, ...settings }, overrides)
```

Use **Assets** for project images and JSON files. **Modules** contains read-only files such as `module://userAvatars/mira.svg`. Pick them directly or use **Copy to Assets** to make an independent copy with its license. Copy a project reference such as `assets://mira` for an `imageSrc` field. **Bind paths** previews conversion of recognized image paths to stable references. Save the dataset before moving its images. Replace required bindings before disabling a module. Product builds follow included consumers and report unavailable references.

### Studio projects

Studio is a separate checkout under `apps/`. Open **Version history** to name the current revision or create a ProductDS. Use the sidebar to open Core or a product. ProductDS revisions pin an exact Core revision. Review a Core update before applying it. Restoring a revision preserves later history. Versions and embedded assets live in the local project or browser draft. Clearing site data removes that history.

**Settings** groups project platforms, accessibility and appearance alongside device preferences. Find output options in **Export**. **Config** shows inherited values and local edits. Reset a field to resume inheritance. Product JSON containing settings can be imported into a product pinned to the same Core revision.

## Repository

| Directory | Purpose |
| --- | --- |
| `apps/alma-tokens-builder` | Alma Studio |
| `apps/examples` | Application examples |
| `generators/` | Standalone token generators |
| `packages/core/` | Core model, headless compiler and exporters |
| `packages/ds-vue` | Vue design system and runtime |
| `packages/tokens` | Runtime styles and recipes |
| `specs/` | Implementation specifications |
| `docs/` | Technical documentation |
| `AGENTS.md` | Agent development instructions |

Alma follows a specification-driven development approach. Architectural requirements, implementation constraints and acceptance criteria are maintained in `specs/`.

## Project status

Alma is under active development.

The current focus is Core stabilization, contextual resolution, the visual design system editor and Tauri 2 integration.

Some described capabilities are still being implemented. Cross-platform compatibility and the research hypothesis remain subject to validation.

---

**One declarative core. Multiple platforms. Built for humans and AI agents.**
### Contextual inputs

Declare a read-only communication field with `kind: 'environment'`, a registry key such as `env.viewport.width`, a stable consumer part ID in `environment.consumer` and the domain returned by `environmentDomain(environmentRegistry[key])`. Bind the resulting `@fieldId` like any other typed source. Supply `initial` only for a deliberate fallback. Platform and Foundation are fixed by the build. Use `environmentManifest(product)` to inspect provider requirements.

For SSR, pass a request-local `runtime` with phase `server` to `resolveComponent`. Transfer `environmentSnapshot(tree, product.base.revision)` with the framework payload. For JSON embedded in HTML use `serializeEnvironment`. Supply only transferable public preferences. Restore the same product and snapshot on the first client render. Activate measurement after hydration. Unknown backdrops require explicit bindings or review before making contrast claims.

### Spatial compositions

Use `appendSpatial(definition, 'IDE', 'main')` to add a layout with stable child slots. The state input `main-expansion` accepts `collapsed` or `expanded`. The `main-interaction` facet selects `overlay` or `container`. Preserve the part IDs when overriding a recipe. The region controls layout participation while the nested Container retains its own geometry and appearance. Store runtime expansion and resize preferences outside the design document. The exported layout references existing sizing and motion tokens.

### Composition tree

Use `compositionIndex(componentRegistry(catalog, manifest), product, context)` to inspect allowed slot choices, anatomy, cardinality and parent paths. Omit the product for the original UI Kit. Expand a library row to inspect a branch. Search opens matching owner paths temporarily. Clearing search restores saved disclosures. Use Layers for the actual instance. A composition path grants no additional insertion rights.

Select a slot in **Layers** or **Inspector → Composition**. Paste appends content. Use **Replace** to change an occupied single slot. Slot context passes declared values to direct subscribers. Forward them explicitly at the next slot boundary.

Core UIKit publishes both Field purposes in `fieldSlotContracts`. The ID `field.default.control` selects a single replaceable control. The ID `field.default.structural` selects ordered form content such as labels, controls and hints. Existing constraints with unknown origins retain their saved limits and accepted components. **Reset to UIKit** asks for a purpose only if the Field has no pinned ID. An incompatible choice leaves the slot and its children unchanged. Subsequent resets restore the pinned contract.

### Responsive sizing

In **UI Kit → Properties**, open **Sizing** in the right inspector. For a composition select the part in its inspector. **Responsive → Extends** assigns a reusable pattern. Choose the measurement source, axis and boundaries, then assign a value. The lower boundary belongs to the interval and the upper boundary belongs to the next one. A blank upper boundary leaves the interval open. The playhead, zoom and simulated dimensions belong to the preview.

Choose `self` to follow the current recipe for that property, including changes of Size and density. Reset removes the local record and reveals the inherited assignment. For example, when a shared pattern sets a compact height, Button can opt into its own height at the same address. Resetting that segment applies the compact height again. A pinned reference keeps following the pattern. Detach copies the effective rules.

For a headless consumer, read the product from the export with its pinned catalog and Foundation. Preserve the matrix when saving the product. Use `resolveComponent` for a composition and `resolveResponsive` for one catalog target.

```ts
import { unpack, responsiveTokens, resolveResponsive, validateComposition } from '@alma-tokens/compiler'

const product = unpack(document.product)
const context = { ...pinnedContext, mediaTokens: responsiveTokens(foundations) }
const errors = validateComposition(product, context).filter(issue => !issue.warning)
if (errors.length) throw new Error(JSON.stringify(errors))

for (const width of [360, 960]) {
  const decision = resolveResponsive(product, context, 'button', { 'env.container.width': width })
  console.log(decision.props, decision.style, decision.winners, decision.unavailable)
}
```

Measure the parent allocation before transforms. Keep per-host measurements separate. Keep a missing measurement unavailable until the host supplies it. Use `responsiveCss` only for the independent declarations it emits. Resolve the remaining rules through the same component session. Legacy products may omit the matrix.
