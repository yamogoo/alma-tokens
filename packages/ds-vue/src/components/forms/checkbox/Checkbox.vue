<script setup lang="ts">
import type { RadiusStrategy } from '../../../contracts/control'
import { ark } from '@ark-ui/vue/factory'
import { useCheckbox } from '@ark-ui/vue/checkbox'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, ref, useAttrs } from 'vue'

defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{
    modelValue?: boolean
    defaultValue?: boolean
    size?: 'sm' | 'md' | 'lg'
    radiusStrategy?: RadiusStrategy
    tone?: 'primary' | 'secondary'
    disabled?: boolean
  }>(),
  { modelValue: undefined, defaultValue: false, size: 'sm', tone: 'primary', disabled: false },
)
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const input = ref<HTMLInputElement>()
const attrs = useAttrs()
const checkbox = useCheckbox(computed(() => ({
  checked: props.modelValue,
  defaultChecked: props.defaultValue,
  disabled: props.disabled,
  ids: typeof attrs.id === 'string' ? { hiddenInput: attrs.id } : undefined,
  onCheckedChange: ({ checked }) => emit('update:modelValue', checked === true),
})))
const rootProps = computed(() => {
  const { 'for': htmlFor, onClick, ...root } = checkbox.value.getRootProps() as Record<string, unknown>
  return root
})
const inputProps = computed(() => {
  // The Alma control uses a native input covering the visible checkbox.
  const { style, onClick, checked, 'aria-labelledby': labelledBy, ...input } =
    checkbox.value.getHiddenInputProps() as Record<string, unknown>
  return input
})
function update(event: Event) {
  const handler = checkbox.value.getHiddenInputProps().onClick
  if (typeof handler === 'function') handler(event as PointerEvent)
}
defineExpose({ input, focus: () => input.value?.focus(), blur: () => input.value?.blur() })
</script>

<template>
  <ark.span v-bind="rootProps" :class="[`${dsPrefix}-checkbox`, $attrs.class]"  :data-size="size" :data-tone="tone">
    <input
      ref="input"
      v-bind="{ ...inputProps, ...$attrs }"
      type="checkbox"
      :checked="checkbox.checked"
      :disabled="disabled"
      @change="update"
    />
    <ark.span v-bind="checkbox.getControlProps()" :class="`${dsPrefix}-checkbox__control`" :data-radius-strategy="radiusStrategy" aria-hidden="true">
      <svg v-if="checkbox.checked" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8l3 3 7-7" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </ark.span>
  </ark.span>
</template>

<style src="../../../styles/recipes/checkbox.scss" lang="scss" />
