<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

withDefaults(defineProps<{ size?: 'none' | 'md' }>(), { size: 'md' })
</script>

<template><ark.div :class="`${dsPrefix}-preview-area`" :data-size="size"><slot /></ark.div></template>

<style src="../../../styles/recipes/previewArea.scss" lang="scss" scoped />
