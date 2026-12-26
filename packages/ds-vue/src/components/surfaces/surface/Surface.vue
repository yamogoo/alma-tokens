<script setup lang="ts">
import MaterialLayer from './MaterialLayer.vue'
import { useMaterial } from '../../../composables/material'
import type { MaterialValues } from '@alma-tokens/tokens/materials'
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
const props = withDefaults(defineProps<{ treatment?: 'solid'|'subtle'; material?: string; materialOverrides?: Partial<MaterialValues>; as?:string;disabled?:boolean}>(),{as:'div'})
const surface = useMaterial('Surface', props)
</script>
<template><component :is="ark[as as keyof typeof ark]" :class="`${dsPrefix}-card ${dsPrefix}-surface`" :data-disabled="disabled" :data-panel-treatment="treatment"><MaterialLayer v-if="surface" :surface="surface" />
    <slot/></component></template>

<style lang="scss" scoped>
@use '../../../../../tokens/scss/prefix' as *;
[data-panel-treatment='solid'] {
  background-color: var(--#{$prefix}-color-panel-bg);
  border-color: var(--#{$prefix}-color-panel-border);
}
[data-panel-treatment='subtle'] {
  background-color: var(--#{$prefix}-color-page-bg);
  border-color: var(--#{$prefix}-color-panel-border);
}
</style>
