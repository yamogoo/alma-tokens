<script setup lang="ts">
import type { RadiusStrategy } from '../../../contracts/control'
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Icon from '../../data-display/icon/Icon.vue'

withDefaults(defineProps<{
  label?: string
  /** Render inside an Ark item that supplies the role, keyboard handling and selection. */
  as?: 'button' | 'div'
  active?: boolean
  /** Shows the selection indicator. */
  selected?: boolean
  disabled?: boolean
  radiusStrategy?: RadiusStrategy
  metaLabel?: string
}>(), { as: 'button', selected: undefined })

defineSlots<{
  leading?(): unknown
  default?(): unknown
  trailing?(): unknown
}>()
</script>

<template>
  <component
    :is="ark[as as keyof typeof ark]"
    :class="`${dsPrefix}-menu-item`"
    :type="as === 'button' ? 'button' : undefined"
    :disabled="as === 'button' ? disabled : undefined"
    :aria-pressed="as === 'button' ? selected : undefined"
    :data-active="active || undefined"
    :data-radius-strategy="radiusStrategy"
    :data-intent="active || selected ? 'accent' : 'action'"
  >
    <span v-if="$slots.leading" :class="`${dsPrefix}-menu-item__leading`"><slot name="leading" /></span>
    <span :class="`${dsPrefix}-menu-item__label`"><slot>{{ label }}</slot></span>
    <span v-if="metaLabel" :class="`${dsPrefix}-menu-item__meta`">{{ metaLabel }}</span>
    <span v-if="$slots.trailing || selected" :class="`${dsPrefix}-menu-item__trailing`"><slot name="trailing"><Icon v-if="selected" name="check" /></slot></span>
  </component>
</template>

<style src="../../../styles/recipes/menuItem.scss" lang="scss" scoped />
