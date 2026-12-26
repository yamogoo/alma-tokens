import { resolveProduct, type Environment, type ProductRules } from '@alma-tokens/core-tokens/product'
import { inputPresentations, SURFACE_INTENTS, COLOR_TREATMENTS, PROMINENCES, inputAxes, insets } from './recipeFacets.ts'
import { dsPrefix } from './prefix.ts'

/** Project a resolved md recipe into a local web scope. Never install product overrides on :root. */
export function webProduct(rules: ProductRules, env: Environment, trace = false) {
  const result = resolveProduct(rules, { supported: ['Sheet', 'Popover'], ...env }, trace)
  const { Button, Input, Select } = result.components
  function choice<const T extends readonly string[]>(value: string, domain: T): T[number] {
    if (!domain.includes(value)) throw Error('Unsupported web product facet ' + value)
    return value
  }
  const radius = ['system','harmonic','full'] as const
  const style: Record<string, string> = {}
  function px(name: string, value: number) { style['--' + dsPrefix + '-' + name] = value + 'px' }
  for (const field of ['fontSize','lineHeight']) {
    px('typography-label-md-' + field.toLowerCase(), Input.properties['input.' + field].value)
    px('typography-body-sm-' + field.toLowerCase(), Input.properties['message.' + field].value)
  }
  px('product-target', Button.minimum)
  px('product-input-height', Input.height)
  px('sizing-archetype-control-md-height', Select.properties['trigger.height'].value)
  px('sizing-archetype-separator-default-borderwidth', Input.properties['root.borderWidth'].value)
  const block = rules.version === 1 ? ['root.paddingBlock'] : ['root.paddingBlockStart','root.paddingBlockEnd']
  for (const key of [...block,'root.paddingInlineStart','root.paddingInlineEnd','input.paddingInlineStart','input.paddingInlineEnd']) {
    px('product-' + key.replace('.', '-').toLowerCase(), Input.properties[key].value)
  }
  px('product-item-height', Select.properties['item.minHeight'].value)
  const { profile, appearance, density, platform } = result.context
  return {
    result,
    scope: { 'data-alma-product': '', 'data-alma-foundation-profile': profile,
      'data-theme': appearance, 'data-density': density, 'data-platform': platform, style },
    button: { size: 'md' as const, intent: choice(Button.facets.intent, SURFACE_INTENTS),
      treatment: choice(Button.facets.treatment, COLOR_TREATMENTS), ...(Button.facets.prominence!==undefined && {prominence: choice(Button.facets.prominence, PROMINENCES)}),
      radiusStrategy: choice(Button.facets.radiusStrategy, radius),
      insetInlineStart: choice(Button.facets.insetInlineStart, insets), insetInlineEnd: choice(Button.facets.insetInlineEnd, insets),
      'data-reserve-target': '',
      style: { ['--' + dsPrefix + '-product-button-height']: Button.properties['root.height'].value + 'px' } },
    input: { size: 'md' as const,
      ...(rules.recipes.Input.facets.presentation
        ? { presentation: choice(Input.facets.presentation,inputPresentations),
          ...(Input.facets.intent!==undefined && { intent: choice(Input.facets.intent,rules.recipes.Input.facets.intent) }) }
        : {intent: choice(Input.facets.intent, inputAxes.intent)}),
      treatment: choice(Input.facets.treatment, inputAxes.treatment), radiusStrategy: choice(Input.facets.radiusStrategy, radius) },
    select: rules.responsive ? { presentation: Select.presentation, radiusStrategy: choice(Select.facets.radiusStrategy, radius) } : {},
  }
}
