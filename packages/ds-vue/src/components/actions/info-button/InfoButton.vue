<script setup lang="ts">
import type { RadiusStrategy } from '../../../contracts/control'
import type { TooltipSize } from '../../../contracts/visual'
import Tooltip from '../../overlays/tooltip/Tooltip.vue'
import IconButton from '../icon-button/IconButton.vue'

withDefaults(defineProps<{
  label?: string
  disabled?: boolean
  size?: 'sm' | 'md' | 'lg' | 'xl'
  tooltipSize?: TooltipSize
  radiusStrategy?: RadiusStrategy
}>(), { label: 'More information', size: 'sm' })
</script>
<template>
  <Tooltip open-on-click :size="tooltipSize">
    <IconButton name="questionmark_fill_300" class="info-button" :label="label" :disabled="disabled" :size="size" :radius-strategy="radiusStrategy" />
    <template #content><slot name="content"><slot /></slot></template>
  </Tooltip>
</template>

<style src="../../../styles/recipes/infoButton.scss" lang="scss" scoped />
