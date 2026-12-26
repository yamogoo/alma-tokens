<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { useProgress } from '@ark-ui/vue/progress'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed } from 'vue'
import { useMotionLoop } from '../../../composables/motion'
import { clamp } from '../../../utils/color'

const props = withDefaults(defineProps<{
  size?: 'md'
  value?: number
  max?: number
  ariaLabel?: string
}>(), { size: 'md', max: 1, ariaLabel: 'Progress' })

const limit = computed(() => Number.isFinite(props.max) && props.max > 0 ? props.max : 1)
const progress = computed(() => props.value === undefined || !Number.isFinite(props.value)
  ? undefined
  : clamp(props.value, 0, limit.value))
const vMotionLoop = useMotionLoop('loading-pending', { running: () => progress.value === undefined })
const progressApi = useProgress(computed(() => ({
  value: progress.value ?? null,
  min: 0,
  max: limit.value,
})))
</script>

<template>
  <ark.progress
    v-motion-loop
    v-bind="progressApi.getRootProps()"
    :class="`${dsPrefix}-progress-bar`"
    :data-size="size"
    :style="{ [`--_${dsPrefix}-progress-bar-progress`]: ((progress ?? 0) / limit * 100) + '%' }"
    :max="limit"
    :value="progressApi.value ?? undefined"
    :aria-label="ariaLabel"
  />
</template>

<style src="../../../styles/recipes/progressBar.scss" lang="scss" scoped />
