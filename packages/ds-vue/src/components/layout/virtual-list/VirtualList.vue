<script setup lang="ts" generic="T">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type ComponentPublicInstance } from 'vue'
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { firstVirtualIndex, virtualListLayout } from './virtualListLayout'

export interface VirtualListHandle {
  scrollToKey(key: string, options?: { align?: 'nearest' | 'start'; inset?: number }): Promise<HTMLElement | undefined>
}

const props = withDefaults(defineProps<{
  items: readonly T[]
  itemKey: (item: T) => string
  estimatedSize: number | ((item: T) => number)
  /** Enclosing scroll element. When omitted, constrain the list height to use its own viewport. */
  scrollTarget?: HTMLElement | null
  /** Extra viewport lengths rendered on either side of the visible rows. */
  overscan?: number
  /** Keep active editors mounted even when their rows scroll out of view. */
  pinnedKeys?: readonly string[]
  /** Change when row geometry changes independently of the viewport width. */
  measurementKey?: string | number | boolean
}>(), { overscan: 2, pinnedKeys: () => [] })
defineSlots<{ default(props: { item: T; index: number }): unknown }>()

const host = ref<ComponentPublicInstance>()
const list = ref<HTMLElement>()
const target = computed(() => props.scrollTarget === null
  ? undefined
  : props.scrollTarget ?? host.value?.$el as HTMLElement | undefined)
const measured = shallowRef(new Map<string, number>())
const viewport = shallowRef({ offset: 0, height: 0 })
const focusedKey = ref<string>()
const elements = new Map<string, HTMLElement>()
const keysByElement = new WeakMap<Element, string>()
let resize: ResizeObserver | undefined
let listWidth = 0

const layout = computed(() => virtualListLayout(props.items, props.itemKey, props.estimatedSize, measured.value))
const range = computed((previous: { start: number; end: number } | undefined) => {
  const { entries, total } = layout.value
  const { offset, height } = viewport.value
  const buffer = height * Math.max(0, props.overscan)
  const start = firstVirtualIndex(entries, Math.max(0, offset - buffer))
  const end = height && offset + height + buffer >= 0 && offset - buffer < total
    ? Math.min(entries.length, firstVirtualIndex(entries, offset + height + buffer) + 1)
    : start
  return previous?.start === start && previous.end === end ? previous : { start, end }
})
const rendered = computed(() => {
  const { entries, indices } = layout.value
  const result = entries.slice(range.value.start, range.value.end)
  const retained = new Set([...props.pinnedKeys, focusedKey.value])
  for (const key of retained) {
    if (!key) continue
    const index = indices.get(key)
    if (index !== undefined && (index < range.value.start || index >= range.value.end)) result.push(entries[index])
  }
  return result.sort((a, b) => a.index - b.index)
})

function syncViewport() {
  const scroll = target.value
  const content = list.value
  if (!scroll || !content) return
  const offset = scroll.getBoundingClientRect().top + scroll.clientTop - content.getBoundingClientRect().top
  const height = scroll.clientHeight
  if (offset !== viewport.value.offset || height !== viewport.value.height) viewport.value = { offset, height }
}

function setMeasurements(sizes: Map<string, number>) {
  const previous = layout.value
  const scroll = target.value
  const offset = viewport.value.offset
  const anchor = offset >= 0 && offset < previous.total
    ? previous.entries[firstVirtualIndex(previous.entries, offset)]
    : undefined
  const scrollTop = scroll?.scrollTop
  measured.value = sizes
  // Keep the first visible item's position when measured rows above it grow
  // or shrink. Only compensate if the user has not scrolled again meanwhile.
  void nextTick(() => {
    if (scroll && scroll === target.value && anchor && scroll.scrollTop === scrollTop) {
      const index = layout.value.indices.get(anchor.key)
      if (index !== undefined) {
        const delta = layout.value.entries[index].start - anchor.start
        if (Math.abs(delta) > 0.5) scroll.scrollTop += delta
      }
    }
    syncViewport()
  })
}

function updateMeasurements(entries: ResizeObserverEntry[]) {
  const width = list.value?.clientWidth ?? 0
  const resized = width > 0 && listWidth > 0 && Math.abs(width - listWidth) > 0.5
  listWidth = width
  const sizes = resized ? new Map<string, number>() : new Map(measured.value)
  let changed = resized
  const record = (key: string, size: number) => {
    if (size > 0 && Math.abs((sizes.get(key) ?? 0) - size) > 0.5) {
      sizes.set(key, size)
      changed = true
    }
  }
  if (resized) {
    for (const [key, element] of elements) record(key, element.getBoundingClientRect().height)
  } else {
    for (const entry of entries) {
      const key = keysByElement.get(entry.target)
      if (key && elements.get(key) === entry.target) {
        record(key, entry.borderBoxSize?.[0]?.blockSize ?? entry.target.getBoundingClientRect().height)
      }
    }
  }
  if (changed) setMeasurements(sizes)
  else syncViewport()
}

function bindRow(key: string, element: Element | ComponentPublicInstance | null) {
  const previous = elements.get(key)
  if (previous === element) return
  if (previous) {
    resize?.unobserve(previous)
    keysByElement.delete(previous)
    elements.delete(key)
  }
  if (element instanceof HTMLElement) {
    elements.set(key, element)
    keysByElement.set(element, key)
    resize?.observe(element)
  }
}

function focusOutside(event: FocusEvent) {
  if (!list.value?.contains(event.relatedTarget as Node | null)) focusedKey.value = undefined
}

/** Scroll the owning viewport to an item, including items not mounted yet. */
async function scrollToKey(key: string, options: { align?: 'nearest' | 'start'; inset?: number } = {}) {
  const index = layout.value.indices.get(key)
  const scroll = target.value
  if (index === undefined || !scroll) return
  syncViewport()
  const entry = layout.value.entries[index]
  const { offset, height } = viewport.value
  const inset = options.inset ?? 0
  if (options.align === 'start' || entry.start < offset + inset) {
    scroll.scrollTop += entry.start - offset - inset
  } else if (entry.start + entry.size > offset + height) {
    scroll.scrollTop += entry.size > height - inset
      ? entry.start - offset - inset
      : entry.start + entry.size - offset - height
  }
  syncViewport()
  await nextTick()
  return elements.get(key)
}

watch(target, (scroll, previous) => {
  previous?.removeEventListener('scroll', syncViewport)
  if (previous) resize?.unobserve(previous)
  scroll?.addEventListener('scroll', syncViewport, { passive: true })
  if (scroll) resize?.observe(scroll)
  syncViewport()
}, { flush: 'post' })
watch(() => props.items, () => nextTick(syncViewport), { flush: 'post' })
watch(() => props.measurementKey, () => {
  void nextTick(() => {
    const sizes = new Map<string, number>()
    for (const [key, element] of elements) sizes.set(key, element.getBoundingClientRect().height)
    setMeasurements(sizes)
  })
})

onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') {
    resize = new ResizeObserver(updateMeasurements)
    if (list.value) resize.observe(list.value)
    if (target.value) resize.observe(target.value)
    for (const element of elements.values()) resize.observe(element)
  }
  // The target can be a parent template ref that resolves on mount.
  target.value?.addEventListener('scroll', syncViewport, { passive: true })
  syncViewport()
})
onBeforeUnmount(() => {
  target.value?.removeEventListener('scroll', syncViewport)
  resize?.disconnect()
})
defineExpose<VirtualListHandle>({ scrollToKey })
</script>

<template>
  <ark.div
    ref="host"
    :class="`${dsPrefix}-virtual-list`"
    :data-external-scroll="scrollTarget !== undefined"
    :tabindex="scrollTarget === undefined ? 0 : undefined"
    :role="$attrs['aria-label'] || $attrs['aria-labelledby'] ? 'region' : undefined"
  >
    <div ref="list" :class="`${dsPrefix}-virtual-list__content`" :style="{ blockSize: layout.total + 'px' }" @focusout="focusOutside">
      <div
        v-for="entry in rendered"
        :key="entry.key"
        :ref="element => bindRow(entry.key, element)"
        :class="`${dsPrefix}-virtual-list__item`"
        :style="{ transform: `translateY(${entry.start}px)` }"
        @focusin="focusedKey = entry.key"
      >
        <slot :item="entry.item" :index="entry.index" />
      </div>
    </div>
  </ark.div>
</template>

<style src="../../../styles/recipes/virtualList.scss" lang="scss" scoped />
