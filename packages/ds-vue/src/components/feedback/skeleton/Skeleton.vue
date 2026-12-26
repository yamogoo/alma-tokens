<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

withDefaults(defineProps<{
  width?: string
  height?: string
  size?: 'sm' | 'md' | 'lg'
  radius?: 'sm' | 'md' | 'lg' | 'pill' | 'round'
  block?: boolean
}>(), { width: '100%', size: 'md', radius: 'pill', block: true })
</script>

<template>
  <ark.span
    :class="`${dsPrefix}-skeleton`"
    :data-size="size"
    :data-radius="radius"
    :data-block="block"
    :style="{ width, height }"
    aria-hidden="true"
  />
</template>

<style src="../../../styles/recipes/skeleton.scss" lang="scss" scoped />
