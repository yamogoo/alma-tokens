<script setup lang="ts">
import { useControlBinding } from '../../../composables/useControlBinding'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { Clipboard } from '@ark-ui/vue/clipboard'
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import IconButton from '../../actions/icon-button/IconButton.vue'
import CopyIcon from '../../../icons/glyphs/CopyIcon.vue'
import CheckIcon from '../../../icons/glyphs/CheckIcon.vue'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  code?: string
  language?: string
  title?: string
  lineNumbers?: boolean
  startLine?: number
  /** Highlight a line using its original number, including a paginated source offset. */
  activeLine?: number
  size?: 'md' | 'sm'
  inline?: boolean
  copyable?: boolean
  /** Complete source when the rendered code is a bounded preview. */
  copyCode?: string
  copyLabel?: string
  copiedLabel?: string
}>(), {
  code: '', language: '', lineNumbers: true, startLine: 1,
  size: 'md', inline: false, copyable: true, copyLabel: 'Copy code', copiedLabel: 'Copied',
})
const highlighter = shallowRef<typeof import('./syntaxHighlighting').highlightCode>()
const viewport = ref<HTMLElement>()
const pre = ref<HTMLElement>()
const hoveredLine = ref<number>()
const displayCode = computed(() => props.code.replace(/\r\n|\r/g, '\n'))
const lines = computed(() => displayCode.value.split('\n').length)
const html = computed(() => props.language && highlighter.value?.(props.inline ? props.code : displayCode.value, props.language))
const highlights = computed(() => [...new Set([props.activeLine, hoveredLine.value])]
  .filter((line): line is number => line !== undefined && Number.isInteger(line) && line >= props.startLine && line < props.startLine + lines.value))

onMounted(async () => {
  try {
    highlighter.value = (await import('./syntaxHighlighting')).highlightCode
  } catch {
    // The original code remains readable if the highlighter cannot load.
  }
})

function highlightPointer(event: PointerEvent) {
  if (!pre.value || event.pointerType === 'touch') return
  const height = Number.parseFloat(getComputedStyle(pre.value).lineHeight)
  if (!Number.isFinite(height) || height <= 0) return
  const index = Math.floor((event.clientY - pre.value.getBoundingClientRect().top) / height)
  hoveredLine.value = index >= 0 && index < lines.value ? props.startLine + index : undefined
}

watch([viewport, () => props.activeLine, () => props.startLine], () => {
  const region = viewport.value
  if (!Number.isInteger(props.activeLine)) return
  const active = region?.querySelector<HTMLElement>(`[data-code-highlight="${props.activeLine}"]`)
  if (!region || !active) return
  const top = active.offsetTop
  const bottom = top + active.offsetHeight
  if (top < region.scrollTop) region.scrollTop = top
  else if (bottom > region.scrollTop + region.clientHeight) region.scrollTop = bottom - region.clientHeight
}, { flush: 'post' })
watch([() => props.code, () => props.startLine], () => { hoveredLine.value = undefined })
const triggerBinding = useControlBinding()
</script>

<template>
  <template v-if="inline">
    <code v-if="html" v-bind="$attrs" :class="`${dsPrefix}-code-inline`" :data-language="language" v-html="html" />
    <code v-else v-bind="$attrs" :class="`${dsPrefix}-code-inline`" :data-language="language">{{ code }}</code>
  </template>
  <figure v-else v-bind="$attrs" :class="`${dsPrefix}-code`" :data-size="size" :data-language="language">
    <figcaption :class="[`${dsPrefix}-code__header`, `${dsPrefix}-code-block__header`]">
      <span :class="`${dsPrefix}-code__title`" :title="title ?? (language || 'Code')">{{ title ?? (language || 'Code') }}</span>
      <slot v-if="$slots['trailing-slot']" name="trailing-slot" />
      <Clipboard.Root v-else-if="copyable" :model-value="copyCode ?? code">
        <Clipboard.Context v-slot="api">
          <Clipboard.Trigger as-child>
            <IconButton
              :class="`${dsPrefix}-code__copy`"
              :label="api.copied ? copiedLabel : copyLabel"
              :title="api.copied ? copiedLabel : copyLabel"
              size="sm" v-bind="triggerBinding" treatment="transparent" radius-strategy="system"
            >
              <CheckIcon v-if="api.copied" aria-hidden="true" />
              <CopyIcon v-else aria-hidden="true" />
              <span :class="`${dsPrefix}-sr-only`">{{ api.copied ? copiedLabel : copyLabel }}</span>
            </IconButton>
          </Clipboard.Trigger>
          <span :class="`${dsPrefix}-sr-only`" role="status">{{ api.copied ? copiedLabel : '' }}</span>
        </Clipboard.Context>
      </Clipboard.Root>
    </figcaption>
    <div ref="viewport" :class="`${dsPrefix}-code__viewport`" @scroll="hoveredLine = undefined">
      <div :class="`${dsPrefix}-code__content`" @pointermove="highlightPointer" @pointerleave="hoveredLine = undefined">
        <span
          v-for="line in highlights" :key="line" :class="`${dsPrefix}-code__highlight`"
          :data-code-highlight="line" :style="{ '--code-line-index': line - startLine }" aria-hidden="true"
        />
        <div v-if="lineNumbers" :class="`${dsPrefix}-code__lines`" aria-hidden="true">
          <span v-for="line in lines" :key="line" :data-active="highlights.includes(startLine + line - 1) || undefined">{{ startLine + line - 1 }}</span>
        </div>
        <div v-else :class="`${dsPrefix}-code__gutter`" aria-hidden="true" />
        <pre ref="pre"><code v-if="html" v-html="html" /><code v-else>{{ displayCode }}</code></pre>
      </div>
    </div>
  </figure>
</template>

<style src="../../../styles/recipes/code.scss" lang="scss" scoped />
