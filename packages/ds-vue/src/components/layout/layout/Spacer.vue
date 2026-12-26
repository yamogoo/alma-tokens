<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

defineProps<{ orientation?: 'horizontal' | 'vertical'; fluidDirection?: 'horizontal' | 'vertical' | 'both' }>()
</script>

<template>
  <ark.div :class="`${dsPrefix}-spacer`" :data-direction="fluidDirection ?? orientation ?? 'horizontal'" aria-hidden="true" />
</template>

<style src="../../../styles/recipes/spacer.scss" lang="scss" scoped />
