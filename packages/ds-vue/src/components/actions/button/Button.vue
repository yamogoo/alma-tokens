<script setup lang="ts">
import MaterialLayer from '../../surfaces/surface/MaterialLayer.vue'
import { useMaterial } from '../../../composables/material'
import type { MaterialValues } from '@alma-tokens/tokens/materials'
import { ark } from '@ark-ui/vue/factory'
import { useAlmaTheme } from '../../../composables/useAlmaTheme'
import { computed, useAttrs, getCurrentInstance, inject, provide, h, type Slots } from 'vue'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { buttonAttributes, buttonClasses, type ButtonContract } from '../../../contracts/button'
const props = withDefaults(defineProps<ButtonContract & { material?: string; materialOverrides?: Partial<MaterialValues>; as?: 'button' | 'div' }>(), {
  as: 'button',
  type: 'button',
  pressed: false,
})
const { theme } = useAlmaTheme()
// Pass only selected axes to buttonAttributes. Materializing built-ins would
// opt legacy buttons into the surface contract.
const visual = computed<ButtonContract>(() => {
  const { overrides } = theme.value
  const defaults = overrides.components?.Button?.defaults
  return {
    ...props,
    intent: props.intent ?? (props.variant === 'transparent' ? undefined : defaults?.intent),
    treatment: props.treatment ?? (props.variant ? undefined : defaults?.treatment),
    prominence: props.prominence ?? defaults?.prominence,
    radiusStrategy: props.radiusStrategy ?? defaults?.radiusStrategy,
    insetInlineStart: props.insetInlineStart ?? defaults?.insetInlineStart,
    insetInlineEnd: props.insetInlineEnd ?? defaults?.insetInlineEnd,
    size: props.size ?? defaults?.size ?? overrides.defaults?.control?.size,
  }
})
// An explicitly supplied pressed prop enables toggle semantics. Native Enter/Space activate both kinds of button.
const attrs = useAttrs()
const instance = getCurrentInstance()
function attributes() {
  const internal = props.intent === undefined && attrs['data-button-binding'] === 'trigger'
  const attributes = buttonAttributes(visual.value, instance?.vnode.props?.pressed != null, internal)
  const intent = attributes['data-button-intent']
  const policy = theme.value.overrides.controlSurface
  const available = policy?.buttonIntents ?? policy?.intents
  if (available && intent && !available.includes(intent === 'neutralInverse' ? 'neutral-inverse' : intent))
    throw Error('Unavailable ControlSurface.' + intent)
  if (policy && !internal) {
    const level = policy.prominence
    if (props.prominence === 'medium' || (!level && props.prominence))
      throw Error('Unavailable ControlSurface prominence')
    attributes['data-button-prominence'] = attributes['data-prominence'] = level ? props.prominence ?? level : undefined
  }
  if (props.as === 'button') return attributes
  return { ...attributes, 'data-static-state': true, disabled: undefined, 'aria-pressed': undefined, 'data-button-state': attributes['data-button-state'] ?? 'default', 'aria-disabled': props.disabled || props.state === 'disabled' || undefined }
}
// Let the nested action finish on its own element. Stop bubbling at the slot
// so ordinary text and decorative icons still activate the outer control.
function isolateButton(event: Event) {
  const target = event.target
  const slot = event.currentTarget
  if (!(target instanceof Element) || !(slot instanceof Element)) return
  const button = target.closest('button, [role="button"], [data-button-intent]')
  if (button && slot.contains(button)) event.stopPropagation()
}
function isolateActivation(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ' ') isolateButton(event)
}
const slotEvents = computed(() => props.as === 'div' ? {
  pointerdown: isolateButton, pointerup: isolateButton, pointercancel: isolateButton,
  pointermove: isolateButton, pointerover: isolateButton, pointerout: isolateButton,
  mousedown: isolateButton, mouseup: isolateButton, click: isolateButton, dblclick: isolateButton,
  keydown: isolateActivation, keyup: isolateActivation,
} : {})

defineSlots<{
  /** Button label. For icon-only buttons, also supply an accessible name. */
  default?(): unknown
  /** Optional content before the label, such as an icon or text. */
  'leading-slot'?(): unknown
  /** Optional content after the label, such as an icon or text. */
  'trailing-slot'?(): unknown
}>()

const surface = useMaterial('Button', props)
// A composition can decorate this Button's paint layer. Never pass the boundary on to slotted buttons.
const layer = inject<((attrs:Record<string,unknown>, children:Slots)=>ReturnType<typeof h>) | null>('alma:button-visual', null)
if (layer) provide('alma:button-visual', null)
const Paint = (_:unknown, {slots}:{slots:Slots}) => {
  if (!layer) return slots.default?.()
  const data = Object.fromEntries(Object.entries(attributes()).filter(([k])=>k.startsWith('data-')))
  return layer({...data, class: buttonClasses(visual.value)}, slots)
}
</script>
<template>
  <component :is="as === 'div' ? ark.div : ark.button" :type="as === 'button' ? type : undefined" :role="as === 'div' ? 'group' : undefined" :class="buttonClasses(visual)" v-bind="attributes()" :data-motion-hit="layer ? true : undefined">
    <Paint>
    <MaterialLayer v-if="surface" :surface="surface" />
    <span v-if="$slots['leading-slot']" :class="`${dsPrefix}-button__slot`" data-slot="leading" v-on="slotEvents"
      ><slot name="leading-slot"
    /></span>
    <span v-if="$slots.default" :class="`${dsPrefix}-button__label`" v-on="slotEvents"><slot /></span>
    <span v-if="$slots['trailing-slot']" :class="`${dsPrefix}-button__slot`" data-slot="trailing" v-on="slotEvents"
      ><slot name="trailing-slot"
    /></span>
    </Paint>
  </component>
</template>

<style src="../../../styles/recipes/button.scss" lang="scss" />
