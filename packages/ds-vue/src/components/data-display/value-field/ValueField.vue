<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Text from '../text/Text.vue'

withDefaults(defineProps<{
  size?: 'md'
  label?: string
  value?: string | number
  align?: 'start' | 'center' | 'end' | 'left' | 'right'
  prominence?: 'low' | 'high'
  paddingInline?: boolean
}>(), { size: 'md', align: 'end', prominence: 'high', paddingInline: false })
</script>

<template>
  <ark.div :class="`${dsPrefix}-value-field`" :data-size="size" :data-prominence="prominence" :data-inset="paddingInline">
    <span v-if="$slots.leading" :class="`${dsPrefix}-value-field__leading`"><slot name="leading" /></span>
    <div :class="`${dsPrefix}-value-field__content`" :style="{ textAlign: align }">
      <Text v-if="label" as="span" variant="caption-md" :class="`${dsPrefix}-value-field__label`">{{ label }}</Text>
      <Text as="span" variant="label-md"><slot>{{ value }}</slot></Text>
    </div>
  </ark.div>
</template>

<style src="../../../styles/recipes/valueField.scss" lang="scss" scoped />
