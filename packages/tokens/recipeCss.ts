import { assertBinding, propertyKind, tokenKind } from './recipeTokenKinds.ts'
import { assertCssFragment, assertCssTokenName } from '@alma-tokens/core-tokens/css-scopes'
import type { RecipeStyles, Selection, SlotStyles, StyleValue } from './recipeStyles'

export interface VisualRecipe {
  id: string
  styles: RecipeStyles
  responsive?: Record<string, unknown>
}
export interface WebOptions {
  conditionalHover?: boolean
  prefix: string
  resolve: (id: string, field?: string) => string | undefined
  background?: (id: string) => Record<string, string> | undefined
  /** Only explicitly supported public overrides are exposed. */
  overrides?: Record<string, string>
  /** Additional part selectors for platform-specific markup. */
  parts?: Record<string, string[]>
}

const operators = { add: '+', subtract: '-', multiply: '*', divide: '/' }
const properties = new Set(`display alignItems justifyContent boxSizing cursor borderStyle fontFamily fontWeight
 fontSize lineHeight letterSpacing transitionProperty transitionDuration transitionTimingFunction gap minWidth flex
 color height minHeight paddingInline paddingBlock borderRadius width outlineStyle outlineColor outlineWidth
 outlineOffset borderWidth opacity textAlign whiteSpace overflow textOverflow columnGap appearance borderColor
 caretColor flexShrink margin marginTop backgroundSize animationDuration animationTimingFunction animationDirection
 animationIterationCount animation backgroundPosition position flexWrap isolation zIndex pointerEvents padding
 flexDirection maxHeight overflowWrap clipPath rotate gridTemplateColumns boxShadow maxWidth marginBottom
 background backgroundColor backgroundImage backgroundRepeat paddingInlineStart paddingInlineEnd insetInlineStart
 insetInlineEnd paddingBlockStart paddingBlockEnd transform border inset alignSelf rowGap transition visibility
 userSelect objectFit gridTemplateRows backdropFilter`.split(/\s+/))
export const supportsRecipeProperty = (property: string) => properties.has(property)
const kebab = (key: string) => assertCssTokenName(key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase())
const quoted = (value: string) => JSON.stringify(assertCssTokenName(value))
const native: Record<string, string> = {
  hover: ':hover:not([data-static-state])', pressed: ':active:not([data-static-state])', focused: ':focus-within:not([data-static-state])',
  selected: '[aria-pressed=true],[aria-selected=true],[data-state=checked],[data-state=on]',
  disabled: ':disabled,[aria-disabled=true],[data-disabled]:not([data-disabled=false])',
  highlighted: '[data-highlighted]', indeterminate: ':indeterminate',
}
function stateSelector(state: string, conditionalHover=false) {
  const attr = '[data-state~=' + quoted(state) + ']'
  const pseudo = conditionalHover && state === 'hover'
    ? ':hover:not([data-static-state]):not([data-alma-project]:not([data-alma-hover]) *)'
    : native[state]
  return pseudo ? ':is(' + attr + ',' + pseudo + ')' : attr
}

export function recipeClass(id: string, prefix: string) {
  return kebab(prefix) + '-' + kebab(id === 'Progressbar' ? 'ProgressBar' : id)
}

function declarationWriter(id:string,indicator:boolean,options:WebOptions) {
  const name = recipeClass(id, options.prefix)
  const local = '--_' + name + '-'
  const params = new Set<string>()
  const keyframes = new Set<string>()
  const inputs: Record<string, string> = {
    parentRadius: 'var(--' + options.prefix + '-control-parent-radius, var(' + local + 'radius, 0px))',
    parentHeight: 'var(--' + options.prefix + '-control-parent-height, var(' + local + 'height, 0px))',
    parentInset: 'var(--' + options.prefix + '-control-parent-inset, 0px)',
    height: '0px', rootRadius: 'var(' + local + 'radius, 0px)', depth: '0', progress: '0%',
    referenceWidth: 'var(--reference-width, 0px)', availableHeight: 'var(--available-height, 100vh)',
    selectedWidth: '0px', selectedHeight: '0px', selectedX: '0px', selectedY: '0px',
    selectedColor: 'transparent', channelGradient: 'none',
  }
  function css(value: StyleValue): string {
    if (typeof value !== 'object') return assertCssFragment(String(value), true)
    if ('token' in value) {
      const ref = options.resolve(value.token, value.field)
      if (!ref) throw Error('Missing recipe dependency ' + value.token + ' in ' + id)
      return assertCssFragment(ref, true)
    }
    if ('input' in value) {
      const key = local + kebab(value.input)
      params.add(key)
      return 'var(' + key + (Object.hasOwn(inputs, value.input) ? ', ' + inputs[value.input] : '') + ')'
    }
    const args = value.args.map(css)
    if (value.op === 'linearGradient') {
      const stops = [args[0]]
      for (let i = 1; i < args.length; i += 2) stops.push(args[i] + ' ' + args[i + 1])
      return 'linear-gradient(' + stops.join(', ') + ')'
    }
    if (value.op === 'min' || value.op === 'max')
      return value.op + '(' + args.map(arg => arg === '0' ? '0px' : arg).join(', ') + ')'
    if (!Object.hasOwn(operators, value.op)) throw Error('Unsupported recipe operation')
    return 'calc(' + args.join(' ' + operators[value.op] + ' ') + ')'
  }
  function declarations(slot: string, source: SlotStyles[string], geometry: boolean) {
    const result = new Map<string, string>()
    const put = (key: string, value: string) => result.set(key, assertCssFragment(value, true))
    for (const [property, value] of Object.entries(source)) {
      if (typeof value === 'object' && 'token' in value) {
        const expected = propertyKind(property)
        const source = tokenKind(value.token)
        // Structural CSS also uses height to draw separators and spacing strips.
        // Authoring checks overrides before they reach this lower-level compiler.
        const thickness = property === 'height' && (source === 'strokeWidth' || source === 'spacing')
        if (expected && !thickness) assertBinding(id + '.' + slot + '.' + property, value.token, expected)
      }
      let output = css(value)
      const api = options.overrides?.[slot + '.' + property]
      if (api) output = 'var(--' + name + '-' + kebab(api) + ', ' + output + ')'
      switch (property) {
        case 'strokePlacement':
          if (value !== 'inside') throw Error('Unsupported stroke placement')
          put('box-shadow', 'inset 0 0 0 var(' + local + 'stroke, 0px) var(' + local + 'border, transparent)')
          break
        case 'strokeWidth': put(local + 'stroke', output); break
        case 'strokeColor': put(local + 'border', output); break
        case 'backdropBlur': put('backdrop-filter', 'blur(' + output + ')'); break
        case 'inlinePosition': put('inset-inline-start', output); break
        case 'translateX': case 'translateY':
          put('transform', 'translate(' + css(source.translateX ?? 0) + ', ' + css(source.translateY ?? 0) + ')')
          break
        case 'animationProperty': {
          if (typeof value !== 'string' || !properties.has(value)) throw Error('Invalid animation property')
          const animation = name + '-' + kebab(slot) + '-' + keyframes.size
          keyframes.add('@keyframes ' + animation + ' {from{' + kebab(value) + ':' + css(source.animationFrom) +
            '}to{' + kebab(value) + ':' + css(source.animationTo) + '}}')
          put('animation-name', animation)
          break
        }
        case 'animationFrom': case 'animationTo': break
        default:
          if (!properties.has(property)) throw Error('Unsupported recipe property ' + property)
          put(kebab(property), output)
          if (slot === 'root' && geometry && property === 'height') put(local + 'height', output)
          if (slot === 'root' && geometry && property === 'borderRadius') put(local + 'radius', output)
          if (slot === 'root' && property === 'borderRadius' && indicator) put(local + 'root-radius', output)
          if (property === 'background' && typeof value === 'object' && 'token' in value)
            for (const [key, layer] of Object.entries(options.background?.(value.token) ?? {})) put(kebab(key), layer)
      }
    }
    return [...result].map(([key, value]) => key + ':' + value).join(';')
  }
  return {declarations,local,params,keyframes}
}

/** Adapters with their own native part selectors use the same verified declaration writer. */
export function compileRecipePart(id:string,slot:string,source:SlotStyles[string],options:WebOptions) {
  const writer=declarationWriter(id,false,options)
  const body=writer.declarations(slot,source,false)
  if(writer.keyframes.size || writer.params.size)throw Error('Dynamic declarations require the complete recipe')
  return body
}

/** Compile ordered, independent axes. All conditions have zero specificity.
 * Scope limits prevent part selectors crossing a nested instance boundary. */
export function compileRecipe(recipe: VisualRecipe, options: WebOptions): string {
  const { styles } = recipe
  const name = recipeClass(recipe.id, options.prefix)
  const root = '.' + name
  const rules: { selectors: string[], body: string, media?: string, parent?: string }[] = []
  const {declarations,local,params,keyframes}=declarationWriter(recipe.id,!!styles.base.indicator,options)
  function add(selector: string, body: string, media?: string, parent?: string) {
    if (!body) return
    const previous = rules.at(-1)
    // An unsupported vendor pseudo-element invalidates an entire selector list.
    if (previous?.body === body && previous.media === media && previous.parent === parent && !selector.includes('::-') &&
        !previous.selectors.some(part => part.includes('::-'))) {
      if (!previous.selectors.includes(selector)) previous.selectors.push(selector)
    } else rules.push({ selectors: [selector], body, media, parent })
  }
  const priorities = styles.statePriority
  // Index the ordered rules once. Overlapping compounds must select only the
  // winning state, even when the declarations in that state are sparse.
  const order = new Map(styles.compoundVariants.map((rule,i)=>[rule.when,i]))
  const byState = new Map(priorities.map(state => [state, styles.compoundVariants.filter(rule => rule.when.state === state)]))
  function emit(slots: SlotStyles, when: Selection = {}, kind: 'geometry' | 'state' | 'compound' | 'variant' = 'variant') {
    const clauses: string[] = []
    for (const [axis, choice] of Object.entries(when)) {
      if (axis === 'state') {
        if (!priorities.includes(choice)) return
        continue
      }
      const choices = axis === 'size' ? styles.size : styles.variants[axis]
      if (!choices || !Object.hasOwn(choices, choice)) return
      const attribute = 'data-' + kebab(axis)
      const match = '[' + attribute + '=' + quoted(choice) + ']'
      const absent = ':not([' + attribute + '])'
      let fallback = styles.defaults[axis] === choice ? ',' + absent : ''
      if (axis === 'density' || axis === 'viewport') {
        // Context scopes are emitted separately below for nearest-ancestor selection.
        fallback = ''
      }
      clauses.push(fallback ? ':is(' + match + fallback + ')' : match)
    }
    const state = when.state
    for (const [slot, source] of Object.entries(slots)) {
      const body = declarations(slot, source, kind === 'geometry')
      const item = slot === 'item' || slot === 'meta'
      let active = state && state !== styles.defaults.state ? stateSelector(state, options.conditionalHover) : ''
      if (state && kind === 'compound') {
        // A sparse state rule (e.g. clear while focused) must stop matching
        // when a higher state has no declaration for that part.
        const higher = priorities.slice(priorities.indexOf(state) + 1)
        const missing = higher.filter(s => !byState.get(s)!.some(rule => order.get(rule.when)! > order.get(when)! &&
          Object.keys(source).every(key => rule.set[slot]?.[key] !== undefined) &&
          Object.entries(rule.when).every(([axis, value]) => axis === 'state' || when[axis] === value)))
        if (missing.length) active += ':not(' + missing.map(state=>stateSelector(state,options.conditionalHover)).join(',') + ')'
      }
      const suffix = slot === 'root' ? [''] : [' .' + name + '__' + kebab(slot), ...options.parts?.[slot] ?? []]
      for (const part of suffix) {
        function selector(condition: string) {
          const test = condition + (item ? '' : active)
          return ':scope' + (test ? ':where(' + test + ')' : '') + part + (item && active ? ':where(' + active + ')' : '')
        }
        const condition = clauses.join('')
        if (kind === 'compound' && state && condition && slot === 'root') {
          const parent = ':scope:where(' + condition + ')'
          add(active ? '&:where(' + active + ')' : '&', body, undefined, parent)
        } else add(selector(condition), body)
        for (const axis of ['density', 'viewport', 'motion']) {
          const value = when[axis]
          if (!value) continue
          const attr = 'data-' + axis
          const index = Object.keys(when).filter(k => k !== 'state').indexOf(axis)
          const contextual = clauses.map((c,i) => i === index ? ':not([' + attr + '])' : c).join('')
          if (axis !== 'motion') {
            const boundary = '[' + attr + ']'
            const start = '[' + attr + '=' + quoted(value) + ']' + (styles.defaults[axis] === value ? ',:root:not(' + boundary + ')' : '')
            add(selector(contextual), body, '@scope (' + start + ') to (' + boundary + ')')
          }
          const breakpoint = recipe.responsive?.[value] as { minWidth?: string } | undefined
          if (axis === 'viewport' && breakpoint?.minWidth && /^\d+px$/.test(breakpoint.minWidth))
            add(selector(contextual), body, '@media (min-width:' + breakpoint.minWidth + ')')
          if (axis === 'motion' && value === 'reduced') add(selector(contextual), body, '@media (prefers-reduced-motion:reduce)')
        }
      }
    }
  }
  emit(styles.base, {}, 'geometry')
  for (const [size, slots] of Object.entries(styles.size)) emit(slots, { size }, 'geometry')
  for (const [axis, choices] of Object.entries(styles.variants))
    for (const [choice, slots] of Object.entries(choices)) emit(slots, { [axis]: choice })
  for (const state of priorities) emit(styles.states[state] ?? {}, { state }, 'state')
  // Preserve authored compound order. Guard sparse or out-of-order state
  // rules when a later rule cannot provide the winning state's declaration.
  for (const {when,set} of styles.compoundVariants) emit(set,when,'compound')
  const scope = '@scope (' + root + ') to (' + root + ')'
  for (const key of ['stroke','border','radius']) {
    if (rules.some(rule => rule.body.includes(local + key + ':'))) params.add(local + key)
  }
  const reset = [...params].map(key => key + ':initial').join(';')
  const output: string[] = [...keyframes]
  let current: string[] = reset ? [':scope{' + reset + '}'] : []
  const flush = () => {
    if (current.length) output.push(scope + '{\n' + current.join('\n') + '\n}')
    current = []
  }
  for (let i=0; i<rules.length; i++) {
    const { selectors, body, media, parent } = rules[i]
    if (parent) {
      // Only factor adjacent conditions. Moving a rule past a different
      // condition could change which overlapping mapping wins.
      const children: string[] = []
      do {
        const rule = rules[i++]
        children.push(rule.selectors.join(',') + '{' + rule.body + '}')
      } while (rules[i]?.parent === parent)
      i--
      current.push(parent + '{' + children.join('\n') + '}')
      continue
    }
    const rule = selectors.join(',') + '{' + body + '}'
    if (!media) current.push(rule)
    else { flush(); output.push(media + '{' + scope + '{' + rule + '}}') }
  }
  flush()
  return output.join('\n') + '\n'
}

export function compileRecipes(recipes: VisualRecipe[], options: WebOptions) {
  return recipes.map(recipe => compileRecipe(recipe, options)).join('')
}
