/** Reusable paints are independent of the semantic background color and backdrop blur. */
export const assetKinds = ['images', 'patterns', 'brandShapes'] as const
export type AssetKind = typeof assetKinds[number]
export interface ImageAsset { name: string; kind: AssetKind; src: string }
export interface GradientStop { color: string; position: number; opacity: number }
export interface GradientLayer {
  type: 'linear' | 'radial' | 'conic'
  angle: number
  x: number
  y: number
  opacity?: number
  hidden?: boolean
  stops: GradientStop[]
}
export const gradientStates = ['default', 'hover', 'pressed', 'focused', 'selected', 'disabled'] as const
export type GradientState = typeof gradientStates[number]
export const gradientEasings = ['ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear'] as const
/** Position within the oversized paint in percent, time in milliseconds. */
export interface GradientMotion {
  x: number
  y: number
  duration: number
  easing: typeof gradientEasings[number]
}
export interface GradientVariant {
  layers?: GradientLayer[]
  motion?: GradientMotion
}
export interface GradientSurface extends GradientVariant {
  name: string
  layers: GradientLayer[]
  idle?: GradientMotion
  states?: Partial<Record<Exclude<GradientState, 'default'>, GradientVariant>>
}
export type ThemeGradient = GradientSurface
export const defaultMotion = (): GradientMotion => ({ x: 50, y: 50, duration: 250, easing: 'ease-in-out' })
export function gradientVariant(surface: GradientSurface, state: string) {
  return state !== 'default' && gradientStates.includes(state as GradientState)
    ? surface.states?.[state as Exclude<GradientState, 'default'>] : undefined
}
export function gradientLayers(surface: GradientSurface) {
  return [surface.layers, ...Object.values(surface.states ?? {}).map(v => v.layers ?? [])].flat()
}
export function roleVariable(color: string, prefix = 'alma') {
  if (typeof color !== 'string' || !/^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*\/\d+$/i.test(color))
    throw Error('Expected a role reference for gradient color stop.')
  return '--' + prefix + '-color-role-' + color.toLowerCase().replaceAll('/', '-')
}

export interface PaintLibrary {
  gradients?: Record<string, ThemeGradient>
  assets?: Record<string, ImageAsset>
}

export const backgroundOwners = [
  'surface/solid', 'surface/subtle', 'surface/transparent', 'surface/outline',
  'canvas', 'page', 'view', 'sidebar', 'panel', 'card', 'modal', 'popover',
  'tooltip', 'message', 'thumbnail', 'overlay', 'track', 'thumb', 'indicator', 'highlight', 'scrollbar',
] as const
export type BackgroundOwner = typeof backgroundOwners[number]
export type BackgroundTarget = BackgroundOwner | `${'button' | 'input'}/${'solid' | 'subtle' | 'transparent' | 'outline'}`
export interface BackgroundAppearance {
  /** Maximum alpha; existing more transparent states retain their opacity. */
  opacity?: string;
  intentOpacity?: { action?: string };
  /** Foundation blur reference. Omit to disable backdrop filtering. */
  blur?: string;
}

export const backgroundEffectId = (owner: BackgroundOwner) => `effect/background/${owner.replace(/^surface\//,'surface/treatment/')}/blur`;
export function defaultBackgrounds(theme: 'alma' | 'alma-frost'): Record<string, BackgroundAppearance> {
  const backgrounds: Record<string, BackgroundAppearance> = {};
  for (const owner of backgroundOwners) {
    if (owner === 'surface/outline' || owner === 'canvas' || ['track','thumb','indicator','highlight','scrollbar'].includes(owner)) continue;
    const id = backgroundEffectId(owner);
    if (theme === 'alma') {
      backgrounds[id] = {opacity: 'opacity/80'};
      continue;
    }
    const blur = owner.startsWith('surface/') || owner === 'page' ? 'blur/1'
      : owner === 'modal' || owner === 'popover' ? 'blur/3' : 'blur/2';
    backgrounds[id] = {opacity: 'opacity/40', blur};
  }
  return backgrounds;
}

export type BackgroundSource = {type:'color';ref:string;opacityRef?:string}|{type:'gradient';ref:string;opacityRef?:string}
export interface BackgroundLayers { gradient?: string; image?: string }
export type BackgroundBindings = Partial<Record<BackgroundTarget, BackgroundLayers>>
export interface BackgroundCollection extends PaintLibrary { appearances: Record<string, BackgroundBindings> }

const percent = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100
export function gradientCss(gradient: ThemeGradient, prefix = 'alma') {
  if (!Array.isArray(gradient.layers) || !gradient.layers.length) throw Error('A gradient needs at least one layer.')
  const images: string[] = []
  for (const layer of gradient.layers) {
    if ((layer.opacity !== undefined && !percent(layer.opacity)) ||
        (layer.hidden !== undefined && typeof layer.hidden !== 'boolean')) throw Error('Invalid gradient layer settings.')
    const { type, angle, x, y, stops } = layer
    if (!['linear', 'radial', 'conic'].includes(type) || !Number.isFinite(angle) || !percent(x) || !percent(y))
      throw Error('Invalid gradient geometry.')
    if (!Array.isArray(stops) || stops.length < 2) throw Error('A layer needs at least two color stops.')
    const position = `at ${x}% ${y}%`
    const direction = type === 'linear' ? `${angle}deg` : type === 'radial' ? `ellipse ${position}` : `from ${angle}deg ${position}`
    const colors = stops.map(({ color, opacity, position }, i) => {
      if (!percent(opacity) ||
          !percent(position) || (i && position < stops[i - 1]!.position)) throw Error('Invalid gradient color stop.')
      const effective = opacity * (layer.opacity ?? 100) / 100
      const role = 'var(' + roleVariable(color, prefix) + ')'
      const paint = effective === 100 ? role : 'color-mix(in srgb, ' + role + ' ' + effective + '%, transparent)'
      return paint + ' ' + position + '%'
    })
    if (!layer.hidden) images.push(`${type}-gradient(${direction}, ${colors.join(', ')})`)
  }
  return images.join(', ') || 'none'
}

export function assetCss(asset: ImageAsset) {
  if (!assetKinds.includes(asset.kind) || typeof asset.src !== 'string' ||
      !/^data:image\/(?:png|jpeg|gif|webp|avif|svg\+xml);base64,[a-zA-Z0-9+/]+={0,2}$/.test(asset.src))
    throw Error('Expected an embedded PNG, JPEG, GIF, WebP, AVIF or SVG image.')
  return `url("${asset.src}")`
}

export function parentSurface(target: BackgroundTarget): BackgroundOwner | undefined {
  if (target.startsWith('button/') || target.startsWith('input/')) return `surface/${target.split('/')[1]}` as BackgroundOwner
}

export function effectiveLayers(bindings: BackgroundBindings, target: BackgroundTarget) {
  const parent = parentSurface(target)
  return { ...(parent && bindings[parent]), ...bindings[target] }
}

export function checkBackgrounds(library: PaintLibrary, bindings: BackgroundBindings) {
  for (const [target, layers] of Object.entries(bindings)) {
    const parent = parentSurface(target as BackgroundTarget)
    if (!backgroundOwners.includes((parent ?? target) as BackgroundOwner) || target.split('/').length > 2 ||
        !layers || typeof layers !== 'object' || Array.isArray(layers)) throw Error('Invalid background target ' + target)
    for (const [channel, id] of Object.entries(layers)) {
      const entries = channel === 'gradient' ? library.gradients : channel === 'image' ? library.assets : undefined
      if (parent && id === 'none' && (channel === 'gradient' || channel === 'image')) continue
      if (typeof id !== 'string' || !entries || !Object.hasOwn(entries, id)) throw Error(`Unknown ${channel} reference ${id} for ${target}.`)
    }
  }
}

// The leading hyphen keeps pack references disjoint from authored asset IDs.
function assetVariable(id:string) {
  const match=/^module:\/\/([a-zA-Z][a-zA-Z0-9]*)\/([a-z0-9-]+)\.svg$/.exec(id)
  return match?'-module-'+match[1]+'-'+match[2]:id
}

export function libraryDeclarations(library: PaintLibrary, prefix: string) {
  const result = new Map<string, string>()
  function put(kind: string, id: string, name: string, css: string) {
    if ((!/^[a-z][a-z0-9-]*$/.test(id) && !(kind==='asset'&&assetVariable(id)!==id)) || ['constructor','prototype','none','inherit'].includes(id) ||
        typeof name !== 'string' || !name.trim()) throw Error('Invalid ' + kind + ' identity ' + id)
    result.set('--' + prefix + '-' + kind + '-' + assetVariable(id), css)
  }
  function validateMotion(motion?: GradientMotion, idle = false) {
    if (motion !== undefined && (!motion || !percent(motion.x) || !percent(motion.y) ||
      !Number.isFinite(motion.duration) || motion.duration < (idle ? 1 : 0) || motion.duration > 60000 ||
      !gradientEasings.includes(motion.easing))) throw Error('Invalid gradient motion.')
  }
  for (const [id, gradient] of Object.entries(library.gradients ?? {})) {
    put('gradient', id, gradient.name, gradientCss(gradient, prefix))
    validateMotion(gradient.motion)
    validateMotion(gradient.idle, true)
    for (const [state, variant] of Object.entries(gradient.states ?? {})) {
      if (state === 'default' || !gradientStates.includes(state as GradientState) ||
          !variant || typeof variant !== 'object' || Array.isArray(variant)) throw Error('Invalid gradient state.')
      validateMotion(variant.motion)
      if (variant.layers !== undefined)
        put('state-' + state + '-gradient', id, gradient.name, gradientCss({ name: gradient.name, layers: variant.layers }, prefix))
    }
  }
  for (const [id, asset] of Object.entries(library.assets ?? {})) put('asset', id, asset.name, assetCss(asset))
  return result
}

/** Use the same ordered lists in inline previews and CSS. Each gradient layer needs a size/repeat entry. */
export function backgroundStyle(library: PaintLibrary, layers: BackgroundLayers, prefix?: string, state = 'default') {
  const images: string[] = [], sizes: string[] = [], repeats: string[] = [], positions: string[] = [], idle: string[] = []
  let transition = 'none', animation = 'none'
  if (layers.gradient && layers.gradient !== 'none') {
    const gradient = library.gradients?.[layers.gradient]
    if (!gradient) throw Error('Missing gradient ' + layers.gradient)
    const variant = gradientVariant(gradient, state)
    const stack = variant?.layers ?? gradient.layers
    const kind = variant?.layers ? 'state-' + state + '-gradient' : 'gradient'
    images.push(prefix ? 'var(--' + prefix + '-' + kind + '-' + layers.gradient + ')'
      : gradientCss({ name: gradient.name, layers: stack }))
    const moving = gradient.idle || gradient.motion || Object.values(gradient.states ?? {}).some(v => v.motion)
    const motion = variant?.motion ?? gradient.motion ?? defaultMotion()
    if (moving) transition = 'background-position ' + motion.duration + 'ms ' + motion.easing
    if (state === 'default' && gradient.idle)
      animation = (prefix ?? 'alma') + '-gradient-idle ' + gradient.idle.duration + 'ms ' + gradient.idle.easing + ' infinite alternate'
    const count = Math.max(1, stack.filter(layer => !layer.hidden).length)
    for (let i = 0; i < count; i++) {
      sizes.push(moving ? '150% 150%' : 'cover')
      repeats.push('no-repeat')
      positions.push(moving ? motion.x + '% ' + motion.y + '%' : 'center')
      if (gradient.idle) idle.push(gradient.idle.x + '% ' + gradient.idle.y + '%')
    }
  }
  if (layers.image && layers.image !== 'none') {
    const asset = library.assets?.[layers.image]
    if (!asset) throw Error('Missing asset ' + layers.image)
    images.push(prefix ? `var(--${prefix}-asset-${assetVariable(layers.image)})` : assetCss(asset))
    positions.push('center')
    idle.push('center')
    sizes.push(asset.kind === 'patterns' ? 'auto' : asset.kind === 'brandShapes' ? 'contain' : 'cover')
    repeats.push(asset.kind === 'patterns' ? 'repeat' : 'no-repeat')
  }
  return { backgroundImage: images.join(', ') || 'none', backgroundSize: sizes.join(', ') || 'auto',
    backgroundRepeat: repeats.join(', ') || 'no-repeat', backgroundPosition: positions.join(', ') || 'center',
    transition, animation, idlePosition: idle.join(', ') || 'center' }
}

export function backgroundCssName(target: BackgroundTarget, prefix: string) {
  return `--${prefix}-effect-background-${target.replace('/', '-treatment-')}`
}

/** Reset bindings at appearance boundaries so a nested dark theme cannot inherit a light image. */
export function backgroundDeclarations(library: PaintLibrary, bindings: BackgroundBindings, targets: Iterable<BackgroundTarget>, prefix: string) {
  checkBackgrounds(library, bindings)
  const result = new Map<string, string>()
  for (const target of targets) {
    const name = backgroundCssName(target, prefix)
    const layers = effectiveLayers(bindings, target)
    const interactive = target.startsWith('surface/') || target.startsWith('button/')
    for (const state of interactive ? gradientStates : ['default']) {
      const style = backgroundStyle(library, layers, prefix, state)
      const key = state === 'default' ? name : name + '-' + state
      result.set(key + '-image', style.backgroundImage)
      result.set(key + '-size', style.backgroundSize)
      result.set(key + '-repeat', style.backgroundRepeat)
      result.set(key + '-position', style.backgroundPosition)
      if (interactive) {
        result.set(key + '-transition', style.transition)
        if (state === 'default') {
          result.set(name + '-animation', style.animation)
          result.set(name + '-idle-position', style.idlePosition)
        }
      }
    }
  }
  return result
}
