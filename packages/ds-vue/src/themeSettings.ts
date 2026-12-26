import { resolveAppearanceValues, validateRoleBindings, type RoleBindings } from '@alma-tokens/tokens/appearance'
import { getAlmaFoundationProfile } from '@alma-tokens/foundations'
import { defaultBackgrounds } from '@alma-tokens/tokens/backgrounds'
import { colorAlgorithms, DEFAULT_COLOR_PROFILE, generateColors, type ScaleProfile } from '@alma-tokens/colors'
import { legacyTypographyBindings, createTypographyConfig, generateTypography, type TypographyConfig } from '@alma-tokens/typography'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { isTokenPath, profileValue, themeColorSteps, type TokenPath } from '@alma-tokens/tokens/theme'

type RoleName<P> = P extends `color.role.${infer Role}.${number}` ? Role : never
type Seed = string | {
  readonly hex: string
  readonly algorithm?: ScaleProfile
  readonly samples?: Readonly<Record<string, string>>
}
export interface ThemeFont extends Partial<Pick<TypographyConfig, 'semanticScale' | 'readingProfile' | 'model' | 'baseSize' | 'scale' | 'lineHeightMode' | 'weights' | 'calibration'>> {
  readonly sans?: string
  readonly display?: string
  readonly heading?: string
  readonly mono?: string
  readonly enabledRoles?: readonly string[]
}
export interface ThemeExtensions {
  readonly roles?: Readonly<Record<string, string>>
  readonly tokens?: Readonly<Record<string, string | number | { readonly path: string }>>
}
export interface AppearanceOverrides {
  readonly roles?: RoleBindings
}
export interface ThemeSettings {
  readonly light?: AppearanceOverrides
  readonly dark?: AppearanceOverrides
  readonly colors?: Readonly<Record<string, Seed>>
  readonly colorProfile?: ScaleProfile
  readonly roles?: Partial<Record<RoleName<TokenPath>, string>>
  readonly font?: ThemeFont
  readonly extends?: ThemeExtensions
}

const prefix = '--' + dsPrefix + '-'
const hex = (value: string) => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value)
export function variable(path: string) {
  if (typeof path !== 'string' || !/^[a-z0-9][\w-]*(?:\.[a-z0-9][\w-]*)*$/i.test(path))
    throw Error('Invalid theme path ' + path)
  return prefix + path.replaceAll('.', '-')
}

export function frostDeclarations(result: Map<string, string>) {
  const blur = getAlmaFoundationProfile('desktop-modern-ide').values.blur
  for (const [path, effect] of Object.entries(defaultBackgrounds('alma-frost'))) {
    const index = Number(effect.blur?.split('/')[1]) - 1
    const key = variable(path.replaceAll('/', '.'))
    result.set(key, blur[index] + 'px')
    result.set(key.replace(/-blur$/, '-filter'), 'blur(var(' + key + '))')
  }
  // Only Solid exceeds the Frost ceiling in the bundled Vue profile.
  for (const state of ['default', 'hover', 'pressed', 'focused', 'selected', 'disabled']) {
    result.set(prefix + 'opacity-surface-solid-' + state + '-background', 'var(' + prefix + 'opacity-alpha-40)')
  }
}

export function themeDeclarations(settings: ThemeSettings) {
  const { colors = {}, roles = {}, colorProfile = DEFAULT_COLOR_PROFILE } = settings
  if (!colorAlgorithms.includes(colorProfile)) throw Error('Unknown color profile ' + colorProfile)
  const result = new Map<string, string>()
  const sources = Object.entries(colors).map(([name, seed]) => {
    if (!seed || typeof seed !== 'string' && (typeof seed !== 'object' || Object.keys(seed).some(key => !['hex', 'algorithm', 'samples'].includes(key))))
      throw Error('Invalid color seed ' + name)
    const { hex: value, algorithm } = typeof seed === 'string' ? { hex: seed } : seed
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(name) || !hex(value) || (algorithm !== undefined && !colorAlgorithms.includes(algorithm)))
      throw Error('Invalid color seed ' + name)
    return { id: name, name, hex: value, algorithm, role: '' }
  })
  for (const color of generateColors({ profile: colorProfile, sources, steps: [...themeColorSteps] })) {
    const [name, step] = color.name.split('/')
    const seed = colors[name]
    const value = typeof seed === 'string' ? color.hex : seed.samples?.[step] ?? color.hex
    if (!hex(value)) throw Error('Invalid color sample ' + color.name)
    result.set(variable('color.palette.' + name + '.' + step), value)
  }
  const defaults = { ...roles, ...settings.extends?.roles }
  const hasPalette = (name: string) => Object.hasOwn(colors, name) || isTokenPath('color.palette.' + name + '.500')
  const builtin = (role: string) => isTokenPath('color.role.' + role + '.500')
  for (const role of Object.keys(defaults)) {
    if (builtin(role) ? Object.hasOwn(settings.extends?.roles ?? {}, role) : Object.hasOwn(roles, role))
      throw Error('Use roles for built-in roles and extends.roles for additional roles: ' + role)
  }
  validateRoleBindings(defaults, 'roles', hasPalette)
  for (const [path, value] of Object.entries(settings.extends?.tokens ?? {})) {
    const key = variable(path)
    if (result.has(key) || profileValue(key, 'light', 'default') !== undefined || key.startsWith(prefix + 'typography-'))
      throw Error('Expected a new token at extends.tokens.' + path)
    if (value && typeof value === 'object' && Object.keys(value).length === 1 && typeof value.path === 'string')
      result.set(key, 'var(' + variable(value.path) + ')')
    else if (typeof value === 'number' && Number.isFinite(value) ||
      typeof value === 'string' && /^(?:#[a-f\d]{3,4}|#[a-f\d]{6}(?:[a-f\d]{2})?|[\w.-]+%?|oklch\([\d.% /-]+\))$/i.test(value))
      result.set(key, String(value))
    else throw Error('Invalid value at extends.tokens.' + path)
  }
  // Materialize seeds once. Each appearance only installs aliases over those scales.
  return (mode: 'light' | 'dark') => {
    const declarations = new Map(result)
    const overrides = settings[mode]?.roles
    validateRoleBindings(overrides, mode + '.roles', hasPalette, role => builtin(role) || Object.hasOwn(defaults, role))
    for (const [role, palette] of Object.entries(resolveAppearanceValues(undefined, defaults, overrides))) {
      for (const step of themeColorSteps) {
        const key = variable('color.role.' + role + '.' + step)
        if (declarations.has(key)) throw Error('Duplicate role ' + role)
        declarations.set(key, 'var(' + variable('color.palette.' + palette + '.' + step) + ')')
      }
    }
    return declarations
  }
}

const defaults = createTypographyConfig()
function family(value: string) {
  if (typeof value !== 'string' || !value.trim() || /[<>;{}\x00-\x1f]/.test(value)) throw Error('Invalid font family')
  return JSON.stringify(value)
}
export function fontDeclarations(font: ThemeFont, result: Map<string, string>) {
  const { sans = defaults.sansFont, display = sans, heading = sans, mono = defaults.monoFont, ...options } = font
  const config = {
    ...defaults, ...options, sansFont: sans, displayFont: display, headingFont: heading, monoFont: mono,
    enabledRoles: [...(options.enabledRoles ?? defaults.enabledRoles)], weights: { ...defaults.weights, ...font.weights },
  }
  if (![config.baseSize, config.scale].every(n => Number.isFinite(n) && n > 0)) throw Error('Expected positive font size and scale')
  const root = prefix + 'typography-'
  for (const [key, value] of Object.entries({ sans, display, mono })) result.set(root + key + '-fontfamily', family(value))
  // Deprecated selectors in the standalone Vue profile remain consumers only.
  // Keep these out of the canonical generator and DTCG inventory.
  if(config.semanticScale===1)for(const [old,id] of Object.entries(legacyTypographyBindings)){
    // The XL tab is the only remaining direct heading-sm consumer in this profile.
    const target=old==='heading-sm'?'label-lg':id
    for(const field of ['fontfamily','fontsize','fontweight','lineheight','letterspacing'])
      result.set(root+old+'-'+field,'var('+root+target+'-'+field+')')
  }
  if(config.semanticScale===1)for(const field of ['fontsize','fontweight'])
    result.set(root+'tab-xl-'+field,'var('+root+'label-lg-'+field+')')
  for (const row of generateTypography(config)) {
    const name = root + row.id + '-'
    if (!/^[a-zA-Z0-9-]+$/.test(row.id)) throw Error('Invalid typography role')
    result.set(name + 'fontfamily', family(row.fontFamily))
    for (const field of ['fontSize', 'fontWeight', 'lineHeight', 'letterSpacing'] as const) {
      if (!Number.isFinite(row[field])) throw Error('Invalid ' + field + ' for ' + row.id)
      result.set(name + field.toLowerCase(), row[field] + (field === 'fontWeight' ? '' : 'px'))
    }
  }
}
