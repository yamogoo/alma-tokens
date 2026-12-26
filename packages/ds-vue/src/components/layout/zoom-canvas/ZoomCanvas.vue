<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { onMounted, onUnmounted, ref } from 'vue'

const props = withDefaults(defineProps<{
  label: string
  padding?: number
  minZoom?: number
  maxZoom?: number
  /** Width to show on first open, in content coordinates. */
  initialWidth?: number
}>(), { padding: 24, minZoom: 0.01, maxZoom: 4 })

const viewport = ref<HTMLElement>()
const scene = ref<HTMLElement>()
const zoom = ref(1)
const x = ref(0)
const y = ref(0)
let initialized = false
let observer: ResizeObserver | undefined

function clampOffset(offset: number, size: number, available: number) {
  const space = available - size * zoom.value
  if (space >= 2 * props.padding) return space / 2
  return Math.min(props.padding, Math.max(space - props.padding, offset))
}

function move(left: number, top: number) {
  const view = viewport.value!, content = scene.value!
  x.value = clampOffset(left, content.offsetWidth, view.clientWidth)
  y.value = clampOffset(top, content.offsetHeight, view.clientHeight)
}

function scale(value: number) {
  return Math.max(props.minZoom, Math.min(props.maxZoom, value))
}

// Preserve the content point beneath the pointer (or the viewport centre).
function zoomTo(value: number, cx = viewport.value!.clientWidth / 2, cy = viewport.value!.clientHeight / 2) {
  const next = scale(value)
  const ratio = next / zoom.value
  zoom.value = next
  move(cx - (cx - x.value) * ratio, cy - (cy - y.value) * ratio)
}

function fit() {
  const view = viewport.value!, content = scene.value!
  zoomTo(Math.min(
    (view.clientWidth - 2 * props.padding) / content.offsetWidth,
    (view.clientHeight - 2 * props.padding) / content.offsetHeight,
  ))
}

function reveal(element: HTMLElement) {
  if (!scene.value?.contains(element)) return
  const view = viewport.value!
  const rect = element.getBoundingClientRect(), origin = scene.value.getBoundingClientRect()
  const left = (rect.left - origin.left) / zoom.value
  const top = (rect.top - origin.top) / zoom.value
  zoom.value = scale(Math.min(1, (view.clientWidth - 2 * props.padding) / element.offsetWidth))
  const remaining = view.clientHeight - element.offsetHeight * zoom.value
  move((view.clientWidth - element.offsetWidth * zoom.value) / 2 - left * zoom.value,
    Math.max(props.padding, remaining / 2) - top * zoom.value)
}

function resize() {
  const width = viewport.value!.clientWidth
  if (!width || !scene.value!.offsetWidth) return
  if (!initialized) {
    initialized = true
    if (props.initialWidth) zoom.value = scale(Math.min(1, (width - 2 * props.padding) / props.initialWidth))
    move(props.padding, props.padding)
  } else move(x.value, y.value)
}

onMounted(() => {
  observer = new ResizeObserver(resize)
  observer.observe(viewport.value!)
  observer.observe(scene.value!)
  resize()
})
onUnmounted(() => observer?.disconnect())

function wheel(event: WheelEvent) {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.value!.clientHeight : 1
  const dx = event.deltaX * unit, dy = event.deltaY * unit
  if (event.ctrlKey || event.metaKey) {
    const rect = viewport.value!.getBoundingClientRect()
    zoomTo(zoom.value * Math.exp(-dy * 0.01), event.clientX - rect.left, event.clientY - rect.top)
  } else if (event.shiftKey && !dx) move(x.value - dy, y.value)
  else move(x.value - dx, y.value - dy)
}

function isInteractive(event: MouseEvent) {
  return (event.target as Element).closest('a, button, input, select, textarea, [contenteditable]')
}

function doubleClick(event: MouseEvent) {
  if (isInteractive(event)) return
  const rect = viewport.value!.getBoundingClientRect()
  zoomTo(zoom.value < 1 ? 1 : zoom.value * 2, event.clientX - rect.left, event.clientY - rect.top)
}

function keydown(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  switch (event.key) {
    case 'ArrowUp': move(x.value, y.value + 64); break
    case 'ArrowDown': move(x.value, y.value - 64); break
    case 'ArrowLeft': move(x.value + 64, y.value); break
    case 'ArrowRight': move(x.value - 64, y.value); break
    case '+': case '=': zoomTo(zoom.value * 1.25); break
    case '-': zoomTo(zoom.value / 1.25); break
    case '0': zoomTo(1); break
    case 'Home': move(props.padding, props.padding); break
    default: return
  }
  event.preventDefault()
}

const pointers = new Map<number, PointerEvent>()
const dragging = ref(false)
function start(event: PointerEvent) {
  if (event.button > 1 || pointers.size >= 2) return
  if (isInteractive(event)) return
  viewport.value!.setPointerCapture(event.pointerId)
  pointers.set(event.pointerId, event)
  dragging.value = true
}
function drag(event: PointerEvent) {
  const previous = pointers.get(event.pointerId)
  if (!previous) return
  pointers.set(event.pointerId, event)
  const dx = event.clientX - previous.clientX, dy = event.clientY - previous.clientY
  if (pointers.size === 1) return move(x.value + dx, y.value + dy)
  const other = [...pointers.values()].find(point => point.pointerId !== event.pointerId)!
  const distance = (point: PointerEvent) => Math.hypot(point.clientX - other.clientX, point.clientY - other.clientY)
  const rect = viewport.value!.getBoundingClientRect()
  if (distance(previous)) zoomTo(zoom.value * distance(event) / distance(previous),
    (other.clientX + previous.clientX) / 2 - rect.left, (other.clientY + previous.clientY) / 2 - rect.top)
  move(x.value + dx / 2, y.value + dy / 2)
}
function end(event: PointerEvent) {
  pointers.delete(event.pointerId)
  dragging.value = pointers.size > 0
}

defineExpose({ zoom, zoomTo, fit, reveal })
</script>

<template>
  <div ref="viewport" :class="`${dsPrefix}-zoom-canvas`" :data-dragging="dragging"
    role="region" :aria-label="label" tabindex="0"
    @wheel.prevent="wheel" @dblclick="doubleClick" @keydown.self="keydown" @dragstart.prevent
    @pointerdown="start" @pointermove="drag" @pointerup="end" @pointercancel="end" @lostpointercapture="end">
    <div ref="scene" :class="`${dsPrefix}-zoom-canvas__scene`"
      :style="{ transform: `translate(${x}px, ${y}px) scale(${zoom})` }">
      <slot />
    </div>
  </div>
</template>

<style src="../../../styles/recipes/zoomCanvas.scss" lang="scss" scoped />
