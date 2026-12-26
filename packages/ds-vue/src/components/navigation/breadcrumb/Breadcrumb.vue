<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { dsPrefix } from '@alma-tokens/tokens/prefix'

import Link from '../../data-display/link/Link.vue'
import Text from '../../data-display/text/Text.vue'
export interface BreadcrumbItem { label: string; href?: string }
withDefaults(defineProps<{ items: readonly BreadcrumbItem[]; label?: string }>(), { label: 'Breadcrumb' })
</script>

<template>
  <ark.nav :aria-label="label">
    <ol :class="`${dsPrefix}-breadcrumb`">
      <li v-for="(item, index) in items" :key="index">
        <span v-if="index" aria-hidden="true" :class="`${dsPrefix}-breadcrumb__separator`">/</span>
        <Text v-if="index === items.length - 1" variant="body-md" color="primary" aria-current="page">{{ item.label }}</Text>
        <Link v-else-if="item.href" :href="item.href">{{ item.label }}</Link>
        <Text v-else color="secondary">{{ item.label }}</Text>
      </li>
    </ol>
  </ark.nav>
</template>

<style src="../../../styles/recipes/breadcrumb.scss" lang="scss" scoped />
