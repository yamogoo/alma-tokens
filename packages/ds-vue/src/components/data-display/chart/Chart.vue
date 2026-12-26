<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed } from 'vue'
import Text from '../text/Text.vue'

export interface ChartPoint { label: string; value: number }

const props = withDefaults(defineProps<{ label: string; data: readonly ChartPoint[]; type?: 'bar' | 'line' | 'area'; formatValue?: (value: number) => string; dataLabel?: string }>(), {
  type: 'bar',
  formatValue: (value: number) => new Intl.NumberFormat().format(value),
  dataLabel: 'Chart data',
})
const width = 640
const height = 240
const inset = 12
const points = computed(() => {
  const data = props.data.filter(point => Number.isFinite(point.value))
  const min = data.reduce((bound, point) => Math.min(bound, point.value), 0)
  const max = data.reduce((bound, point) => Math.max(bound, point.value), 0)
  const scale = Math.max(Math.abs(min), Math.abs(max)) || 1
  const span = (max / scale - min / scale) || 1
  const y = (value: number) => height - inset - ((value / scale - min / scale) / span) * (height - 2 * inset)
  const step = (width - 2 * inset) / Math.max(1, data.length)
  return { baseline: y(0), barWidth: step * 0.7, data: data.map((point, index) => ({ ...point, x: inset + (index + 0.5) * step, y: y(point.value) })) }
})
const line = computed(() => points.value.data.map(point => point.x + ',' + point.y).join(' '))
const area = computed(() => {
  const { data, baseline } = points.value
  return data.length ? data[0].x + ',' + baseline + ' ' + line.value + ' ' + data[data.length - 1].x + ',' + baseline : ''
})
</script>

<template>
  <ark.figure :class="`${dsPrefix}-chart`">
    <Text as="figcaption" variant="title-md">{{ label }}</Text>
    <svg v-if="points.data.length" :viewBox="'0 0 ' + width + ' ' + height" aria-hidden="true">
      <line x1="0" :x2="width" :y1="points.baseline" :y2="points.baseline" :class="`${dsPrefix}-chart__axis`" />
      <template v-if="type === 'bar'">
        <rect v-for="(point, index) in points.data" :key="index"
          :x="point.x - points.barWidth / 2" :y="Math.min(point.y, points.baseline)"
          :width="points.barWidth" :height="Math.abs(point.y - points.baseline)" fill="currentColor"
        ><title>{{ point.label }} {{ formatValue(point.value) }}</title></rect>
      </template>
      <template v-else>
        <polygon v-if="type === 'area'" :points="area" :class="`${dsPrefix}-chart__area`" />
        <polyline :points="line" :class="`${dsPrefix}-chart__line`" />
        <circle v-for="(point, index) in points.data" :key="index" :cx="point.x" :cy="point.y" r="4" fill="currentColor">
          <title>{{ point.label }} {{ formatValue(point.value) }}</title>
        </circle>
      </template>
    </svg>
    <details>
      <summary>{{ dataLabel }}</summary>
      <dl :class="`${dsPrefix}-chart__data`">
        <template v-for="(point, index) in points.data" :key="index">
          <dt>{{ point.label }}</dt><dd>{{ formatValue(point.value) }}</dd>
        </template>
      </dl>
    </details>
  </ark.figure>
</template>

<style src="../../../styles/recipes/chart.scss" lang="scss" scoped />
