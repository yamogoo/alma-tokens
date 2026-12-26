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

<style scoped lang="scss">
@use "../../../../../tokens/scss/prefix" as *;
@use "../../../../../tokens/scss/typography";

.#{$prefix}-code {
  --code-line-height: var(--#{$prefix}-typography-code-md-lineheight);
  --code-gutter: calc(var(--#{$prefix}-sizing-size-9) + var(--#{$prefix}-sizing-spacing-6));
  --code-padding-block: var(--#{$prefix}-sizing-spacing-7);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-inline-size: 0;
  min-block-size: 0;
  max-inline-size: 100%;
  margin: 0;
  color: var(--#{$prefix}-color-extension-code-surface-foreground, var(--#{$prefix}-color-text-primary-fg));
  background: var(--#{$prefix}-color-extension-code-surface-background, var(--#{$prefix}-color-panel-bg));
}
.#{$prefix}-code[data-size='md'] {
  border-radius: var(--#{$prefix}-sizing-archetype-card-md-radius);
  @include typography.code;
}
.#{$prefix}-code[data-size='sm'] {
  --code-line-height: var(--#{$prefix}-typography-code-sm-lineheight);
  @include typography.code(sm);
  border-radius: var(--#{$prefix}-sizing-radius-container);
}
.#{$prefix}-code__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: none;
  gap: var(--#{$prefix}-sizing-spacing-6);
  min-inline-size: 0;
  min-block-size: var(--#{$prefix}-sizing-archetype-control-lg-height);
  padding-inline: var(--#{$prefix}-sizing-spacing-8);
  border-block-end: var(--#{$prefix}-sizing-archetype-separator-default-borderwidth) solid
    color-mix(in oklch, var(--#{$prefix}-color-extension-code-surface-border, var(--#{$prefix}-color-panel-border)) calc(var(--#{$prefix}-opacity-alpha-32) * 100%), transparent);
  @include typography.code(sm);
}
.#{$prefix}-code__title {
  flex: 1;
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.#{$prefix}-code__header :deep(.#{$prefix}-icon-button) {
  --#{$prefix}-button-icon-size: var(--#{$prefix}-sizing-archetype-icon-md-size);
  --#{$prefix}-button-surface-radius: var(--#{$prefix}-sizing-radius-2);
  flex: none;
}
// Keep the translucent toolbar composited over a UI surface.
.#{$prefix}-code[data-alma-syntax] {
  background: var(--#{$prefix}-color-canvas-bg);
  color: var(--#{$prefix}-color-text-primary-fg);
}
.#{$prefix}-code[data-alma-syntax] .#{$prefix}-code__header {
  background: var(--#{$prefix}-color-panel-bg);
  color: var(--#{$prefix}-color-text-primary-fg);
  border-block-end-color: var(--#{$prefix}-color-panel-border);
}
.#{$prefix}-code[data-alma-syntax] .#{$prefix}-code__viewport {
  background: var(--#{$prefix}-color-extension-code-surface-background);
  color: var(--#{$prefix}-color-extension-code-surface-foreground);
}
:where(.#{$prefix}-code[data-alma-syntax]) :deep(.token) {
  color: var(--#{$prefix}-color-extension-code-surface-foreground);
}
.#{$prefix}-code__viewport {
  flex: 1;
  min-inline-size: 0;
  min-block-size: 0;
  overflow: auto;
}
.#{$prefix}-code__content {
  position: relative;
  display: grid;
  grid-template-columns: max-content minmax(max-content, 1fr);
  inline-size: max-content;
  min-inline-size: 100%;
  padding-block: var(--code-padding-block);
}
.#{$prefix}-code__gutter,
.#{$prefix}-code__lines {
  position: relative;
  min-inline-size: var(--code-gutter);
}
.#{$prefix}-code__lines {
  display: grid;
  align-content: start;
  padding-inline-end: var(--#{$prefix}-sizing-spacing-8);
  text-align: end;
  user-select: none;
  color: var(--#{$prefix}-color-extension-code-surface-line-number, var(--#{$prefix}-color-text-secondary-fg));
  span { block-size: var(--code-line-height); }
  span[data-active] { color: var(--#{$prefix}-color-extension-code-surface-line-number-active, var(--#{$prefix}-color-text-primary-fg)); }
}
.#{$prefix}-code__highlight {
  position: absolute;
  inset-inline: 0;
  inset-block-start: calc(var(--code-padding-block) + var(--code-line-index) * var(--code-line-height));
  block-size: var(--code-line-height);
  pointer-events: none;
  background: var(--#{$prefix}-input-transparent-hover-bg, var(--#{$prefix}-color-surface-neutral-transparent-low-hover-bg));
  border-inline-start: var(--#{$prefix}-sizing-strokewidth-4) solid color-mix(in oklch, var(--#{$prefix}-color-extension-code-surface-line-number, var(--#{$prefix}-color-text-secondary-fg)) calc(var(--#{$prefix}-opacity-alpha-48) * 100%), transparent);
}
pre {
  position: relative;
  margin: 0;
  padding-inline-end: var(--#{$prefix}-sizing-spacing-8);
  font: inherit;
  letter-spacing: inherit;
  white-space: pre;
  min-inline-size: 0;
}
code { font: inherit; letter-spacing: inherit; }
.#{$prefix}-code-inline { @include typography.code(sm); }
.#{$prefix}-code :deep(::selection), .#{$prefix}-code-inline::selection, .#{$prefix}-code-inline :deep(::selection) {
  background: var(--#{$prefix}-color-extension-code-surface-selection, var(--#{$prefix}-color-highlight-bg));
  color: var(--#{$prefix}-color-extension-code-surface-foreground, var(--#{$prefix}-color-text-primary-fg));
}

// Prism emits a semantic token class and may also attach grammar-specific aliases.
$syntax-roles: (
  comment: (comment, prolog, doctype, cdata, blockquote),
  keyword: (keyword, atrule, important, directive, rule, statement, control-flow, title),
  function: (function, function-name, method),
  property: (property, literal-property, key),
  string: (string, char, attr-value, template-string, url, code),
  number: (number),
  boolean: (boolean),
  constant: (constant, symbol, enum-member),
  variable: (variable, interpolation, changed),
  parameter: (parameter),
  type: (type, builtin, primitive, type-definition),
  class: (class-name),
  namespace: (namespace),
  operator: (operator, entity),
  punctuation: (punctuation, punctuation-delimiter, list, hr),
  tag: (tag),
  attribute: (attr-name),
  regex: (regex),
  decorator: (decorator, annotation),
  selector: (selector),
  invalid: (invalid, error),
  inserted: (inserted, inserted-sign),
  deleted: (deleted, deleted-sign),
);
@each $role, $classes in $syntax-roles {
  @each $class in $classes {
    :deep(.token.#{$class}) {
      color: var(--#{$prefix}-color-extension-code-syntax-#{$role}, var(--#{$prefix}-color-text-primary-fg));
    }
  }
}
:deep(.token.bold), :deep(.token.important) { font-weight: var(--#{$prefix}-typography-label-md-fontweight); }
:deep(.token.italic) { font-style: italic; }
</style>
