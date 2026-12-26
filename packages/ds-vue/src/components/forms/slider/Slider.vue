<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { useSlider } from '@ark-ui/vue/slider'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import {computed,inject} from 'vue'
import type { RadiusStrategy } from '../../../contracts/control'
import {fieldLabelKey} from '../../layout/field/context'
const model=defineModel<number>({default:0})
const props=withDefaults(defineProps<{min?:number;max?:number;step?:number;label?:string;disabled?:boolean;radiusStrategy?:RadiusStrategy}>(),{min:0,max:100,step:1})
const progress = computed(() => props.max > props.min ? Math.max(0, Math.min(100, (model.value - props.min) / (props.max - props.min) * 100)) : 0)
const fieldLabel=inject(fieldLabelKey,undefined),label=computed(()=>props.label??fieldLabel?.value??'Value')
const slider = useSlider(computed(() => ({
  value: [model.value],
  min: props.min,
  max: props.max,
  step: props.step,
  disabled: props.disabled,
  onValueChange: ({ value }) => { model.value = value[0] },
})))
const rootProps = computed(() => {
  const { style, ...root } = slider.value.getRootProps()
  return root
})
</script>
<template><ark.input v-bind="rootProps" :class="`${dsPrefix}-slider`" :data-radius-strategy="radiusStrategy" :style="{ [`--_${dsPrefix}-slider-progress`]: progress + '%', [`--${dsPrefix}-slider-progress`]: progress + '%' }" type="range" :value="slider.value[0]" @input="slider.setThumbValue(0, ($event.target as HTMLInputElement).valueAsNumber)" :min="min" :max="max" :step="step" :aria-label="label" :disabled="disabled"/></template>


<style src="../../../styles/recipes/slider.scss" lang="scss" />
