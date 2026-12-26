import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { profileValue, type Appearance } from '@alma-tokens/tokens/theme'
import { inputDefaults, inputAxes } from '@alma-tokens/tokens/recipe-facets'

/** Convert the pinned Vue recipe to direct role/opacity expressions, once per mode.
 * Only the states and channels actually consumed by the native field are retained.
 * Custom public Surface overrides never become implicit internal recipes.
 */
function presetBindings(mode: Appearance) {
  const slots: Record<string,string> = {}
  const prefix = '--' + dsPrefix + '-'
  function bind(slot: string, path: string) {
    const expression = profileValue(prefix + 'color-surface-neutral-' + path, mode, 'default')
    if (!expression || !expression.includes(prefix + 'color-role-neutral-') ||
        expression.includes(prefix + 'color-surface-')) {
      throw Error('Activate ControlSurface.neutral or provide an explicit binding for ' + slot)
    }
    slots[prefix + slot] = expression
  }
  for (const state of ['default', 'hover', 'focused', 'pressed', 'disabled']) {
    for (const treatment of inputAxes.treatment) {
      for (const part of ['bg', 'border', 'fg']) {
        bind('input-' + treatment + '-' + state + '-' + part,
          [treatment, inputDefaults.prominence, state, part].join('-'))
      }
    }
    // The transparent search field owns a separate authored stroke.
    bind('search-' + state + '-border', 'solid-high-' + state + '-border')
  }
  return Object.freeze(slots)
}
const cache = new Map<Appearance, Readonly<Record<string,string>>>()
export function inputBindings(mode: Appearance) {
  if (!cache.has(mode)) cache.set(mode, presetBindings(mode))
  return cache.get(mode)!
}

/** Bind the selected, already validated intent to the same published channel names.
 * The pinned Vue profile supplies the original declarations for built-in intents. */
export function inputIntentBindings(intent: string, treatment: string, prominence?: 'low'|'medium'|'high') {
  if (prominence === 'medium') throw Error('Unavailable ControlSurface prominence')
  if (!/^[a-z][a-z0-9-]*$/.test(intent)) throw Error('Invalid Input intent ' + intent)
  const prefix = '--' + dsPrefix + '-color-'
  const variant = [intent.replace('neutral-inverse','neutralinverse'), treatment, prominence].filter(Boolean).join('-')
  const original = [intent.replace('neutral-inverse','neutralinverse'), treatment, prominence ?? inputDefaults.prominence].join('-')
  const slots: Record<string,string> = {}
  for (const state of ['default','hover','focused','pressed','disabled']) {
    for (const part of ['bg','border','fg']) {
      const key = state + '-' + part
      slots['--input-selected-' + key] = treatment==='outline' && !prominence
        ? 'var(' + prefix + 'controlsurface-' + variant + '-' + key + ')'
        : 'var(' + prefix + 'controlsurface-' + variant + '-' + key +
        ', var(' + prefix + 'surface-' + original + '-' + key + '))'
    }
  }
  return slots
}
