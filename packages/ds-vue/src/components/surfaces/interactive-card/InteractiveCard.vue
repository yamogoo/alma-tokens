<script setup lang="ts">
import {cardSeparator,provideSurfaceSeparator} from '../../../composables/surfaceBorder'
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import {useCardSurface,type CardTreatment} from '../../../composables/cardSurface'
import MaterialLayer from '../surface/MaterialLayer.vue'
import {useMaterial} from '../../../composables/material'
import { computed, useAttrs } from 'vue'
import { safeLinkHref, safeLinkRel } from '../../../composables/safeLink'
defineOptions({ name: 'InteractiveCard', inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    /** A destination renders a native link; otherwise the card is a native button. */
    href?: string
    intent?: string
    material?: string
    treatment?: CardTreatment
    /** Controlled selection, independent of keyboard focus. */
    selected?: boolean
    disabled?: boolean
    /** Explicit visual state for previews; normally use native hover/active and selected/disabled. */
    state?: 'default' | 'hover' | 'pressed' | 'focused' | 'selected' | 'disabled'
  }>(),
  {
    href: undefined,
    intent: 'neutral',
    treatment: 'solid',
    selected: undefined,
    disabled: false,
    state: undefined,
  },
)
defineSlots<{ default(): unknown }>()
const emit = defineEmits<{ click: [event: MouseEvent] }>()
const attrs = useAttrs()
const surface=useMaterial('Surface',props)
const channels=useCardSurface(props,true)
const destination = computed(() => safeLinkHref(props.href))
const forwarded = () => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== 'rel'))
const isDisabled = computed(() => props.disabled || props.state === 'disabled')
const isSelected = computed(() => props.selected || props.state === 'selected')
const visualState = computed(() =>
  isDisabled.value ? 'disabled' : (props.state ?? (isSelected.value ? 'selected' : 'default')),
)
// Native links use Enter; native buttons use Enter/Space. Disabled links cannot navigate.
function guardDisabled(event: MouseEvent) {
  if (!isDisabled.value) return
  event.preventDefault()
  event.stopImmediatePropagation()
}
function activate(event: MouseEvent) {
  if (!isDisabled.value) emit('click', event)
}
provideSurfaceSeparator(()=>cardSeparator(props.intent,props.treatment,visualState.value))
</script>

<template>
  <component
    v-bind="forwarded()"
    :is="href !== undefined ? ark.a : ark.button"
    :class="`${dsPrefix}-interactive-card`"
    :href="isDisabled ? undefined : destination" :rel="href === undefined ? undefined : safeLinkRel(attrs.target, attrs.rel)"
    :type="href === undefined ? 'button' : undefined"
    :disabled="href === undefined ? isDisabled : undefined"
    :role="href !== undefined && isDisabled ? 'link' : undefined"
    :aria-disabled="isDisabled || undefined"
    :aria-current="href !== undefined && isSelected && !isDisabled ? 'true' : undefined"
    :aria-pressed="
      href === undefined && (selected !== undefined || state === 'selected')
        ? isSelected
        : undefined
    "
    :tabindex="isDisabled ? -1 : undefined"
    :data-intent="intent"
    :data-treatment="treatment"
    :style="channels"
    :data-card-surface="channels ? '' : undefined"
    :data-state="visualState"
    :data-forced-state="state !== undefined ? '' : undefined"
    :data-disabled="isDisabled ? '' : undefined"
    @click.capture="guardDisabled"
    @click="activate"
  >
    <component :is="href === undefined ? 'span' : 'div'" :class="`${dsPrefix}-interactive-card__surface`">
      <MaterialLayer v-if="surface" :surface="surface"/>
      <slot />
    </component>
  </component>
</template>

<style src="../../../styles/recipes/interactiveCardTokens.scss" lang="scss" />
<style src="../../../styles/recipes/interactiveCard.scss" lang="scss" />
