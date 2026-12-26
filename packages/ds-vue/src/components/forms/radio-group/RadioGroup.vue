<script setup lang="ts">
import type { RadiusStrategy } from '../../../contracts/control'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { RadioGroup } from '@ark-ui/vue/radio-group'
import RadioButton from '../../actions/radio-button/RadioButton.vue'
export interface RadioOption { value: string; label: string; disabled?: boolean }
defineProps<{ label: string; radiusStrategy?: RadiusStrategy; options?: readonly RadioOption[]; name?: string; disabled?: boolean; required?: boolean; orientation?: 'horizontal' | 'vertical' }>()
const value = defineModel<string | null>()
defineSlots<{ default?(): unknown }>()
</script>

<template>
  <RadioGroup.Root v-model="value" :class="`${dsPrefix}-radio-group`" :name="name" :disabled="disabled" :required="required" :orientation="orientation">
    <RadioGroup.Label :class="`${dsPrefix}-form-label`">{{ label }}</RadioGroup.Label>
    <div :class="`${dsPrefix}-radio-group__items`">
      <slot>
        <RadioButton v-for="option in options" :key="option.value" :value="option.value" :label="option.label" :disabled="option.disabled" :radius-strategy="radiusStrategy" />
      </slot>
    </div>
  </RadioGroup.Root>
</template>

<style src="../../../styles/recipes/radioGroup.scss" lang="scss" scoped />
