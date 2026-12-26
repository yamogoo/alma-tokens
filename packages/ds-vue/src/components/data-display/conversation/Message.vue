<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Text, { type TextColor } from '../text/Text.vue'

withDefaults(defineProps<{
  align?: 'start' | 'end'
  author?: string
  time?: string
  datetime?: string
  color?: TextColor
  disabled?: boolean
}>(), { align: 'start', color: 'primary' })
</script>

<template>
  <ark.article :class="`${dsPrefix}-conversation-message`" :data-align="align" :aria-label="author">
    <div v-if="$slots.avatar" :class="`${dsPrefix}-conversation-message__avatar`"><slot name="avatar" /></div>
    <div :class="`${dsPrefix}-conversation-message__content`">
      <header v-if="author || time || $slots.header" :class="`${dsPrefix}-conversation-message__header`">
        <slot name="header">
          <Text v-if="author" variant="label-md" :disabled="disabled">{{ author }}</Text>
          <Text v-if="time" as="time" :datetime="datetime" variant="caption-md" color="secondary" :disabled="disabled">{{ time }}</Text>
        </slot>
      </header>
      <slot name="body"><Text as="p" :color="color" :disabled="disabled"><slot /></Text></slot>
      <footer v-if="$slots.actions" :class="`${dsPrefix}-conversation-message__actions`" :inert="disabled || undefined"><slot name="actions" /></footer>
    </div>
  </ark.article>
</template>

<style src="../../../styles/recipes/message.scss" lang="scss" scoped />
