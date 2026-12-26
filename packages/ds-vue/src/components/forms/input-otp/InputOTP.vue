<script setup lang="ts">
import { computed } from 'vue'
import { PinInput } from '@ark-ui/vue/pin-input'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import type { InputSurfaceProps } from '../../../contracts/input'
import Input from '../input/Input.vue'
import InputGroup from '../input-group/InputGroup.vue'

const props = withDefaults(defineProps<InputSurfaceProps & {
  label: string
  length?: number
  type?: 'numeric' | 'alphabetic' | 'alphanumeric'
  name?: string
  mask?: boolean
  required?: boolean
}>(), { length: 6, type: 'numeric' })
const value = defineModel<string[]>({ default: () => [] })
const length = computed(() => Number.isFinite(props.length) ? Math.min(32, Math.max(1, Math.trunc(props.length))) : 6)
defineEmits<{ complete: [value: string] }>()
</script>

<template>
  <PinInput.Root
    v-model="value" :class="`${dsPrefix}-input-otp`" :count="length" :type="type" :name="name"
    :disabled="disabled" :read-only="readonly" :invalid="invalid" :mask="mask" :required="required" otp
    @value-complete="$emit('complete', $event.valueAsString)"
  >
    <PinInput.Label :class="`${dsPrefix}-form-label`">{{ label }}</PinInput.Label>
    <PinInput.Control as-child>
      <InputGroup
        v-slot="{ inputProps }" :class="`${dsPrefix}-input-otp__cells`"
        :size="size" :radius-strategy="radiusStrategy"
        :intent="intent" :presentation="presentation" :treatment="treatment" :prominence="prominence"
        :disabled="disabled" :readonly="readonly" :invalid="invalid" :success="success" :warning="warning"
      >
        <Input v-for="index in length" :key="index" v-bind="inputProps" :model-value="value[index - 1]">
          <template #control><PinInput.Input :index="index - 1" /></template>
        </Input>
      </InputGroup>
    </PinInput.Control>
    <PinInput.HiddenInput />
  </PinInput.Root>
</template>

<style lang="scss">
@use "../../../../../tokens/scss/prefix" as *;

.#{$prefix}-input-otp { display: grid; gap: var(--#{$prefix}-sizing-spacing-4); }
.#{$prefix}-input-otp__cells > .#{$prefix}-input {
  flex: none;
  width: auto;
  aspect-ratio: 1;
  padding-inline: 0;
  > input { width: 0; padding-inline: 0; text-align: center; }
}
</style>
