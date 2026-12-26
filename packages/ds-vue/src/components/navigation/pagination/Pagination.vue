<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { usePagination } from '@ark-ui/vue/pagination'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import { computed } from 'vue'
import Button from '../../actions/button/Button.vue'

const props = withDefaults(
  defineProps<{
    /** Number of navigable pages. */
    count: number
    /** Accessible name for the pagination navigation. */
    label: string
    /** Localized accessible name for each page button (one-based). */
    pageLabel?: (page: number) => string
    /** ID of the content controlled by the page buttons. */
    controls?: string
    disabled?: boolean
    variant?: 'dots' | 'numbered'
    previousLabel?: string
    nextLabel?: string
  }>(),
  {
    pageLabel: (page: number) => `Go to page ${page}`,
    controls: undefined,
    disabled: false,
    variant: 'dots',
    previousLabel: 'Previous page',
    nextLabel: 'Next page',
  },
)
/** The current page, starting at 1. */
const page = defineModel<number>({ required: true })
const pages = computed(() =>
  Number.isFinite(props.count) ? Math.max(0, Math.trunc(props.count)) : 0,
)
const pageNumbers = computed(() => {
  const last = pages.value
  const candidates = [1, page.value - 1, page.value, page.value + 1, last]
  if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1)
  return [...new Set(candidates.filter(item => item >= 1 && item <= last))].sort((a, b) => a - b)
})

const pagination = usePagination(computed(() => ({
  count: pages.value,
  pageSize: 1,
  page: page.value,
  translations: {
    rootLabel: props.label,
    prevTriggerLabel: props.previousLabel,
    nextTriggerLabel: props.nextLabel,
    itemLabel: ({ page }) => props.pageLabel(page),
  },
  onPageChange: ({ page: next }) => {
    if (!props.disabled) page.value = next
  },
})))
</script>

<template>
  <ark.nav v-if="pages && variant === 'numbered'" :class="`${dsPrefix}-pagination ${dsPrefix}-pagination--numbered`" v-bind="pagination.getRootProps()" :aria-label="label">
    <Button size="sm" intent="action" treatment="transparent" :aria-controls="controls" v-bind="pagination.getPrevTriggerProps()" :disabled="disabled || page <= 1">{{ previousLabel }}</Button>
    <template v-for="(item, index) in pageNumbers" :key="item">
      <span v-if="index && item - pageNumbers[index - 1] > 1" aria-hidden="true">…</span>
      <Button
        size="sm" intent="action" :treatment="item === page ? 'subtle' : 'transparent'" :aria-label="pageLabel(item)"
        :aria-current="item === page ? 'page' : undefined" :aria-controls="controls" v-bind="pagination.getItemProps({ type: 'page', value: item })" :disabled="disabled"
      >{{ item }}</Button>
    </template>
    <Button size="sm" intent="action" treatment="transparent" :aria-controls="controls" v-bind="pagination.getNextTriggerProps()" :disabled="disabled || page >= pages">{{ nextLabel }}</Button>
  </ark.nav>
  <ark.nav v-else-if="pages" :class="`${dsPrefix}-pagination`" v-bind="pagination.getRootProps()" :aria-label="label">
    <ark.button
      v-for="item in pages"
      :key="item"
      type="button"
      :class="`${dsPrefix}-pagination__item`"
      :aria-label="pageLabel(item)"
      :aria-current="item === page ? 'page' : undefined"
      :aria-controls="controls"
      v-bind="pagination.getItemProps({ type: 'page', value: item })"
      :disabled="disabled"
    />
  </ark.nav>
</template>

<style src="../../../styles/recipes/pagination.scss" lang="scss" />
