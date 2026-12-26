<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'
import { ark } from '@ark-ui/vue/factory'
import { useAlmaTheme } from '../../../composables/useAlmaTheme'
import type { Visual } from '../../../contracts/visual'

defineProps<{
  /** Arrange children in a column or a row. */
  orientation?: Visual['Group']['orientation']
  /** Space between adjacent children, using the View gap scale. */
  gap?: Visual['Group']['gap']
  /** Fill the available width or fit the content. */
  widthStrategy?: Visual['Group']['widthStrategy']
}>()
defineSlots<{
  /** Items to lay out in source order. */
  default?(): unknown
}>()
const { components } = useAlmaTheme()
</script>

<template>
  <ark.div
    :class="`${dsPrefix}-group`"
    :data-orientation="orientation ?? components.Group.orientation"
    :data-gap="gap ?? components.Group.gap"
    :data-width-strategy="widthStrategy ?? components.Group.widthStrategy"
  >
    <slot />
  </ark.div>
</template>

<style src="../../../styles/recipes/group.scss" lang="scss" scoped />
