<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed, onBeforeUnmount, watch } from 'vue'
import { play, timing, useMotionDriver } from '../../../composables/motion'

const props = withDefaults(defineProps<{
  as?: string
  direction?: 'forward' | 'back' | null
  axis?: 'x' | 'y'
  ready?: boolean
  duration?: number
  inactiveOpacity?: number
}>(), { as: 'div', direction: null, axis: 'x', ready: true })
const offset = computed(() => props.direction === 'back' ? '-100%' : '100%')
const enabled = computed(() => props.ready && props.direction !== null && (props.duration === undefined || props.duration > 0))
const { driver, reduced } = useMotionDriver(enabled)
const running = new Map<Element, (complete: boolean) => void>()
function transition(element: Element, done: () => void, entering: boolean) {
  const el = element as HTMLElement
  const options = timing(el, 'navigation-change')
  if (props.duration !== undefined) options.ms = props.duration
  const css = getComputedStyle(el)
  const sign = (props.direction === 'back' ? -1 : 1) * (entering ? 1 : -1)
  const distance = sign * (props.axis === 'x' && css.direction === 'rtl' ? -100 : 100)
  const offscreen = (props.axis === 'x' ? 'translateX(' : 'translateY(') + distance + '%)'
  const inactive = css.getPropertyValue('--page-inactive-opacity').trim()
  const original = { transform: el.style.transform, opacity: el.style.opacity, pointerEvents: el.style.pointerEvents }
  const frames = (hidden: string, visible: string) => entering ? [hidden, visible] : [visible, hidden]
  const playback = play(driver.value, el, {
    transform: frames(offscreen, css.transform),
    opacity: frames(inactive, css.opacity),
  }, options)
  if (!playback) return done()
  if (!entering) el.style.pointerEvents = 'none'
  function finish(complete: boolean) {
    if (running.get(el) !== finish) return
    running.delete(el)
    playback?.cancel()
    Object.assign(el.style, original)
    if (complete) done()
  }
  running.set(el, finish)
  playback.finished.then(() => finish(true))
}
function cancel(el: Element) { running.get(el)?.(false) }
function settle() { for (const finish of running.values()) finish(true) }
watch(driver, settle)
onBeforeUnmount(settle)
const hooks = computed(() => driver.value ? {
  css: false,
  onEnter: (el: Element, done: () => void) => transition(el, done, true),
  onLeave: (el: Element, done: () => void) => transition(el, done, false),
  onEnterCancelled: cancel,
  onLeaveCancelled: cancel,
} : { css: enabled.value && !reduced.value })
</script>

<template>
  <component
    :is="ark[as as keyof typeof ark]"
    :class="`${dsPrefix}-page-transition`"
    :style="{
      '--page-enter-x': axis === 'x' ? offset : '0%',
      '--page-enter-y': axis === 'y' ? offset : '0%',
      '--page-duration': duration === undefined ? undefined : `${Math.max(0, duration)}ms`,
      '--page-inactive-opacity': inactiveOpacity,
    }"
  >
    <Transition :name="`${dsPrefix}-page`" v-bind="hooks"><slot /></Transition>
  </component>
</template>

<style src="../../../styles/recipes/pageTransition.scss" lang="scss" scoped />
