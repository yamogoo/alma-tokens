<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Text from '../../data-display/text/Text.vue'
withDefaults(defineProps<{ title?: string; align?: 'start' | 'center' | 'end' | 'left' | 'right' }>(), { align: 'center' })
</script>

<template>
  <ark.div :class="`${dsPrefix}-group-header`" :data-align="align">
    <span :class="`${dsPrefix}-group-header__rule ${dsPrefix}-group-header__rule--start`" aria-hidden="true" />
    <Text v-if="title" variant="label-sm">{{ title }}</Text>
    <Skeleton v-else :width="`var(--${dsPrefix}-sizing-size-9)`" radius="pill" size="sm" />
    <span :class="`${dsPrefix}-group-header__rule ${dsPrefix}-group-header__rule--end`" aria-hidden="true" />
  </ark.div>
</template>

<style src="../../../styles/recipes/groupHeader.scss" lang="scss" scoped />
