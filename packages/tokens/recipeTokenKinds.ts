import { splitTokenPath, formatTokenPath } from '@alma-tokens/core-tokens/token-path'

/** A length's unit does not determine where the token can be used. */
const properties = {
  radius: ['radius', 'borderRadius', 'cornerRadius'],
  sizing: ['width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight', 'size',
    'innerSize', 'iconSize', 'crossAxisSize', 'minMainAxisSize', 'thickness'],
  spacing: ['gap', 'columnGap', 'rowGap', 'offset', 'outlineOffset', 'gutterPadding', 'gutterInset',
    'padding', 'paddingInline', 'paddingInlineStart', 'paddingInlineEnd', 'paddingBlock',
    'paddingBlockStart', 'paddingBlockEnd', 'inset', 'insetInline', 'insetBlock', 'insetInlineStart',
    'insetInlineEnd', 'insetBlockStart', 'insetBlockEnd', 'margin', 'marginTop', 'marginBottom',
    'marginInline', 'marginBlock'],
  strokeWidth: ['strokeWidth', 'borderWidth', 'outlineWidth'],
  blur: ['blur', 'backdropBlur'],
  elevation: ['depth', 'elevation'],
  opacity: ['opacity'],
  motion: ['duration', 'transitionDuration', 'animationDuration'],
  color: ['background', 'color', 'backgroundColor', 'borderColor', 'strokeColor', 'outlineColor', 'caretColor'],
} as const
export type TokenKind = keyof typeof properties

type PropertyKind<P extends string> = {
  [K in TokenKind]: Lowercase<P> extends Lowercase<typeof properties[K][number]> ? K : never
}[TokenKind]
export type CompatibleDimensions<P extends string, Paths extends string> =
  P extends `sizing.archetype.control.${string}.${infer Property}`
    ? Extract<Paths, `sizing.archetype.control.${string}.${Lowercase<typeof properties[PropertyKind<Property>][number]>}`>
    : never

const byProperty = new Map<string, TokenKind>()
for (const kind of Object.keys(properties) as TokenKind[]) {
  for (const key of properties[kind]) byProperty.set(key.toLowerCase(), kind)
}

export function propertyKind(property: string) {
  return byProperty.get(property.toLowerCase())
}

/** Read the responsibility of a semantic alias, never the size axis or its resolved pixels. */
export function tokenKind(path: string): TokenKind | undefined {
  const parts = splitTokenPath(path)
  const root = parts[0]!
  if (root === 'colors' || (root === 'theme' && parts[2] !== 'composed')) return 'color'
  if (root === 'component' || root === 'theme' || root === 'view' || root === 'effect') {
    if (parts.at(-2) === 'size') parts.splice(-2)
    if (parts.at(-2) === 'inset') return 'spacing'
    const role = propertyKind(parts.at(-1)!)
    return role ?? (root === 'theme' ? 'color' : undefined)
  }
  if (parts.length > 1 && Object.hasOwn(properties, root)) return root as TokenKind
}

export function bindingProblem(expected: TokenKind | undefined, source: string) {
  if (expected && tokenKind(source) !== expected)
    return 'Expected a ' + expected + ' token. Received ' + formatTokenPath(source) + '.'
}

export function assertBinding(target: string, source: string, expected = tokenKind(target)) {
  const problem = bindingProblem(expected, source)
  if (problem) throw Error(formatTokenPath(target) + ' — ' + problem)
}
