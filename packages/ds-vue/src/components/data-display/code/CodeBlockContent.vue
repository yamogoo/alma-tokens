<script setup lang="ts">
import { dsPrefix } from '@alma-tokens/tokens/prefix'
defineProps<{ wrap?: boolean }>()
</script>

<template>
  <pre :class="dsPrefix + '-code-block-content'" data-slot="code-block-content" :data-wrap="wrap || undefined" tabindex="0"><code data-slot="code-block-code"><slot /></code></pre>
</template>

<style src="../../../styles/recipes/codeBlockContent.scss" lang="scss" scoped />
