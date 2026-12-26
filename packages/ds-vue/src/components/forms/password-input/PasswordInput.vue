<script setup lang="ts">
import type { RadiusStrategy } from '../../../contracts/control'
import { usePasswordInput } from '@ark-ui/vue/password-input'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, ref, useAttrs } from 'vue'
import Input, { type InputSize } from '../input/Input.vue'
import IconButton from '../../actions/icon-button/IconButton.vue'
import { inputHandle, type InputHandle } from '../../../composables/input'
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  modelValue?: string | number
  defaultValue?: string | number
  size?: InputSize
  radiusStrategy?: RadiusStrategy
  showLabel: string
  hideLabel: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const field = ref<InputHandle>()
const attrs = useAttrs()
const password = usePasswordInput(computed(() => ({
  disabled: attrs.disabled !== undefined && attrs.disabled !== false,
  ids: typeof attrs.id === 'string' ? { input: attrs.id } : undefined,
  translations: { visibilityTrigger: (visible: boolean) => visible ? props.hideLabel : props.showLabel },
})))
const visible = computed(() => password.value.visible)
const triggerProps = computed(() => {
  const { onPointerdown, tabindex, ...trigger } = password.value.getVisibilityTriggerProps() as Record<string, unknown>
  return trigger
})
defineExpose(inputHandle(field))
</script>
<template>
  <Input
    ref="field"
    v-bind="{ ...(password.getInputProps() as Record<string, unknown>), ...$attrs }"
    :model-value="modelValue"
    :default-value="defaultValue"
    :size="size"
    :radius-strategy="radiusStrategy"
    :type="visible ? 'text' : 'password'"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template v-if="$slots['leading-slot']" #leading-slot><slot name="leading-slot" /></template>
    <template #trailing-slot>
      <slot name="trailing-slot" />
      <IconButton
        v-bind="triggerProps"
        :class="`${dsPrefix}-password-input__toggle`"
        :name="visible ? 'eye-off' : 'eye'"
        size="xs"
        :label="visible ? hideLabel : showLabel"
        :pressed="visible"
        :disabled="$attrs.disabled !== undefined && $attrs.disabled !== false"
        @click="password.toggleVisible()"
      />
    </template>
  </Input>
</template>

<style src="../../../styles/recipes/passwordInput.scss" lang="scss" scoped />
