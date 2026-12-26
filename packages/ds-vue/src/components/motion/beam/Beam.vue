<script lang="ts">
export const beamIntents = ['neutral', 'neutralInverse', 'accent', 'action', 'danger', 'success', 'warning', 'info'] as const
export type BeamIntent = typeof beamIntents[number]
</script>

<script setup lang="ts">
import { useMotionLoop } from '../../../composables/motion'
import { computed, type CSSProperties } from 'vue'
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

const props = withDefaults(defineProps<{
  /** Override the amber light and its glow with a Surface intent. */
  intent?: BeamIntent
  /** Width of the illuminated contour. */
  size?: 'sm' | 'md' | 'lg'
  /** Duration of a full revolution in milliseconds. */
  duration?: number
  /** Keep the beam in its current position. */
  paused?: boolean
  /** Hide the decorative highlight. */
  disabled?: boolean
}>(), { size: 'md' })

const vMotionLoop = useMotionLoop('decoration-loop', {
  running: () => !props.disabled,
  paused: () => props.paused ?? false,
  duration: () => props.duration,
})
const style = computed<CSSProperties>(() => {
  const values: CSSProperties = {}
  if (props.intent) {
    values[`--${dsPrefix}-beam-color`] = `var(--${dsPrefix}-color-surface-${props.intent.toLowerCase()}-solid-high-default-border)`
  }
  if (props.duration !== undefined && Number.isFinite(props.duration) && props.duration > 0) {
    values[`--${dsPrefix}-beam-duration`] = `${props.duration}ms`
  }
  return values
})
</script>

<template>
  <ark.span
    v-motion-loop
    :class="`${dsPrefix}-beam`"
    :style="style"
    :data-intent="intent"
    :data-size="size"
    :data-paused="paused || undefined"
    :data-disabled="disabled || undefined"
    aria-hidden="true"
  >
    <span :class="`${dsPrefix}-beam__edge`" />
    <span :class="`${dsPrefix}-beam__glow`">
      <span :class="`${dsPrefix}-beam__blur`">
        <span :class="`${dsPrefix}-beam__edge`" />
      </span>
    </span>
  </ark.span>
</template>

<style src="../../../styles/recipes/beam.scss" lang="scss" />
