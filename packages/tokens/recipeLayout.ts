import type { Environment, Platform } from '@alma-tokens/core-tokens/product'

export const spacing = {
  none: 'spacing/0', xs: 'spacing/2', sm: 'spacing/4', md: 'spacing/7', lg: 'spacing/9',
  xl: 'archetype/card/md/paddingInline', panel: 'panel/contentInset', control: 'spacing/control',
  field: 'archetype/control/sm/paddingInline', action: 'archetype/control/lg/paddingInline',
  section: 'archetype/card/md/paddingBlock',
} as const
export type Space = keyof typeof spacing | 'inherit' | 'default' | 'zero' | `spacing/${number}` | number
export const insetSources = {
  paddingInlineStart:['left','horizontal'], paddingInlineEnd:['right','horizontal'],
  paddingBlockStart:['top','vertical'], paddingBlockEnd:['bottom','vertical'],
} as const
export interface Insets {
  inset?: Space
  insetInline?: Space
  insetBlock?: Space
  insetInlineStart?: Space
  insetInlineEnd?: Space
  insetBlockStart?: Space
  insetBlockEnd?: Space
}
export type Size = 'fill' | 'content' | 'auto' | 'auth' | `sizing/${number}`
export interface Bounds extends Insets {
  inlineSize?: Size
  blockSize?: Size
  minInlineSize?: Size
  maxInlineSize?: Size
  minBlockSize?: Size
  maxBlockSize?: Size
  align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline'
  justify?: 'start' | 'center' | 'end' | 'space-between' | 'space-around' | 'space-evenly'
  overflow?: 'visible' | 'hidden' | 'auto' | 'scroll' | 'clip'
}
export interface SurfaceOptions {
  surface?: 'none' | 'panel' | 'modal'
  borderRecipe?: 'none' | 'panel' | 'modal' | 'separator'
  material?: string
  radiusStrategy?: 'system' | 'none' | 'full'
}
export interface Flow extends Bounds {
  wrap?: boolean
  gap?: Space
  reverse?: boolean
  distribution?: 'natural' | 'equal' | 'space-between' | 'space-around' | 'space-evenly'
}
export interface Row extends Flow {
  rowGap?: Space
  columnGap?: Space
}
export interface ResponsiveLayout<T> {
  platforms?: Partial<Record<Platform, T>>
  compact?: T
  breakpoint?: 'sm' | 'md' | 'lg' | 'xl'
  query?: 'viewport' | 'container'
}
export interface Preset extends Bounds, SurfaceOptions, ResponsiveLayout<Bounds & SurfaceOptions> { extends?: string }
export const presets = {
  none: { inset: 'none' },
  view: { inset: 'panel', compact: { inset: 'md' } },
  page: { extends: 'view', inset: 'lg', compact: { inset: 'field' } },
  section: { insetBlock: 'section' },
  group: { inset: 'control' },
  panel: { surface: 'panel', inset: 'panel', compact: { inset: 'md' } },
  card: { surface: 'panel', insetInline: 'xl', insetBlock: 'section' },
  content: { insetBlock: 'field' },
  dialog: { extends: 'card', surface: 'modal', compact: { insetInline: 'panel' } },
  toolbar: { insetInline: 'control', insetBlock: 'field' },
  header: { extends: 'toolbar', insetBlock: 'md' },
  footer: { extends: 'header' },
  field: { insetBlock: 'sm' },
} satisfies Record<string, Preset>
export type PresetId = keyof typeof presets
export type LayoutEnvironment = Pick<Environment, 'viewport' | 'container' | 'platform'>
export function responsive<T>(rules: ResponsiveLayout<T>, env: LayoutEnvironment, threshold: (key: string) => number) {
  const size = rules.query === 'container' ? env.container : env.viewport
  return { ...env.platform && rules.platforms?.[env.platform],
    ...rules.compact && size !== undefined && size < threshold(rules.breakpoint ?? 'sm') && rules.compact }
}
export function resolveInsets(input: Insets, base?: Record<'inlineStart'|'inlineEnd'|'blockStart'|'blockEnd', Space>) {
  function edge(side: Space | undefined, axis: Space | undefined, fallback: Space = 'none'): Space {
    const chosen = [side, axis, input.inset].find(v => v !== undefined && v !== 'default')
    return chosen ?? fallback
  }
  return {
    inlineStart: edge(input.insetInlineStart, input.insetInline, base?.inlineStart),
    inlineEnd: edge(input.insetInlineEnd, input.insetInline, base?.inlineEnd),
    blockStart: edge(input.insetBlockStart, input.insetBlock, base?.blockStart),
    blockEnd: edge(input.insetBlockEnd, input.insetBlock, base?.blockEnd),
  }
}
export function resolvePreset(id: string, custom: Record<string, Preset>, env: LayoutEnvironment, threshold: (key: string) => number) {
  const seen = new Set<string>()
  const chain: Preset[] = []
  while (id) {
    if (seen.has(id)) throw Error('Circular layout preset ' + id)
    seen.add(id)
    const preset: Preset | undefined = Object.hasOwn(custom,id) ? custom[id] : Object.hasOwn(presets,id) ? presets[id as PresetId] : undefined
    if (!preset) throw Error('Unknown layout preset ' + id)
    chain.unshift(preset)
    id = preset.extends ?? ''
  }
  let insets = resolveInsets({})
  let bounds: Bounds & SurfaceOptions = {}
  for (const preset of chain) {
    const patch = responsive(preset, env, threshold)
    insets = resolveInsets(patch, resolveInsets(preset, insets))
    bounds = { ...bounds, ...preset, ...patch }
  }
  return { bounds, insets }
}
