<script setup lang="ts">
import { ref } from 'vue'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import type { InputSurfaceProps } from '../../../contracts/input'
import { inputHandle, type InputHandle } from '../../../composables/input'
import Input from '../input/Input.vue'

const props = defineProps<InputSurfaceProps & { type?: string }>()
defineSlots<{
  /** Bind inputProps to each adjacent Input in the group. */
  default?(scope: { inputProps: InputSurfaceProps & { type?: string } }): unknown
  'leading-slot'?(): unknown
  'trailing-slot'?(): unknown
}>()
const value = defineModel<string>()
const field = ref<InputHandle>()
defineExpose(inputHandle(field))
</script>

<template>
  <Input v-if="!$slots.default" ref="field" v-bind="props" v-model="value">
    <template v-if="$slots['leading-slot']" #leading-slot><slot name="leading-slot" /></template>
    <template v-if="$slots['trailing-slot']" #trailing-slot><slot name="trailing-slot" /></template>
  </Input>
  <div v-else :class="`${dsPrefix}-input-group`">
    <slot :input-props="props" />
  </div>
</template>

<style src="../../../styles/recipes/inputGroup.scss" lang="scss" />
