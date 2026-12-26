<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'
</script>

<template>
  <ark.div :class="`${dsPrefix}-values-group`">
    <span v-if="$slots.icon" :class="`${dsPrefix}-values-group__icon`" aria-hidden="true"><slot name="icon" /></span>
    <div :class="`${dsPrefix}-values-group__content`"><slot /></div>
  </ark.div>
</template>

<style src="../../../styles/recipes/valuesGroup.scss" lang="scss" scoped />
