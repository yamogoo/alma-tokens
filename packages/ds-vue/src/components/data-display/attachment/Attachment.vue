<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Text from '../text/Text.vue'
import ProgressBar from '../../feedback/progress-bar/ProgressBar.vue'
import Link from '../link/Link.vue'
import FolderIcon from '../../../icons/glyphs/FolderIcon.vue'
defineProps<{ name: string; description?: string; href?: string; previewSrc?: string; progress?: number; error?: string; size?: 'md' }>()
</script>

<template>
  <ark.article :class="`${dsPrefix}-attachment`" :data-size="size ?? 'md'">
    <img v-if="previewSrc" :class="`${dsPrefix}-attachment__thumbnail`" :src="previewSrc" alt="" />
    <FolderIcon v-else :class="`${dsPrefix}-attachment__thumbnail ${dsPrefix}-attachment__glyph`" aria-hidden="true" />
    <div :class="`${dsPrefix}-attachment__details`">
      <Link v-if="href" :href="href">{{ name }}</Link>
      <Text v-else variant="label-md">{{ name }}</Text>
      <Text v-if="description" variant="caption-md" color="secondary">{{ description }}</Text>
      <Text v-if="error" color="error" variant="caption-md" role="alert">{{ error }}</Text>
      <ProgressBar v-else-if="progress !== undefined" :value="progress" :aria-label="name" />
    </div>
    <div v-if="$slots.actions" :class="`${dsPrefix}-attachment__actions`"><slot name="actions" /></div>
  </ark.article>
</template>

<style src="../../../styles/recipes/attachment.scss" lang="scss" scoped />
