<script setup lang="ts">
import '../../../styles/recipes/trace.scss'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { TraceCollapsible, TraceCollapsibleTrigger, TraceCollapsibleContent, TraceLine, TraceTitle } from './traceParts'
import Text from '../text/Text.vue'
import Link from '../link/Link.vue'
export interface TraceStep {
  id: string
  title: string
  detail?: string
  status?: 'pending' | 'running' | 'complete' | 'error'
  links?: readonly { label: string; href: string }[]
}
withDefaults(defineProps<{ steps?: readonly TraceStep[]; statusLabels?: Record<NonNullable<TraceStep['status']>, string> }>(), {
  statusLabels: () => ({ pending: 'Pending', running: 'Running', complete: 'Complete', error: 'Error' }),
})
</script>

<template>
  <div v-if="$slots.default" :class="`${dsPrefix}-trace`" data-slot="trace"><slot /></div>
  <ol v-else :class="`${dsPrefix}-trace`" data-slot="trace">
    <li v-for="step in steps" :key="step.id">
      <TraceCollapsible v-if="step.detail || step.links?.length">
        <TraceCollapsibleTrigger>
          <TraceLine :status="step.status"><TraceTitle>{{ step.title }}</TraceTitle></TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <Text v-if="step.detail" color="secondary">{{ step.detail }}</Text>
          <ul v-if="step.links?.length">
            <li v-for="link in step.links" :key="link.href"><Link :href="link.href">{{ link.label }}</Link></li>
          </ul>
        </TraceCollapsibleContent>
      </TraceCollapsible>
      <TraceLine v-else :status="step.status"><TraceTitle>{{ step.title }}</TraceTitle></TraceLine>
      <Text v-if="step.status" :color="step.status === 'error' ? 'error' : step.status === 'complete' ? 'success' : 'secondary'" variant="caption-md">{{ statusLabels[step.status] }}</Text>
    </li>
  </ol>
</template>
