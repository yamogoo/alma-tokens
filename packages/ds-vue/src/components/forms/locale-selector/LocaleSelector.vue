<script setup lang="ts">
import type { RadiusStrategy } from '../../../contracts/control'
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

export interface LocaleOption {
  value: string
  label: string
  shortLabel?: string
}
withDefaults(
  defineProps<{
    modelValue: string
    options: readonly LocaleOption[]
    label: string
    compact?: boolean
    radiusStrategy?: RadiusStrategy
    selectClass?: string
  }>(),
  { compact: false, selectClass: undefined },
)
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>
<template>
  <ark.span :class="[`${dsPrefix}-locale-selector`, { [`${dsPrefix}-locale-selector--compact`]: compact }]">
    <slot name="icon" />
    <select
      :value="modelValue"
      :data-radius-strategy="radiusStrategy"
      :aria-label="label"
      :class="[`${dsPrefix}-locale-selector__select`, selectClass]"

      @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
    >
      <option
        v-for="option in options"
        :key="option.value"
        :value="option.value"
        :lang="option.value"
      >
        {{ compact ? (option.shortLabel ?? option.label) : option.label }}
      </option>
    </select>
  </ark.span>
</template>
<style src="../../../styles/recipes/localeSelector.scss" lang="scss" />
