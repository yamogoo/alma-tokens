<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Icon from '../icon/Icon.vue'
import Text from '../text/Text.vue'
import PalettePreview, { type PaletteItem } from './PalettePreview.vue'

defineProps<{ title: string; items: PaletteItem[]; selected?: boolean }>()
defineEmits<{ select: [item: PaletteItem] }>()
</script>

<template>
  <ark.section :class="`${dsPrefix}-palette-strip-item`" :data-selected="selected" :aria-label="title">
    <header>
      <Text variant="label-md">{{ title }}</Text>
      <Icon v-if="selected" name="check" label="Selected" />
    </header>
    <PalettePreview :items="items" layout="plain" @select="$emit('select', $event)" />
  </ark.section>
</template>

<style src="../../../styles/recipes/paletteStripItem.scss" lang="scss" scoped />
