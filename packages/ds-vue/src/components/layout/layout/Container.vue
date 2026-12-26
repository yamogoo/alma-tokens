<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import type { Bounds } from '@alma-tokens/tokens/layout'
import { useLayout, type ContainerOptions, type LayoutOptions } from './useLayout'
import { useMaterial } from '../../../composables/material'
import MaterialLayer from '../../surfaces/surface/MaterialLayer.vue'
const props = defineProps<Bounds & LayoutOptions & ContainerOptions>()
const { root, style, config } = useLayout(props, 'container')
const layer = useMaterial('Surface', { get material() { return config.value.material } })
</script>
<template>
  <div ref="root" :class="dsPrefix + '-container'" :data-preset="preset" :data-surface="config.surface"
    :data-border="config.borderRecipe ?? config.surface" :data-radius="config.radiusStrategy" :style="style">
    <MaterialLayer v-if="config.material && layer" :surface="layer" />
    <slot />
  </div>
</template>
<style src="../../../styles/recipes/container.scss" lang="scss" scoped />
