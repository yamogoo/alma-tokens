<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

withDefaults(defineProps<{ treatment?: 'plain' | 'solid'; size?: 'md' }>(), { treatment: 'solid', size: 'md' })
</script>

<template>
  <ark.div :class="`${dsPrefix}-bubble`" :data-treatment="treatment" :data-size="size">
    <slot name="content"><span><slot /></span></slot>
    <div v-if="$slots.reactions" :class="`${dsPrefix}-bubble__reactions`"><slot name="reactions" /></div>
  </ark.div>
</template>

<style src="../../../styles/recipes/bubble.scss" lang="scss" scoped />
