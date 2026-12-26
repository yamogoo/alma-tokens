import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { profileValue, type Scope } from '@alma-tokens/tokens/theme'
import { themeScopes, type AlmaTheme } from '../theme'

const prefix = '--' + dsPrefix + '-'
const channels = { bg: 'background', fg: 'foreground', border: 'border' } as const

// Only the affected facets take precedence over the direct Figma bindings.
// Keep the var() on the button so local surface and button variables still win.
export function surfaceButtonRules(scope: Scope) {
  const rules = new Map<string, string>()
  for (const name of Object.keys(scope)) {
    if(/-border-(low|medium|high|separator)$/.test(name))continue
    if(name.startsWith(prefix+'color-controlsurface-')){
      const [, , intent, treatment, state, channel] = name.slice(prefix.length).split('-')
      const facet=channels[channel as keyof typeof channels]
      if(!facet)continue
      const selector=`:scope .${dsPrefix}-button[data-button-contract=surface][data-button-intent="${intent}" i][data-button-treatment=${treatment}]:not([data-button-prominence])`
      rules.set(selector,(rules.get(selector)??'')+`${prefix}button-surface-${state}-${facet}:var(${name});`)
      continue
    }
    if (!name.startsWith(prefix + 'color-surface-')) continue
    const [, , intent, treatment, prominence, state, channel] = name.slice(prefix.length).split('-')
    const facet = channels[channel as keyof typeof channels]
    const selector = `:scope .${dsPrefix}-button[data-button-contract=surface][data-button-intent="${intent}" i][data-button-treatment=${treatment}][data-button-prominence=${prominence}]`
    rules.set(selector, (rules.get(selector) ?? '') + `${prefix}button-surface-${state}-${facet}:var(${name});`)
  }
  return [...rules].map(([selector, css]) => `${selector}{${css}}`).join('')
}

// An implicit @scope starts at the style element's parent. No global ID, even
// across SSR roots. A nested provider installs its own complete patch.
export function themeStyles(theme: AlmaTheme, parent: AlmaTheme) {
  const scopes = themeScopes(theme)
  const outer = themeScopes(parent)
  const keys = new Set([scopes.light, scopes.dark, outer.light, outer.dark].flatMap(Object.keys))
  const platform=theme.platform?.scopes
  if(platform)for(const key of Object.keys(platform.default))keys.add(key)
  if (!keys.size) return ''
  // Shared scales are emitted once, including seeds without any role.
  const palettes = [...keys].filter(key => key.startsWith(prefix + 'color-palette-') &&
    scopes.light[key] !== undefined && scopes.light[key] === scopes.dark[key])
  for (const key of palettes) keys.delete(key)
  const colors = [...keys].filter(key => !key.startsWith(prefix + 'sizing-'))
  const sizes = [...keys].filter(key => key.startsWith(prefix + 'sizing-'))
  const rules: string[] = []
  if (palettes.length) {
    const css = palettes.map(key => key + ':' + scopes.light[key] + ';').join('')
    rules.push(`:scope[data-alma-theme],:scope [data-theme]{${css}}`)
  }
  for (const mode of ['light', 'dark'] as const) {
    const scope = scopes[mode]
    const inherited = `style(${prefix}theme-mode: ${mode})`
    const explicit = `[data-theme="${mode}"]`
    const values = (names: string[], density: 'default' | 'compact' | 'comfortable' = 'default') =>
      names.map(name => `${name}:${scope[name] ?? platform?.[density]?.[name] ?? profileValue(name, mode, density) ?? 'initial'};`).join('')
    const buttons = surfaceButtonRules(scope)
    if (buttons) rules.push(`@container ${inherited}{${buttons}}`)
    if (colors.length) {
      const css = values(colors)
      rules.push(`@container ${inherited}{:scope[data-alma-theme]:not([data-theme]){${css}}}`,
        `:is(:scope,[data-theme])${explicit}{${css}}`)
    }
    // Density and appearance are independent. A plain HTML boundary can
    // change either axis without specifying the other one.
    if (sizes.length) {
      const boundary = ':is(:scope,[data-density],[data-theme])'
      for (const density of ['default', 'compact', 'comfortable'] as const) {
        const css = values(sizes, density)
        const own = `[data-density="${density}"]`
        const inheritedSize = `style(${prefix}theme-density: ${density})`
        rules.push(
          `${boundary}${explicit}${own}{${css}}`,
          `@container ${inherited}{${boundary}:not([data-theme])${own}{${css}}}`,
          `@container ${inheritedSize}{${boundary}${explicit}:not([data-density]){${css}}}`,
          `@container ${inherited} and ${inheritedSize}{${boundary}:not([data-theme],[data-density]){${css}}}`,
        )
      }
    }
  }
  return `@scope to ([data-alma-theme]){${rules.join('')}}`
}
