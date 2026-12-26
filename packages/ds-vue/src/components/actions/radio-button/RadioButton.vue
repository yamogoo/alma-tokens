<script setup lang="ts">
import type { RadiusStrategy } from '../../../contracts/control'
import { RadioGroup, useRadioGroupContext } from '@ark-ui/vue/radio-group'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { computed } from 'vue'
import Text from '../../data-display/text/Text.vue'

defineOptions({ name: 'RadioButton' })
const props = defineProps<{
  /** Unique option value within the parent RadioGroup. */
  value: string
  /** Visible label. A default slot may provide richer content. */
  label?: string
  /** Accessible name when the control has no visible label. */
  ariaLabel?: string
  disabled?: boolean
  radiusStrategy?: RadiusStrategy
}>()
defineSlots<{ default?(): unknown }>()
const group = useRadioGroupContext()
const disabled = computed(() => group.value.getItemState({ value: props.value, disabled: props.disabled }).disabled)
</script>

<template>
  <RadioGroup.Item :value="value" :disabled="disabled" :class="[`${dsPrefix}-radio-button`, `${dsPrefix}-radio-group__item`]">
    <RadioGroup.ItemHiddenInput />
    <RadioGroup.ItemControl :data-radius-strategy="radiusStrategy" :class="[`${dsPrefix}-radio-button__control`, `${dsPrefix}-radio-group__control`]" />
    <RadioGroup.ItemText v-if="label || $slots.default" as-child>
      <Text variant="label-md" :disabled="disabled"><slot>{{ label }}</slot></Text>
    </RadioGroup.ItemText>
    <RadioGroup.ItemText v-else :class="`${dsPrefix}-sr-only`">{{ ariaLabel ?? value }}</RadioGroup.ItemText>
  </RadioGroup.Item>
</template>

<style src="../../../styles/recipes/radioButton.scss" lang="scss" />
