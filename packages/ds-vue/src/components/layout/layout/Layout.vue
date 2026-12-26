<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, type CSSProperties } from 'vue'
import { layoutSpacing, type LayoutSpacing } from './layoutSpacing'

const props = withDefaults(defineProps<{
  as?: 'div' | 'section' | 'header' | 'footer' | 'main' | 'aside'
  layoutMode?: 'flex' | 'grid'
  orientation?: 'horizontal' | 'vertical'
  gap?: LayoutSpacing
  widthMode?: 'content' | 'container'
  heightMode?: 'content' | 'container'
  justifyContent?: string
  alignItems?: string
  gridTemplate?: string
  spacingTop?: LayoutSpacing | boolean
  spacingBottom?: LayoutSpacing | boolean
  spacingLeft?: LayoutSpacing | boolean
  spacingRight?: LayoutSpacing | boolean
}>(), { as: 'div', layoutMode: 'flex', orientation: 'vertical', gap: 'md' })

const style = computed<CSSProperties>(() => ({
  display: props.layoutMode,
  flexDirection: props.orientation === 'horizontal' ? 'row' : 'column',
  inlineSize: props.widthMode === 'container' ? '100%' : props.widthMode === 'content' ? 'fit-content' : undefined,
  blockSize: props.heightMode === 'container' ? '100%' : undefined,
  gap: layoutSpacing(props.gap),
  justifyContent: props.justifyContent,
  alignItems: props.alignItems,
  gridTemplate: props.gridTemplate,
  paddingBlockStart: layoutSpacing(props.spacingTop),
  paddingBlockEnd: layoutSpacing(props.spacingBottom),
  paddingInlineStart: layoutSpacing(props.spacingLeft),
  paddingInlineEnd: layoutSpacing(props.spacingRight),
}))
</script>

<template><component :is="ark[as as keyof typeof ark]" :class="`${dsPrefix}-layout`" :style="style"><slot /></component></template>

<style src="../../../styles/recipes/layout.scss" lang="scss" scoped />
