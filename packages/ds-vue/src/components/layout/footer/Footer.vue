<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

withDefaults(defineProps<{ size?: 'md'; divider?: boolean }>(), { size: 'md', divider: true })
</script>

<template><ark.footer :class="`${dsPrefix}-footer`" :data-size="size" :data-divider="divider"><slot /></ark.footer></template>

<style src="../../../styles/recipes/footer.scss" lang="scss" scoped />
