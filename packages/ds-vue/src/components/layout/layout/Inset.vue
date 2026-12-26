<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import {insetSources} from '@alma-tokens/tokens/layout'
import { computed } from 'vue'
import { layoutSpacing, type LayoutSpacing } from './layoutSpacing'

const props = withDefaults(defineProps<{
  top?: LayoutSpacing | boolean
  bottom?: LayoutSpacing | boolean
  left?: LayoutSpacing | boolean
  right?: LayoutSpacing | boolean
  vertical?: LayoutSpacing | boolean
  horizontal?: LayoutSpacing | boolean
}>(), {
  top: undefined,
  bottom: undefined,
  left: undefined,
  right: undefined,
  vertical: undefined,
  horizontal: undefined,
})
const style = computed(() => Object.fromEntries(Object.entries(insetSources)
  .map(([key,[side,axis]])=>[key,layoutSpacing(props[side]??props[axis])])))
</script>

<template><ark.div :class="`${dsPrefix}-inset`" :style="style"><slot /></ark.div></template>
