<script setup lang="ts">
import { useScrollArea } from '@ark-ui/vue/scroll-area'
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { onBeforeUnmount, onMounted, ref } from 'vue'
import Button from '../../actions/button/Button.vue'

withDefaults(defineProps<{ label: string; latestLabel?: string }>(), { latestLabel: 'Jump to latest' })
const viewport = ref<HTMLElement>()
const content = ref<HTMLElement>()
const atEnd = ref(true)
const scrollArea = useScrollArea()
let observer: ResizeObserver | undefined

function updatePosition() {
  const el = viewport.value
  if (el) atEnd.value = el.scrollHeight - el.clientHeight - el.scrollTop <= 2
}

function jumpToLatest() {
  const el = viewport.value
  if (el) scrollArea.value.scrollTo({ top: el.scrollHeight, behavior: 'instant' })
  atEnd.value = true
}

onMounted(() => {
  jumpToLatest()
  observer = new ResizeObserver(() => {
    if (atEnd.value) jumpToLatest()
    else updatePosition()
  })
  if (viewport.value) observer.observe(viewport.value)
  if (content.value) observer.observe(content.value)
})
onBeforeUnmount(() => observer?.disconnect())
defineExpose({ jumpToLatest })
</script>

<template>
  <ark.div v-bind="scrollArea.getRootProps()" :class="`${dsPrefix}-message-scroller`">
    <div ref="viewport" v-bind="scrollArea.getViewportProps()" :class="`${dsPrefix}-message-scroller__viewport`" role="region" :aria-label="label" tabindex="0" @scroll.passive="updatePosition">
      <div ref="content" v-bind="scrollArea.getContentProps()" :class="`${dsPrefix}-message-scroller__content`" role="log" :aria-label="label"><slot /></div>
    </div>
    <Button v-if="!atEnd" :class="`${dsPrefix}-message-scroller__jump`" intent="action" treatment="solid" size="sm" @click="jumpToLatest(); viewport?.focus({ preventScroll: true })">{{ latestLabel }}</Button>
  </ark.div>
</template>

<style src="../../../styles/recipes/messageScroller.scss" lang="scss" scoped />
