<script lang="ts">
import { computed, defineAsyncComponent, type Component, type VNode } from 'vue'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { useAlmaTheme } from '../../../composables/useAlmaTheme'
import { brandLogos } from '../../../contracts/brandLogos'
import { brandTitle, type BrandLogo } from '../../../brands'

const loaded = new Map<BrandLogo, Component>()
function artwork(key: BrandLogo) {
  if (!loaded.has(key)) loaded.set(key, defineAsyncComponent(brandLogos[key]))
  return loaded.get(key)
}

// Standard lockups come on a square artboard. Fit the painted area without
// stretching the artwork or reserving a square of whitespace in a button.
function fitWordmark(node: VNode) {
  const svg = node.el as SVGSVGElement
  if (!svg?.getBBox) return
  const { x, y, width, height } = svg.getBBox()
  if (width && height) svg.setAttribute('viewBox', `${x} ${y} ${width} ${height}`)
}
</script>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  /** A published alma-brands key, for example google_mark_default. */
  logo?: BrandLogo
  /** Follow the theme icon sizes or specify a height in pixels. */
  size?: 'sm' | 'md' | 'lg' | number
  /** Supply a localized accessible name when needed. */
  label?: string
  /** Hide the logo from assistive technology when nearby text names the company. */
  decorative?: boolean
  disabled?: boolean
}>(), { logo: 'google_mark_default' })
const { components } = useAlmaTheme()
const dimension = computed(() => props.size ?? components.value.AlmaBrand.size)
const key = computed(() => props.logo)
const standard = computed(() => key.value.includes('_standard_'))
</script>

<template>
  <span v-if="Object.hasOwn(brandLogos, key)" :class="`${dsPrefix}-alma-brand`" :data-logo="key" :data-size="dimension" :data-disabled="disabled"
    :style="typeof dimension === 'number' ? { '--logo-size': dimension + 'px' } : undefined"
    :role="decorative ? undefined : 'img'" :aria-hidden="decorative || undefined"
    :aria-label="decorative ? undefined : label || brandTitle(key)">
    <component :is="artwork(key)" :key="key" size="100%" decorative focusable="false"
      @vue:mounted="standard && fitWordmark($event)" />
  </span>
</template>

<style src="../../../styles/recipes/almaBrand.scss" lang="scss" scoped />
