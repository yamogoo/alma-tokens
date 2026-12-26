<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { milliseconds, play, useMotionDriver, type Playback } from '../../../composables/motion'
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    transitionKey?: string | number
    driver?: 'auto' | 'css'
    animateSize?: 'height' | 'width' | 'both'
    animateContent?: boolean
    duration?: number
    easing?: string
    disabled?: boolean
    initialAnimation?: boolean
  }>(),
  {
    transitionKey: undefined,
    driver: 'auto',
    animateSize: 'height',
    animateContent: true,
    duration: undefined,
    easing: 'standard',
    disabled: false,
    initialAnimation: false,
  },
)
const emit = defineEmits<{
  'transition-start': []
  'transition-end': []
  'transition-cancel': []
}>()
type Size = { width: number; height: number }
const root = ref<HTMLElement>(),
  content = ref<HTMLElement>()
const { driver, reduced } = useMotionDriver(() => props.driver !== 'css' && !props.disabled)
let playback: Playback | undefined
const ready = ref(false),
  active = ref(false)
const contentMotion = computed(
  () =>
    ready.value &&
    !reduced.value &&
    !props.disabled &&
    props.animateContent &&
    props.duration !== 0,
)
const style = computed(() => ({
  '--animated-container-duration':
    props.duration === undefined
      ? undefined
      : `${Number.isFinite(props.duration) ? Math.max(0, props.duration) : 0}ms`,
  '--animated-container-easing': props.easing === 'standard' ? undefined : props.easing,
}))
let observer: ResizeObserver | undefined
let previous: Size | undefined, goal: Size | undefined
let frame = 0,
  timer: ReturnType<typeof setTimeout> | undefined,
  generation = 0
let keyPending = false,
  disposed = false
let original = { height: '', width: '', overflow: '', transition: '' }
const leaving = new Set<HTMLElement>()
const height = () => props.animateSize !== 'width'
const width = () => props.animateSize !== 'height'
const bounds = (el: HTMLElement): Size => {
  const r = el.getBoundingClientRect()
  return { width: r.width, height: r.height }
}
function targetSize(): Size | undefined {
  const outer = root.value,
    inner = content.value
  if (!outer?.isConnected || !inner?.isConnected) return
  const size = bounds(inner)
  if (!size.height || !size.width) return
  const css = getComputedStyle(outer)
  const value = (name: string) => Number.parseFloat(css.getPropertyValue(name)) || 0
  return {
    height:
      size.height +
      value('padding-top') +
      value('padding-bottom') +
      value('border-top-width') +
      value('border-bottom-width'),
    width:
      size.width +
      value('padding-left') +
      value('padding-right') +
      value('border-left-width') +
      value('border-right-width'),
  }
}
function restore() {
  if (!root.value) return
  root.value.style.height = original.height
  root.value.style.width = original.width
  root.value.style.overflow = original.overflow
  root.value.style.transition = original.transition
}
function stop(cancelled = true) {
  generation++
  playback?.cancel()
  playback = undefined
  if (frame) cancelAnimationFrame(frame)
  frame = 0
  clearTimeout(timer)
  timer = undefined
  const wasActive = active.value
  active.value = false
  restore()
  if (wasActive && cancelled) emit('transition-cancel')
}
function finish(id = generation) {
  if (id !== generation || !active.value) return
  stop(false)
  previous = targetSize()
  goal = previous
  emit('transition-end')
}
function resize() {
  if (!ready.value || disposed) return
  const to = targetSize()
  if (!to) {
    stop()
    previous = undefined
    goal = undefined
    return
  }
  if (
    active.value &&
    goal &&
    Math.abs(goal.height - to.height) < 0.5 &&
    Math.abs(goal.width - to.width) < 0.5
  )
    return
  const from = active.value && root.value ? bounds(root.value) : previous
  const forced = keyPending
  keyPending = false
  if (!from) {
    previous = to
    goal = to
    return
  }
  const changed =
    (height() && Math.abs(from.height - to.height) >= 0.5) ||
    (width() && Math.abs(from.width - to.width) >= 0.5)
  if (!changed && !forced) {
    if (active.value) {
      stop()
      emit('transition-end')
    }
    previous = to
    return
  }
  const el = root.value!
  const css = getComputedStyle(el)
  const durationValue = css.getPropertyValue('--animated-container-duration').trim()
  const ms = milliseconds(durationValue)
  if (props.disabled || reduced.value || !Number.isFinite(ms) || ms <= 0) {
    stop()
    previous = to
    goal = to
    emit('transition-end')
    return
  }
  stop()
  const id = generation
  goal = to
  active.value = true
  el.style.transition = 'none'
  el.style.overflow = 'clip'
  if (height()) el.style.height = `${from.height}px`
  if (width()) el.style.width = `${from.width}px`
  // Commit one measured starting frame; never guess when Vue has rendered.
  void el.offsetHeight
  const easing = css.getPropertyValue('--animated-container-easing').trim() || 'ease'
  const frames: Record<string, string[]> = {}
  if (height()) frames.height = [from.height + 'px', to.height + 'px']
  if (width()) frames.width = [from.width + 'px', to.width + 'px']
  playback = play(driver.value, el, frames, { ms, easing })
  emit('transition-start')
  if (playback) {
    playback.finished.then(() => finish(id))
    timer = setTimeout(() => finish(id), ms + 50)
    return
  }
  el.style.transition = [
    height() ? `height ${ms}ms ${easing}` : '',
    width() ? `width ${ms}ms ${easing}` : '',
  ]
    .filter(Boolean)
    .join(', ')
  frame = requestAnimationFrame(() => {
    frame = 0
    if (id !== generation || disposed) return
    if (height()) el.style.height = `${to.height}px`
    if (width()) el.style.width = `${to.width}px`
    // Animation watchdog, not a rendering delay: transitionend may not fire in background tabs.
    timer = setTimeout(() => finish(id), ms + 50)
  })
}
function transitionEnd(event: TransitionEvent) {
  if (!playback && event.target === root.value && ['height', 'width'].includes(event.propertyName)) finish()
}
function beforeLeave(element: Element) {
  const el = element as HTMLElement,
    outer = root.value
  if (!outer || !ready.value) return
  const size = bounds(el),
    css = getComputedStyle(outer)
  if (!active.value) previous = bounds(outer)
  if (height()) outer.style.height = `${bounds(outer).height}px`
  if (width()) outer.style.width = `${bounds(outer).width}px`
  el.inert = true
  el.setAttribute('aria-hidden', 'true')
  el.style.position = 'absolute'
  el.style.top = css.paddingTop
  el.style.left = css.paddingLeft
  el.style.width = `${size.width}px`
  leaving.add(el)
}
function clearLeave(element: Element) {
  const el = element as HTMLElement
  el.inert = false
  el.removeAttribute('aria-hidden')
  for (const key of ['position', 'top', 'left', 'width', 'opacity'] as const) el.style[key] = ''
  leaving.delete(el)
}
watch(reduced, () => {
  if (reduced.value) {
    stop()
    for (const el of leaving) el.style.opacity = '0'
    previous = targetSize()
    goal = previous
  }
})
watch(driver, current => {
  if (!current && playback) {
    stop()
    previous = goal = targetSize()
  }
})
onMounted(() => {
  const el = root.value!
  original = {
    height: el.style.height,
    width: el.style.width,
    overflow: el.style.overflow,
    transition: el.style.transition,
  }
  previous = targetSize()
  goal = previous
  ready.value = true
  if (typeof ResizeObserver !== 'undefined') observer = new ResizeObserver(resize)
  if (content.value) observer?.observe(content.value)
  window.addEventListener('resize', resize)
  if (props.initialAnimation && previous && !props.disabled && !reduced.value) {
    previous = {
      ...previous,
      height: height() ? 0 : previous.height,
      width: width() ? 0 : previous.width,
    }
    resize()
  }
})
watch(
  content,
  async (inner) => {
    if (!ready.value) return
    observer?.disconnect()
    if (inner) observer?.observe(inner)
    await nextTick()
    resize()
  },
  { flush: 'post' },
)
watch(
  () => props.transitionKey,
  () => {
    if (!ready.value) return
    if (root.value && !active.value) previous = bounds(root.value)
    keyPending = true
  },
  { flush: 'pre' },
)
watch(
  () => [props.disabled, props.animateSize],
  async () => {
    stop()
    await nextTick()
    previous = targetSize()
    goal = previous
  },
)
onUpdated(resize)
onBeforeUnmount(() => {
  disposed = true
  observer?.disconnect()
  window.removeEventListener('resize', resize)
  stop()
  leaving.clear()
})
defineExpose({
  element: root,
  refresh: resize,
  cancel: () => {
    stop()
    previous = targetSize()
    goal = previous
  },
})
function bindRoot(element: unknown) {
  root.value = (element as { $el?: HTMLElement } | null)?.$el as typeof root.value
}
</script>
<template>
  <ark.div
    :ref="bindRoot"
    :class="`${dsPrefix}-animated-container`"
    :data-size="animateSize"
    :data-animating="active"
    :style="style"
    @transitionend="transitionEnd"
  >
    <Transition
      :name="`${dsPrefix}-container-content`"
      :css="contentMotion"
      @before-leave="beforeLeave"
      @after-leave="clearLeave"
      @leave-cancelled="clearLeave"
    >
      <div :key="transitionKey" ref="content" :class="`${dsPrefix}-animated-container__content`">
        <slot />
      </div>
    </Transition>
  </ark.div>
</template>
<style src="../../../styles/recipes/animatedContainer.scss" lang="scss" />
