<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

withDefaults(defineProps<{ label?: string; size?: 'md' }>(), { size: 'md' })
</script>

<template>
  <ark.span
    :class="`${dsPrefix}-logo-thumbnail`"
    :data-size="size"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : true"
  ><slot /></ark.span>
</template>

<style src="../../../styles/recipes/logoThumbnail.scss" lang="scss" scoped />
