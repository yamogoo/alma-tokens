<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { useMotionLoop } from '../../../composables/motion'

const vMotionLoop = useMotionLoop('loading-spin')
withDefaults(defineProps<{ label?: string; size?: 'sm' | 'md' | 'lg' }>(), { size: 'md' })
</script>

<template>
  <ark.span v-motion-loop :class="`${dsPrefix}-spinner`" :data-size="size" :role="label ? 'status' : undefined" :aria-label="label" :aria-hidden="label ? undefined : true">
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M22 12A10 10 0 1 1 12 2" stroke="currentColor" stroke-linecap="round" />
    </svg>
  </ark.span>
</template>

<style src="../../../styles/recipes/spinner.scss" lang="scss" scoped />
